import { ADULT_SITE } from "@/lib/twitpic/config";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { LoadingBar } from "@/components/twitpic/LoadingBar";
import { TopNotice } from "@/components/twitpic/TopNotice";
import { installTv } from "@/lib/twitpic/tv";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

const SITE_DESCRIPTION =
  "Xtube (X Tube): free full-length porn videos in 80 categories, thousands of pornstars, GIFs and photos, plus top X creators. Ranked live, no sign-up. 18+ only.";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Google Analytics and Tag Manager. gtag() and the data layer always exist, so code that calls
    // them never breaks; the two Google scripts load (once, async) only on xtube.fit itself and not
    // in automated browsers, so previews, local runs and test bots aren't counted as visitors.
    scripts: [
      { children: GOOGLE_TAGS },
      // Klout's visitor analytics.
      {
        src: "https://qxicmbqqyedtggaowvrr.supabase.co/functions/v1/klout-collect/rv.js",
        defer: true,
        "data-key": "rv_c3555107a8769088fcfb96c75ac44560",
      },
    ],
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Xtube" },
      {
        name: "description",
        content: ADULT_SITE ? SITE_DESCRIPTION : "Trending videos on X, ranked and refreshed live.",
      },
      { name: "theme-color", content: "#000000" },
      // Dark from the first byte: the browser paints its canvas black before any stylesheet loads.
      { name: "color-scheme", content: "dark" },
      // Adult-content labels: parental filters (RTA) and Google SafeSearch read these.
      ...(ADULT_SITE
        ? [
            { name: "rating", content: "adult" },
            { name: "RATING", content: "RTA-5042-1996-1400-1577-RTA" },
          ]
        : []),
      // X's video server refuses any request whose Referer is another site (403), and <video> has no
      // per-element referrer setting, so the whole page sends none. API calls still send Origin.
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Xtube" },
      {
        property: "og:description",
        content: SITE_DESCRIPTION,
      },
      { property: "og:type", content: "website" },
      // The site's name for link previews and Google's site name (with the home page's WebSite data).
      { property: "og:site_name", content: "Xtube" },
      { name: "application-name", content: "Xtube" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      // Connections to the API and X's video and picture servers open while the page loads, so the
      // first ranking and the first video skip the DNS and TLS round trips.
      { rel: "preconnect", href: "https://tbwbcxacblsasjcxqwqh.supabase.co" },
      { rel: "preconnect", href: "https://video.twimg.com" },
      { rel: "preconnect", href: "https://pbs.twimg.com" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap",
      },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon-64.png", type: "image/png", sizes: "64x64" },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/** The site's Google Tag Manager container. */
const GTM_ID = "GTM-M2N3M9CQ";
/** The site's Google Analytics 4 measurement ID. */
const GA_ID = "G-YT095LP81M";

/**
 * The inline script for Google's tags: defines window.dataLayer and gtag() everywhere, then, only
 * when the hostname is exactly xtube.fit or www.xtube.fit and navigator.webdriver isn't true, runs
 * the config calls and adds gtag.js and gtm.js (async, once per page load). GA4 counts the app's
 * page changes itself, so no page views are sent from here.
 */
const GOOGLE_TAGS = `(function(){var w=window,d=document;w.dataLayer=w.dataLayer||[];w.gtag=w.gtag||function(){w.dataLayer.push(arguments);};var h=location.hostname;if((h!=='xtube.fit'&&h!=='www.xtube.fit')||navigator.webdriver===true||w.__xtubeTags)return;w.__xtubeTags=true;w.gtag('js',new Date());w.gtag('config','${GA_ID}');w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});function add(src){var s=d.createElement('script');s.async=true;s.src=src;d.head.appendChild(s);}add('https://www.googletagmanager.com/gtag/js?id=${GA_ID}');add('https://www.googletagmanager.com/gtm.js?id=${GTM_ID}');})();`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className="dark"
      // Inline, so the page is black before the stylesheet arrives (no white flash on load).
      style={{ backgroundColor: "#000", colorScheme: "dark" }}
    >
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // On a smart-TV browser: remote navigation (arrows, OK, Back) and big focus rings.
  useEffect(() => installTv(), []);
  // Google ads, only while sensitive and 18+ videos are hidden.

  return (
    <QueryClientProvider client={queryClient}>
      <LoadingBar />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="bottom-center" theme="dark" />
      <TopNotice />
    </QueryClientProvider>
  );
}
