import { PanicButton, PanicCover } from "@/components/twitpic/Panic";
import { ADULT_SITE } from "@/lib/twitpic/config";
import { LegalLinks } from "./LegalLinks";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleX } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AgeGate } from "./AgeGate";
import {
  ForYouIcon,
  HeartIcon,
  Logo,
  SearchIcon,
  TopIcon,
  TrendingIcon,
  type IconProps,
} from "./icons";
import { SuggestionList, useSuggestions } from "./Suggestions";

const TABS = [
  { to: "/", label: "Top", icon: TopIcon },
  { to: "/feed", label: "For You", icon: ForYouIcon },
  { to: "/saved", label: "Library", icon: HeartIcon },
] as const;

/** The desktop top bar's icon links (with the name as a tooltip and for screen readers). */
const iconLink =
  "group grid size-11 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-surface hover:text-foreground data-[status=active]:text-foreground";

export function AppShell({
  children,
  bare = false,
  hideBar = false,
  headerLeft,
  overlay = false,
}: {
  children: ReactNode;
  bare?: boolean;
  /** Hides the phone's bottom bar (search and tabs), as the full-screen For you feed does. */
  hideBar?: boolean;
  /** Controls for the header's right side, (settings). */
  headerLeft?: ReactNode;
  /**
   * Phones: the header floats over the page (no bar, a dark fade behind the logo and buttons) and
   * the bottom bar fades away while the page scrolls down, as on the home grid.
   */
  overlay?: boolean;
}) {
  const scrollingDown = useScrollingDown(overlay);
  return (
    <div className="min-h-dvh bg-background font-sans text-foreground">
      {!bare && (
        <header
          data-header
          className={
            overlay
              ? "pointer-events-none fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-black/70 via-black/35 to-transparent pb-6 pt-[env(safe-area-inset-top)] md:pointer-events-auto md:sticky md:border-b md:border-line/60 md:bg-background/85 md:bg-none md:pb-0 md:pt-0 md:backdrop-blur-xl"
              : "sticky top-0 z-30 border-b border-line/60 bg-background/85 backdrop-blur-xl"
          }
        >
          <div
            data-header-row
            className="pointer-events-auto mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4"
          >
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {TABS.map(({ to, label, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  activeOptions={{ exact: to === "/" }}
                  aria-label={label}
                  title={label}
                  className={iconLink}
                >
                  <Icon className="size-[22px] group-data-[status=active]:text-primary" />
                </Link>
              ))}
            </nav>
            <PanicButton className="col-start-1 row-start-1 justify-self-start md:hidden" />
            <Link
              to="/"
              aria-label="Xtube home"
              className="col-start-2 flex min-h-11 items-center justify-center"
            >
              <Logo
                className={`max-md:h-[30px] ${overlay ? "max-md:drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]" : ""}`}
              />
            </Link>
            <div className="col-start-3 flex items-center justify-end gap-2">
              <nav aria-label="Find" className="flex items-center gap-1 max-md:hidden">
                <Link to="/search" aria-label="Search" title="Search" className={iconLink}>
                  <SearchIcon className="size-[22px] group-data-[status=active]:text-primary" />
                </Link>
                <Link
                  to="/trending/$period"
                  params={{ period: "today" }}
                  aria-label="Trending"
                  title="Trending"
                  className={iconLink}
                >
                  <TrendingIcon className="size-[22px] group-data-[status=active]:text-primary" />
                </Link>
              </nav>
              {headerLeft && <div className="flex items-center gap-2">{headerLeft}</div>}
              <PanicButton className="max-md:hidden" />
            </div>
          </div>
        </header>
      )}
      <main
        className={bare ? "" : "pb-[calc(117px+max(0px,env(safe-area-inset-bottom)-8px))] md:pb-10"}
      >
        {children}
        {ADULT_SITE && !bare && (
          <footer className="mx-auto max-w-6xl px-4">
            <LegalLinks />
          </footer>
        )}
      </main>
      <AgeGate />
      <PanicCover />
      <MobileBar dark={bare} hidden={hideBar || scrollingDown} />
    </div>
  );
}

/**
 * True while the page is being scrolled down (past the first screenful's top), false once it
 * scrolls up or is back near the top. Off unless `on`. A focused field keeps it false, so the
 * search bar never vanishes while typing (the keyboard scrolls the page on iPhones).
 */
function useScrollingDown(on: boolean): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!on) {
      setDown(false);
      return;
    }
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const typing = document.activeElement instanceof HTMLInputElement;
      if (typing || y < 40) setDown(false);
      else if (y > last + 6) setDown(true);
      else if (y < last - 6) setDown(false);
      if (Math.abs(y - last) > 6) last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [on]);
  return down;
}

/** Phones: the search field on top, the three tabs (icons only, no labels) under it. */
function MobileBar({ dark, hidden = false }: { dark: boolean; hidden?: boolean }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const suggestions = useSuggestions(text, focused);
  const input = useRef<HTMLInputElement>(null);
  // Once the field is tapped the bar stays where it is and rides up on the keyboard, with its
  // suggestions in a card above it: the page stays in view behind. The tabs step aside meanwhile.
  const typing = focused && !hidden;
  const view = useVisibleArea(typing);
  // iPhones can drop the keyboard while the field keeps focus (a swipe, the keyboard's own hide):
  // once the visible area grows back to the full screen after the keyboard was up, search ends, so
  // the bar never stays floating mid-screen over an empty page.
  const lowest = useRef(Infinity);
  useEffect(() => {
    if (!typing) {
      lowest.current = Infinity;
      return;
    }
    lowest.current = Math.min(lowest.current, view.height);
    const full = window.innerHeight;
    if (lowest.current < full * 0.8 && view.height > full * 0.9) input.current?.blur();
  }, [typing, view.height]);
  // iPhones scroll the page up to make room for the keyboard and don't always scroll it back:
  // the page returns to where it was once search ends.
  const scrollAtFocus = useRef<number | null>(null);
  useEffect(() => {
    if (typing) {
      scrollAtFocus.current ??= window.scrollY;
      return;
    }
    const y = scrollAtFocus.current;
    scrollAtFocus.current = null;
    if (y === null) return;
    // After the keyboard's own animation, which scrolls the page as it closes.
    const t = setTimeout(() => {
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y });
    }, 350);
    return () => clearTimeout(t);
  }, [typing]);
  // With the keyboard up, iPhones scroll the page so a field at the bottom stays in sight, and the
  // bottom of the layout is under the keyboard. The bar sits at the bottom of the visible area.
  const place: CSSProperties | undefined = typing
    ? { top: view.top, height: view.height, bottom: "auto" }
    : undefined;
  const search = (value: string) => {
    const q = value.trim();
    if (!q) return;
    (document.activeElement as HTMLElement | null)?.blur();
    void navigate({ to: "/search", search: { q, go: 1 } });
  };
  return (
    <>
      {/* While searching the page dims and blurs behind the bar, fading in and out. A tap on it
          closes search (and doesn't open what's under it). */}
      <div
        aria-hidden
        onPointerDown={() => typing && input.current?.blur()}
        className={`fixed inset-x-0 -top-[50vh] -bottom-[50vh] z-40 bg-black/55 backdrop-blur-md transition-[opacity,backdrop-filter] duration-300 ease-out md:hidden ${
          typing ? "opacity-100" : "pointer-events-none opacity-0 backdrop-blur-none"
        }`}
      />
      <div
        inert={hidden}
        aria-hidden={hidden || undefined}
        style={place}
        // A tap on the clear area above the bar closes search. On touch-down, not click, as for the sheet.
        onPointerDown={(e) => {
          if (typing && e.target === e.currentTarget) input.current?.blur();
        }}
        className={`fixed inset-x-0 z-40 space-y-2.5 px-4 transition-opacity duration-200 md:hidden ${
          typing
            ? "flex flex-col justify-end pb-2"
            : `bottom-0 border-t pt-3 pb-[max(0px,calc(env(safe-area-inset-bottom)-16px))] ${
                // Over the feed the bar has no edge: a shadow fades up from the bottom so the video runs behind it.
                dark
                  ? "border-transparent bg-gradient-to-t bg-origin-border from-black/85 via-black/55 to-transparent pt-8 text-white"
                  : // Like the top bar: no edge and no solid colour, a shade fading up from the
                    // bottom with the page running behind it (Safari then doesn't paint its own
                    // bar a solid black to match).
                    "border-transparent bg-gradient-to-t bg-origin-border from-background via-background/80 to-transparent pt-8"
              }`
        } ${
          // Once faded, the bar is taken out of view (invisible), not just transparent: Safari
          // otherwise still reads a bar at the bottom edge and paints its own toolbar to match.
          hidden ? "pointer-events-none invisible translate-y-4 bg-none opacity-0" : ""
        } transition-[opacity,transform,visibility] duration-300`}
      >
        <div className="flex items-center gap-3">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              search(text);
            }}
            className={`relative flex h-[50px] min-w-0 flex-1 items-center gap-3 rounded-full border px-[18px] transition-[background-color,border-color,box-shadow] duration-300 ease-out ${
              typing
                ? "border-white/25 bg-[#1c1c22] shadow-[0_12px_40px_rgba(0,0,0,0.55)] animate-in fade-in slide-in-from-bottom-3 duration-300"
                : dark
                  ? "border-white/20 bg-white/15 backdrop-blur-md"
                  : "bg-secondary"
            }`}
          >
            <SuggestionList
              items={suggestions}
              typed={text}
              onPick={(q) => {
                setText(q);
                search(q);
              }}
              onFill={(q) => setText(`${q} `)}
              above
              className="absolute inset-x-0 bottom-full mb-2 max-h-[40vh] overflow-y-auto animate-in fade-in duration-200"
            />
            <SearchIcon className="size-5" />
            <input
              ref={input}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFocused(true);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoComplete="off"
              placeholder="Search videos"
              aria-label="Search videos"
              enterKeyHint="search"
              maxLength={100}
              className={`h-full min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none ${
                dark ? "placeholder:text-white/60" : "placeholder:text-muted-foreground"
              }`}
            />
            {text && (
              <button
                type="button"
                aria-label="Clear search"
                // Before the input's blur, so focus stays in the field.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setText("")}
                className="-mr-3 flex size-11 shrink-0 items-center justify-center"
              >
                <CircleX
                  className={`size-5 ${dark ? "fill-white/60 text-black" : "fill-muted-foreground text-background"}`}
                  aria-hidden
                />
              </button>
            )}
          </form>
        </div>
        <nav aria-label="Tabs" hidden={typing} className="grid grid-cols-3 gap-2 pt-2">
          {TABS.map(({ to, label, icon: Icon }) => (
            <TabLink key={to} to={to} label={label} Icon={Icon} dark={dark} />
          ))}
        </nav>
      </div>
    </>
  );
}

/**
 * The part of the screen the user can see (above the keyboard, at the page's scroll), in px from the
 * top of the layout viewport. Tracked only while `on`; otherwise the whole window.
 */
function useVisibleArea(on: boolean): { top: number; height: number } {
  const read = () => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    return vv
      ? { top: vv.offsetTop, height: vv.height }
      : { top: 0, height: typeof window === "undefined" ? 0 : window.innerHeight };
  };
  const [area, setArea] = useState(read);
  useEffect(() => {
    if (!on) return;
    const vv = window.visualViewport;
    const update = () => setArea(read());
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [on]);
  return area;
}

/** One bottom-bar tab: just the icon (filled once selected); its name is for screen readers. */
function TabLink({
  to,
  label,
  Icon,
  dark,
}: {
  to: (typeof TABS)[number]["to"];
  label: string;
  Icon: (p: IconProps) => ReactNode;
  dark: boolean;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      aria-label={label}
      className={`group flex min-h-[44px] items-center justify-center rounded-2xl ${
        dark
          ? "text-white/60 data-[status=active]:text-white"
          : "text-muted-foreground data-[status=active]:text-primary"
      }`}
    >
      {({ isActive }) => (
        <span className="grid h-8 w-[60px] place-items-center">
          <Icon className="size-[26px]" filled={isActive} />
        </span>
      )}
    </Link>
  );
}
