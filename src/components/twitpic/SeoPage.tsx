import { useBrokenThumb } from "@/lib/twitpic/brokenThumb";
import { track } from "@/lib/twitpic/taste";
import { toggleSavedFull, updateLibrary, useLibrary } from "@/lib/twitpic/library";
import { HeartIcon } from "./icons";
import { ADULT_SITE } from "@/lib/twitpic/config";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { rememberFull } from "@/lib/twitpic/fullMemory";
import { Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLoadingBar } from "./loadingBarStore";
import { Spinner } from "./Spinner";
import { AppShell } from "./AppShell";
import {
  SEO_TOPICS,
  TRENDING,
  compactCount,
  plainText,
  type TrendingPeriod,
  watchParam,
} from "@/lib/twitpic/seo";
import type { Video } from "@/lib/twitpic/types";
import type { FullVideo } from "@/lib/twitpic/api";
import type { Category } from "@/lib/twitpic/seo";

/**
 * A page written for search engines as much as for people: a heading, a line on what it is, and
 * the videos as plain links (crawlers follow links, not buttons), then links to the other lists.
 */
export function SeoPage({
  heading,
  blurb,
  videos,
  empty,
  retry,
  children,
  after,
  header,
}: {
  heading: string;
  blurb: string;
  videos: Video[];
  empty: string;
  /**
   * The list is being built and fills in shortly (a ranking refreshing): while it is empty the page
   * shows the loader and asks again every 5 seconds, for up to 2 minutes, then shows `empty`.
   */
  retry?: boolean;
  children?: ReactNode;
  /** Shown under the videos (related pages, more links). */
  after?: ReactNode;
  /** Drawn in place of the plain heading and blurb (a tribute's portrait); holds the page's h1. */
  header?: ReactNode;
}) {
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        {header ?? (
          <>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
              {heading}
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{blurb}</p>
          </>
        )}
        {children}
        {videos.length ? (
          <ol className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {videos.map((v, i) => (
              <li key={v.id}>
                <SeoTile video={v} rank={i + 1} />
              </li>
            ))}
          </ol>
        ) : (
          <Empty text={empty} retry={retry} />
        )}
        {after}
        <Explore />
      </main>
    </AppShell>
  );
}

/** An empty list: the loader while it may still fill in (see `retry`), then the message. */
function Empty({ text, retry }: { text: string; retry?: boolean | undefined }) {
  const router = useRouter();
  const [waiting, setWaiting] = useState(!!retry);
  useEffect(() => {
    if (!retry) return;
    setWaiting(true);
    const started = Date.now();
    const t = setInterval(() => {
      if (Date.now() - started > 120_000) {
        clearInterval(t);
        setWaiting(false);
      } else void router.invalidate();
    }, 5_000);
    return () => clearInterval(t);
  }, [retry, router]);
  if (!waiting && !text) return null;
  return waiting ? (
    <div className="mt-8 grid place-items-center py-10">
      <Spinner size={40} label="Loading videos" />
    </div>
  ) : (
    <p className="mt-8 rounded-2xl bg-surface px-4 py-6 text-center text-muted-foreground">
      {text}
    </p>
  );
}

export function SeoTile({ video: v, rank }: { video: Video; rank: number }) {
  const text = plainText(v);
  const { isBroken, imgProps } = useBrokenThumb(v.id);
  return (
    <article data-broken={isBroken || undefined}>
      <Link
        to="/v/$id"
        params={{ id: v.id }}
        className="group block outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
      >
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded bg-surface">
          {v.video.poster ? (
            <img
              {...imgProps}
              src={v.video.poster}
              alt={text ? text.slice(0, 120) : `Video by ${v.author.name}`}
              loading={rank <= 4 ? "eager" : "lazy"}
              referrerPolicy="no-referrer"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <span className="grid size-full place-items-center text-muted-foreground">
              <Play className="size-8" />
            </span>
          )}
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[12px] font-bold text-white">
            #{rank}
          </span>
        </div>
        <h2 className="mt-1.5 line-clamp-2 text-[12px] font-semibold leading-4">
          {text || `Video by ${v.author.name}`}
        </h2>
      </Link>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        <Link
          to="/creator/$handle"
          params={{ handle: v.author.handle }}
          className="hover:underline"
        >
          @{v.author.handle}
        </Link>{" "}
        · {compactCount(v.stats.likes)} likes
      </p>
    </article>
  );
}

/**
 * A full video's thumbnail in a box of shape `box` (width over height). Eporner stretches every
 * thumbnail to 16:9; when the video's real shape is known (`ratio`) the picture is drawn back at
 * it: whole, over a blurred copy, for "contain", or filling the box for "cover". Without a known
 * shape it fills the box as it is.
 */
export function FullThumb({
  video: v,
  box,
  fit,
  alt = "",
  className = "",
  imgProps,
}: {
  video: Pick<FullVideo, "thumb" | "ratio">;
  /** Passed to the main picture (to notice it failing). */
  imgProps?: React.ComponentProps<"img">;
  alt?: string;
  box: number;
  fit: "contain" | "cover";
  className?: string;
}) {
  const r = v.ratio;
  if (!r) {
    return (
      <img
        {...imgProps}
        src={v.thumb}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 size-full object-cover ${className}`}
      />
    );
  }
  // The picture's size as a share of the box, keeping the shape r.
  const wider = r > box;
  const grow = fit === "cover" ? !wider : wider;
  const size = grow
    ? { width: "100%", height: `${(box / r) * 100}%` }
    : { height: "100%", width: `${(r / box) * 100}%` };
  return (
    <>
      {fit === "contain" && (
        <img
          src={v.thumb}
          alt=""
          aria-hidden
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl"
        />
      )}
      <img
        {...imgProps}
        src={v.thumb}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        style={size}
        className={`absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 ${className}`}
      />
    </>
  );
}

/**
 * A full-length video (from Eporner or Pornhub) as a link to its watch page: a widescreen thumbnail with its
 * length, or a tall crop of it (`tall`) to sit in the home grid.
 */
export function FullTile({ video: v, tall = false }: { video: FullVideo; tall?: boolean }) {
  const path = `/e/${watchParam(v)}`;
  // Its watch page is on the way (the router is loading it), so the tap shows at once.
  const routing = useRouterState({
    select: (st) => st.isLoading && st.location.pathname === path,
  });
  const [tapped, setTapped] = useState(false);
  useEffect(() => {
    if (!tapped) return;
    // Clears if the page never comes (an error, or the viewer went back).
    const t = setTimeout(() => setTapped(false), 15_000);
    return () => clearTimeout(t);
  }, [tapped]);
  const opening = routing || tapped;
  useLoadingBar(opening);
  const { isBroken, imgProps } = useBrokenThumb(v.id);
  return (
    <article data-broken={isBroken || undefined}>
      <Link
        to="/e/$id"
        params={{ id: watchParam(v) }}
        // Starts fetching the video as the finger lands (or the pointer rests), before the tap ends.
        preload="intent"
        onClick={(e) => {
          rememberFull(v);
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey) setTapped(true);
        }}
        aria-busy={opening || undefined}
        className="group block rounded outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]"
      >
        <div
          className={`relative w-full overflow-hidden rounded bg-surface ${tall ? "aspect-[9/16]" : "aspect-video"}`}
        >
          <FullThumb
            video={v}
            box={tall ? 9 / 16 : 16 / 9}
            fit={tall ? "cover" : "contain"}
            alt={v.title}
            imgProps={imgProps}
            className="transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-white">
            {v.length}
          </span>
        </div>
        {!tall && (
          <h3 className="mt-1.5 line-clamp-2 text-[12px] font-semibold leading-4">{v.title}</h3>
        )}
      </Link>
      {!tall && (
        <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {compactCount(v.views)} views
        </p>
      )}
    </article>
  );
}

/** A section of full videos on an SEO page, with the credit their sources' terms ask for. */
/**
 * A section heading centred between two thin rules ("Videos you might like"), the site's one
 * style for section headings. `className` adds spacing.
 */
export function RuledHeading({
  children,
  className = "",
  as: Tag = "h2",
}: {
  children: ReactNode;
  className?: string;
  as?: "h2" | "p";
}) {
  return (
    <Tag
      className={`flex items-center gap-4 text-[15px] font-semibold text-muted-foreground ${className}`}
    >
      <span aria-hidden className="h-px flex-1 bg-line" />
      {children}
      <span aria-hidden className="h-px flex-1 bg-line" />
    </Tag>
  );
}

/** FullSection's shape while its videos load: grey tiles in place of thumbnails and titles. */
export function FullSectionSkeleton({ heading, count = 6 }: { heading: string; count?: number }) {
  return (
    <section className="mt-6" aria-busy="true" aria-label={`${heading}, loading`}>
      <h2 className="flex items-center gap-4 text-[15px] font-semibold text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-line" />
        {heading}
        <span aria-hidden className="h-px flex-1 bg-line" />
      </h2>
      <ol aria-hidden className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="animate-pulse">
            <div className="aspect-video w-full rounded bg-secondary" />
            <div className="mt-2.5 h-4 w-11/12 rounded bg-secondary" />
            <div className="mt-2 h-4 w-2/3 rounded bg-secondary" />
            <div className="mt-2 h-3 w-1/4 rounded bg-secondary" />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function FullSection({
  heading,
  videos,
  divider = false,
}: {
  heading: string;
  videos: FullVideo[];
  /** The heading centered between two thin lines, as a break under a video. */
  divider?: boolean;
}) {
  if (!videos.length) return null;
  return (
    <section className={divider ? "mt-6" : "mt-10"}>
      <RuledHeading>{heading}</RuledHeading>
      <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {videos.map((v) => (
          <li key={v.id}>
            <FullTile video={v} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Links to every list, so search engines (and people) can reach all of them from any one. */
export function Explore() {
  return (
    <nav aria-label="More viral videos" className="mt-12 border-t border-line/60 pt-6">
      <RuledHeading>More viral videos on X</RuledHeading>
      <ul className="mt-3 flex flex-wrap gap-2">
        <li>
          <Link
            to="/trends"
            className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
          >
            Trending searches
          </Link>
        </li>
        {ADULT_SITE && (
          <li>
            <Link
              to="/categories"
              className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
            >
              Categories
            </Link>
          </li>
        )}
        <li>
          <Link
            to="/stars"
            className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
          >
            Pornstars
          </Link>
        </li>
        {ADULT_SITE && (
          <li>
            <Link
              to="/gifs"
              className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
            >
              GIFs
            </Link>
          </li>
        )}
        {ADULT_SITE && (
          <li>
            <Link
              to="/photos"
              className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
            >
              Photos
            </Link>
          </li>
        )}
        <li>
          <Link
            to="/articles"
            className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
          >
            Weekly top 10
          </Link>
        </li>
        {(Object.keys(TRENDING) as TrendingPeriod[]).map((p) => (
          <li key={p}>
            <Link
              to="/trending/$period"
              params={{ period: p }}
              className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold hover:bg-secondary"
            >
              {TRENDING[p].label}
            </Link>
          </li>
        ))}
        {SEO_TOPICS.map((t) => (
          <li key={t.slug}>
            <Link
              to="/topic/$slug"
              params={{ slug: t.slug }}
              className="inline-flex min-h-10 items-center rounded-full bg-surface px-4 text-[14px] font-semibold capitalize hover:bg-secondary"
            >
              {t.name} videos
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A row of category links. */
export function CategoryChips({ label, list }: { label: string; list: Category[] }) {
  return (
    <nav aria-label={label} className="mt-4">
      <ul className="flex flex-wrap gap-2">
        {list.map((r) => (
          <li key={r.slug}>
            <Link
              to="/category/$slug"
              params={{ slug: r.slug }}
              className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-[13px] font-semibold hover:bg-secondary"
            >
              {r.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A full video's own player (its source's embed, unmodified as their terms ask) over its thumbnail.
 * The embed's page paints white for a moment before its player shows, so it stays hidden until it
 * has loaded and then fades in: the viewer sees the thumbnail, then the video, never a white box.
 */
export function FullPlayer({
  video: v,
  box = 16 / 9,
  bare = false,
}: {
  video: FullVideo;
  /** The shape of the box it fills (an upright box for an upright video). */
  box?: number;
  /** Only the source's player, shown at once: no poster of ours over it. */
  bare?: boolean;
}) {
  const [shown, setShown] = useState(false);
  // Eporner's player shows its own title bar and boxed play button until played. Ours goes over it
  // instead (its thumbnail, a plain play button) and lets the tap through to their video, which
  // starts it; once the tap lands in their player (the page loses focus to it), ours fades away.
  const cover = !bare && v.source === "eporner";
  const [played, setPlayed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useLoadingBar(!shown);
  useEffect(() => {
    setShown(false);
    setPlayed(false);
  }, [v.embed]);
  useEffect(() => {
    if (!cover || played) return;
    const onBlur = () => {
      // Focus moves into the player a moment after the tap.
      setTimeout(() => {
        if (document.activeElement === frame.current) setPlayed(true);
      }, 0);
    };
    window.addEventListener("blur", onBlur);
    // iPhones don't always report the page losing focus to the player: it is checked a few times
    // a second as well, while the page is on screen.
    const poll = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        (document.activeElement === frame.current || !document.hasFocus())
      )
        setPlayed(true);
    }, 250);
    return () => {
      window.removeEventListener("blur", onBlur);
      clearInterval(poll);
    };
  }, [cover, played]);
  return (
    <>
      <iframe
        ref={frame}
        key={v.id}
        src={v.embed}
        title={v.title}
        allowFullScreen
        allow="autoplay; fullscreen; picture-in-picture"
        referrerPolicy="origin"
        // A beat after the page loads, for its player to paint.
        onLoad={() => setTimeout(() => setShown(true), 300)}
        className={`absolute inset-0 size-full border-0 bg-black transition-opacity duration-300 ${shown || played || bare ? "opacity-100" : "opacity-0"}`}
        // Until it plays, Eporner's player sits under our poster blown up about its centre, where
        // its play button is, so that button fills the whole box: a tap anywhere plays.
        style={
          cover && !played ? { transform: "scale(10)", transformOrigin: "50% 50%" } : undefined
        }
      />
      {cover && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 overflow-hidden bg-black transition-opacity duration-300 ${played ? "opacity-0" : "opacity-100"}`}
        >
          <FullThumb video={v} box={box} fit={box < 1.2 ? "cover" : "contain"} />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-black/55 ring-1 ring-white/25 backdrop-blur-sm">
              <svg viewBox="0 0 24 24" className="ml-1 size-7 fill-white" aria-hidden>
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
              </svg>
            </span>
          </span>
        </div>
      )}
    </>
  );
}

/** The heart: keeps the video in the Library's Liked tab (on this device) and teaches the taste. */
export function FullLike({ video, className = "" }: { video: FullVideo; className?: string }) {
  const liked = useLibrary().full.some((e) => e.video.id === video.id);
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? "Liked: remove from your library" : "Like: save to your library"}
      title={liked ? "Liked" : "Like"}
      onClick={() => {
        updateLibrary((l) => toggleSavedFull(l, video));
        track({ kind: liked ? "unlike" : "like", id: video.id });
      }}
      // Red once liked, whatever colour the page gives it otherwise.
      className={`-mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors active:scale-95 ${
        liked ? "text-like" : className || "text-muted-foreground hover:text-foreground"
      }`}
    >
      <HeartIcon className="size-6" filled={liked} />
    </button>
  );
}
