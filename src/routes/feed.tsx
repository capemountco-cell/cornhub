import { useQuery } from "@tanstack/react-query";
import { gifFitsPairing } from "@/lib/twitpic/gifPairing";
import { Spinner } from "@/components/twitpic/Spinner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/twitpic/AppShell";
import { AuthorRow } from "@/components/twitpic/PlayerDialog";
import { StatusMessage, ghostButton, pillButton } from "@/components/twitpic/StatusMessage";
import { markShownFull, shownFull } from "@/lib/twitpic/shownFull";
import { withoutRepeats } from "@/lib/twitpic/mix";
import { fetchGifs, gifTitle, type Gif } from "@/lib/twitpic/seo";
import { FullLike, FullPlayer, FullThumb } from "@/components/twitpic/SeoPage";
import { hdThumb, useFullShape } from "@/lib/twitpic/fullShape";
import { PanicButton } from "@/components/twitpic/Panic";
import { usePanic } from "@/lib/twitpic/panic";
import {
  HeartIcon,
  Logo,
  OfflineIcon,
  OpenIcon,
  RefreshIcon,
  ShareIcon,
} from "@/components/twitpic/icons";
import { shareVideo, useLike } from "@/components/twitpic/VideoActions";
import {
  fetchForYou,
  fetchFullForYou,
  recordView,
  reportStart,
  type FullVideo,
} from "@/lib/twitpic/api";
import { compact } from "@/lib/twitpic/format";
import { useWatchedHistory } from "@/lib/twitpic/watched";
import { mergeFeed } from "@/lib/twitpic/merge";
import { contentKey, readSettings, updateSettings, useSettings } from "@/lib/twitpic/settings";
import { flushEvents, track, useWatchTracking } from "@/lib/twitpic/taste";
import type { Video } from "@/lib/twitpic/types";
import { dropSnapshot, readSnapshot, saveSnapshot } from "@/lib/twitpic/snapshot";

/** A slide of the feed: one of its own videos (with its place in the list), a full video or a GIF. */
type Slide =
  | { kind: "own"; video: Video; own: number }
  | { kind: "full"; video: FullVideo }
  | { kind: "gif"; gif: Gif };

/**
 * The feed's slides: full videos, with a GIF (upright clips, made for a phone) after every two.
 * Videos from X fill in only once full videos can't be had (their source is down or has no more),
 * after the full ones already shown.
 */
function buildSlides(list: Video[], full: FullVideo[], fullOut: boolean, gifs: Gif[]): Slide[] {
  const slides: Slide[] = [];
  let g = 0;
  full.forEach((video, i) => {
    slides.push({ kind: "full", video });
    const gif = gifs[g];
    if (i % 2 === 1 && gif) {
      slides.push({ kind: "gif", gif });
      g += 1;
    }
  });
  if (fullOut) list.forEach((video, own) => slides.push({ kind: "own", video, own }));
  return slides;
}

function feedGifs(list: Gif[], pairing: string): Gif[] {
  const before = shownFull();
  return list.filter(
    (g) =>
      g.width > 0 &&
      g.height >= g.width * 0.95 &&
      !before.has(`gif:${g.id}`) &&
      gifFitsPairing(g.tags, pairing),
  );
}

/** Unreached For You videos older than this are not shown on the next visit. */
const FORYOU_SNAPSHOT_MAX_AGE = 6 * 3_600_000;

export const Route = createFileRoute("/feed")({
  head: () => ({
    meta: [
      { title: "For you — Xtube" },
      { name: "description", content: "Swipe through videos from X picked for what you watch." },
      { property: "og:title", content: "For you — Xtube" },
      {
        property: "og:description",
        content: "Swipe through videos from X picked for what you watch.",
      },
      // Different for every viewer: nothing for a search engine to list.
      { name: "robots", content: "noindex, follow" },
      // RedGIFs' clips play only for pages that send no referrer (players that need one say so).
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Feed,
});

function Feed() {
  // "For you": videos ranked for this browser's taste, loaded in pages as the viewer swipes.
  const [list, setList] = useState<Video[]>([]);
  const [meta, setMeta] = useState<{
    loading: boolean;
    error: string | null;
    sourceError: string | null;
    refreshedAt: string | null;
    done: boolean;
  }>({ loading: true, error: null, sourceError: null, refreshedAt: null, done: false });
  const busy = useRef(false);
  // Bumped when the content choice changes, so a page loaded for the old choice is dropped.
  const gen = useRef(0);
  const settings = useSettings();
  const content = contentKey(settings);
  const listRef = useRef<Video[]>([]);
  listRef.current = list;
  // Videos whose file wouldn't load (a deleted post, an expired link): dropped from the feed and
  // never taken back, so nobody swipes onto a blank screen.
  const broken = useRef(new Set<string>());
  const activeRef = useRef(0);
  const dropBroken = useCallback((id: string, index: number) => {
    broken.current.add(id);
    // One already swiped past stays put: taking it out would shift the screen to the next video.
    if (index >= activeRef.current) setList((cur) => cur.filter((v) => v.id !== id));
  }, []);
  // Starts from "Sound on when opening a video"; the speaker button changes it for this visit.
  const [muted, setMuted] = useState(true);
  useEffect(() => setMuted(!readSettings().soundOnOpen), []);
  /** The viewer's choice, remembered as "Sound on when opening a video". */
  const setSound = (on: boolean) => {
    setMuted(!on);
    updateSettings({ soundOnOpen: on });
  };
  // Full-length videos, loaded a page at a time as the feed grows (never the same one twice).
  const [full, setFull] = useState<FullVideo[]>([]);
  const fullPage = useRef(0);
  // Where this visit starts in the For You lists (a different page each time).
  const fullStart = useRef(Math.floor(Math.random() * 8));
  const fullBusy = useRef(false);
  // Set once full videos can't be had (an error, or no more): videos from X fill in after them.
  const [fullOut, setFullOut] = useState(false);
  // Bumped after each page of full videos, so one that brought nothing new asks for the next.
  const [fullTick, setFullTick] = useState(0);
  // GIFs from RedGIFs (as on /gifs), a page at a time as the feed reaches them.
  const [gifs, setGifs] = useState<Gif[]>([]);
  const gifPage = useRef(0);
  const gifBusy = useRef(false);
  const slides = useMemo(() => buildSlides(list, full, fullOut, gifs), [list, full, fullOut, gifs]);
  const slidesRef = useRef<Slide[]>([]);
  slidesRef.current = slides;
  // The slide on screen, and the feed's own video at or before it (what paging and the saved
  // list go by). On a full video no own video plays.
  const [slide, setSlide] = useState(0);
  // A full video once on screen isn't shown again on a later visit.
  useEffect(() => {
    const cur = slides[slide];
    if (cur?.kind === "full") markShownFull(cur.video.id);
    if (cur?.kind === "gif") markShownFull(`gif:${cur.gif.id}`);
  }, [slides, slide]);
  // More GIFs while there are fewer than one for every two full videos (and a few to spare).
  const pairing = settings.pairing;
  useEffect(() => {
    if (gifBusy.current || gifPage.current >= 20 || gifs.length >= full.length / 2 + 3) return;
    gifBusy.current = true;
    const q = pairing === "gay" ? "gay" : pairing === "lesbian" ? "lesbian" : "";
    fetchGifs(q, gifPage.current + 1)
      .then((r) => {
        gifPage.current = r.more ? gifPage.current + 1 : 20;
        setGifs((cur) => {
          const ids = new Set(cur.map((g) => g.id));
          return [...cur, ...feedGifs(r.gifs, pairing).filter((g) => !ids.has(g.id))];
        });
      })
      .catch(() => {
        gifPage.current = 20;
      })
      .finally(() => {
        gifBusy.current = false;
      });
  }, [gifs.length, full.length, pairing]);
  const slideRef = useRef(0);
  slideRef.current = slide;
  const active =
    slides
      .slice(0, slide + 1)
      .reverse()
      .find((s): s is Extract<Slide, { kind: "own" }> => s.kind === "own")?.own ?? 0;
  activeRef.current = active;
  const setActive = setSlide;
  const scroller = useRef<HTMLDivElement>(null);
  // Only the video shows; a tap on it brings the logo, buttons, caption and bars back (and hides them).
  const [chrome, setChrome] = useState(false);

  const load = useCallback(async (reset = false) => {
    if (busy.current && !reset) return;
    busy.current = true;
    const mine = reset ? ++gen.current : gen.current;
    try {
      // The viewer's latest likes and skips first, so this page already follows them.
      await flushEvents();
      const page = await fetchForYou({
        // Small pages: each one is ranked with what the viewer did on the one before.
        limit: 6,
        exclude: [...(reset ? [] : listRef.current.map((v) => v.id)), ...broken.current],
      });
      if (mine !== gen.current) return;
      const fresh = page.videos.filter((v) => !broken.current.has(v.id));
      const merged = reset
        ? { list: fresh, added: fresh.length }
        : mergeFeed(listRef.current, fresh);
      listRef.current = merged.list;
      setList(merged.list);
      if (reset) {
        scroller.current?.scrollTo({ top: 0 });
        setActive(0);
      }
      setMeta({
        loading: false,
        error: null,
        sourceError: page.error,
        refreshedAt: page.refreshedAt,
        // Nothing new reached the list (an empty page, or only videos it already holds): wait and ask
        // again, or the viewer would be stuck on the last video.
        done: merged.added === 0,
      });
    } catch (e) {
      if (mine !== gen.current) return;
      setMeta((m) => ({
        ...m,
        loading: false,
        error: e instanceof Error ? e.message : "Error",
        // Try again shortly rather than leave the viewer at the end of the list.
        done: true,
      }));
    } finally {
      if (mine === gen.current) busy.current = false;
    }
  }, []);
  // Loads again from the top when the sensitive / 18+ choice changes. The videos this browser was
  // sent last time but hadn't reached yet play at once, while the next page loads behind them.
  useEffect(() => {
    // Only needed once full videos run out.
    if (!fullOut) return;
    const snap = readSnapshot<Video[]>(`foryou:${content}`, FORYOU_SNAPSHOT_MAX_AGE);
    if (snap?.value.length) {
      gen.current += 1;
      busy.current = false;
      listRef.current = snap.value;
      setList(snap.value);
      setActive(0);
      scroller.current?.scrollTo({ top: 0 });
      setMeta((m) => ({ ...m, loading: false, error: null }));
      void load();
    } else void load(true);
  }, [load, content, fullOut]);
  // What's still ahead is kept for the next visit (never what was already on screen).
  useEffect(() => {
    if (!list.length) return;
    const ahead = list.slice(active + 1).filter((v) => !broken.current.has(v.id));
    if (ahead.length) saveSnapshot(`foryou:${content}`, ahead.slice(0, 12));
    else dropSnapshot(`foryou:${content}`);
  }, [list, active, content]);
  // More full videos when the viewer is a few from the end of them.
  useEffect(() => {
    if (fullOut || full.length > slide + 4 || fullBusy.current) return;
    if (fullPage.current >= 50) {
      setFullOut(true);
      return;
    }
    fullBusy.current = true;
    // Each visit starts somewhere else in the lists, and leaves out what this device was shown.
    fetchFullForYou(Math.min(50, fullPage.current + 1 + fullStart.current))
      .then((r) => {
        fullPage.current += 1;
        if (!r.more || fullPage.current + fullStart.current >= 50) fullPage.current = 50;
        const before = shownFull();
        // Not what's already in the feed, nor the same video uploaded again.
        setFull((cur) => [
          ...cur,
          ...withoutRepeats(
            r.videos.filter((v) => !before.has(v.id)),
            cur,
          ),
        ]);
      })
      .catch(() => {
        fullPage.current = 50;
      })
      .finally(() => {
        fullBusy.current = false;
        setFullTick((t) => t + 1);
      });
  }, [slide, full.length, fullOut, fullTick, content]);
  // A new 18+ or pairing choice starts the full videos over too.
  useEffect(() => {
    setFull([]);
    setFullOut(false);
    fullPage.current = 0;
  }, [content]);

  // Next page when the viewer is three videos from the end.
  useEffect(() => {
    if (list.length && !meta.done && active >= list.length - 3) void load();
  }, [active, list.length, meta.done, load]);
  // An empty page means the server is fetching more: ask again a little later.
  useEffect(() => {
    if (!meta.done) return;
    const t = setTimeout(() => setMeta((m) => ({ ...m, done: false })), 4_000);
    return () => clearTimeout(t);
  }, [meta.done]);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset["index"]));
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [slides.length]);

  // Keyboard and TV remote: down / up go to the next / previous video; left, right or OK bring the
  // buttons back so the remote can reach them. On the document, ahead of TV remote navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      const root = scroller.current;
      if (!root || !slidesRef.current.length) return;
      const go = (i: number) => {
        if (el instanceof HTMLElement && root.contains(el)) el.blur();
        root.scrollTo({ top: i * root.clientHeight, behavior: "smooth" });
      };
      const at = slideRef.current;
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        if (at < slidesRef.current.length - 1) go(at + 1);
      } else if ((e.key === "ArrowUp" || e.key === "PageUp") && at > 0) {
        go(at - 1);
      } else if (
        !chrome &&
        (e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          (e.key === "Enter" && (el === document.body || el === null)))
      ) {
        setChrome(true);
      } else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [chrome]);

  // A tap on a video (its player takes the page's focus) puts the logo, buttons and bars away, so
  // they don't sit over what's playing. The tap lands in the source's player, out of the page's
  // reach: the page losing focus to it is the sign, checked a few times a second as well, since
  // iPhones don't always report it. Focus then comes back to the page, so the next tap shows too.
  useEffect(() => {
    if (!chrome) return;
    const focused = document.hasFocus();
    const check = () => {
      const inPlayer = document.activeElement instanceof HTMLIFrameElement;
      if (!inPlayer && (!focused || document.hasFocus())) return;
      setChrome(false);
      if (inPlayer) (document.activeElement as HTMLElement).blur();
    };
    const onBlur = () => setTimeout(check, 0);
    window.addEventListener("blur", onBlur);
    const poll = setInterval(() => document.visibilityState === "visible" && check(), 250);
    return () => {
      window.removeEventListener("blur", onBlur);
      clearInterval(poll);
    };
  }, [chrome]);

  const loading = !slides.length && (!fullOut || (meta.loading && !list.length));
  // Loading, an error or an empty feed keep everything on, so the viewer can always get elsewhere.
  const showChrome = chrome || !slides.length;
  const hidden = showChrome ? "" : "pointer-events-none opacity-0";

  return (
    <AppShell bare hideBar={!showChrome}>
      <div className="relative h-dvh bg-black text-white">
        {/* A soft shadow behind the header instead of a band, so the video runs to the top edge. */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-gradient-to-b from-black/60 to-transparent transition-opacity duration-200 ${hidden}`}
        />
        <PanicButton className="absolute left-4 top-[max(0.75rem,env(safe-area-inset-top))] z-30" />
        <div
          inert={!showChrome}
          className={`absolute inset-x-4 top-[max(0.75rem,env(safe-area-inset-top))] z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-2 transition-opacity duration-200 ${hidden}`}
        >
          <Link
            to="/"
            aria-label="Xtube home"
            className="col-start-2 row-start-1 flex min-h-11 items-center justify-center drop-shadow"
          >
            <Logo className="h-5 opacity-70" />
          </Link>
          <div className="col-start-3 flex items-center justify-end gap-2">
            <button
              type="button"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => setSound(muted)}
              className="grid size-11 place-items-center rounded-full border border-white/18 bg-black/45 backdrop-blur-md"
            >
              {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid h-full place-items-center">
            <Spinner size={40} label="Loading videos" />
          </div>
        ) : !slides.length ? (
          <div className="grid h-full place-items-center [&_p]:text-white/70">
            <StatusMessage
              icon={<OfflineIcon className="size-10" />}
              title={
                meta.error
                  ? "Your feed is taking a while"
                  : meta.sourceError
                    ? "The video source is offline"
                    : "Nothing here yet"
              }
              action={
                <>
                  <button type="button" className={pillButton} onClick={() => void load(true)}>
                    <RefreshIcon className="size-[18px]" />
                    Try again
                  </button>
                  <Link to="/" className={ghostButton}>
                    Browse Top instead
                  </Link>
                </>
              }
            >
              {(meta.error ?? meta.sourceError)
                ? "The server didn't answer in time. Your likes are safe."
                : "New videos appear here as they take off."}
            </StatusMessage>
          </div>
        ) : (
          <div
            ref={scroller}
            className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll"
          >
            {slides.map((s, i) =>
              s.kind === "gif" ? (
                <GifSlide
                  key={`${i}:gif:${s.gif.id}`}
                  gif={s.gif}
                  index={i}
                  active={i === slide}
                  near={Math.abs(i - slide) <= 1}
                  onToggleChrome={() => setChrome((c) => !c)}
                />
              ) : s.kind === "full" ? (
                <FullSlide
                  key={`${i}:${s.video.id}`}
                  video={s.video}
                  index={i}
                  active={i === slide}
                  onToggleChrome={() => setChrome((c) => !c)}
                />
              ) : (
                <FeedItem
                  key={`${i}:${s.video.id}`}
                  video={s.video}
                  index={i}
                  own={s.own}
                  active={i === slide}
                  near={Math.abs(i - slide) <= 1}
                  next={i === slide + 1}
                  muted={muted}
                  onSoundBlocked={() => setMuted(true)}
                  chrome={showChrome}
                  onToggleChrome={() => setChrome((c) => !c)}
                  onBroken={dropBroken}
                />
              ),
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

/**
 * A full-length video in the feed: its source's own player (unmodified, as their terms ask), sized
 * to fit the screen on phones and desktop alike, loaded only while it is on screen so nothing plays
 * after a swipe. The space around the player is where a swipe goes on (a swipe on the player stays
 * in it).
 */
/**
 * A GIF from RedGIFs: its picture with a play button; a tap plays the clip right there (muted,
 * looping, never the phone's full-screen player), another pauses it. Nothing plays on its own.
 * (The page sends no referrer: RedGIFs refuses its clips to other sites' pages otherwise.)
 */
function GifSlide({
  gif: g,
  index,
  active,
  onToggleChrome,
}: {
  gif: Gif;
  index: number;
  active: boolean;
  near: boolean;
  onToggleChrome: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const clip = g.poster.replace(/-(poster|medium|mobile|large)\.jpg$/, "-mobile.mp4");
  const ratio = g.width && g.height ? g.width / g.height : 9 / 16;
  const [playing, setPlaying] = useState(false);
  // Swiped away: it stops (and starts from its picture when back).
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (playing) void el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing]);
  return (
    <section
      data-index={index}
      aria-label={gifTitle(g)}
      onClick={(e) => e.target === e.currentTarget && onToggleChrome()}
      className="relative flex h-dvh snap-start snap-always flex-col items-center justify-center bg-black pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <div
        className="max-w-full"
        style={{ width: `min(100vw, calc((100dvh - 8rem) * ${ratio}))` }}
        onClick={(e) => e.target === e.currentTarget && onToggleChrome()}
      >
        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => setPlaying((p) => !p)}
          className="relative block w-full overflow-hidden rounded bg-black [transform:translateZ(0)]"
          style={{ aspectRatio: String(ratio) }}
        >
          <img
            src={g.poster}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 size-full object-cover ${playing ? "opacity-0" : ""}`}
          />
          {playing && (
            <video
              ref={ref}
              src={clip}
              muted
              loop
              playsInline
              // Older iPhones open a video full screen without this.
              {...{ "webkit-playsinline": "true" }}
              disablePictureInPicture
              preload="auto"
              aria-label={gifTitle(g)}
              className="pointer-events-none absolute inset-0 size-full object-cover"
            />
          )}
          {!playing && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-16 place-items-center rounded-full bg-black/55 ring-1 ring-white/25 backdrop-blur-sm">
                <Play className="ml-1 size-7 fill-white text-white" />
              </span>
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 px-4 pt-3">
          <Link
            to="/gif/$id"
            params={{ id: g.id }}
            className="min-w-0 flex-1 text-[16px] font-bold leading-snug"
          >
            <span className="line-clamp-1">{gifTitle(g)}</span>
            {g.user && (
              <span className="block text-[13px] font-normal text-white/60">By {g.user}</span>
            )}
          </Link>
        </div>
      </div>
    </section>
  );
}

function FullSlide({
  video: v,
  index,
  active,
  onToggleChrome,
}: {
  video: FullVideo;
  index: number;
  active: boolean;
  onToggleChrome: () => void;
}) {
  // Staying on a full video counts as watching it: its tags teach this viewer's taste.
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => track({ kind: "watch", id: v.id, value: 1 }), 20_000);
    return () => clearTimeout(t);
  }, [active, v.id]);
  // The panic cover takes the player off the page, so nothing plays behind it.
  const panic = usePanic();
  // An upright or square video gets a box of its own shape, as tall as the screen allows.
  const shape = useFullShape(v);
  const tall = shape != null && shape < 1.2;
  const box = tall ? shape : 16 / 9;
  const big = tall;
  return (
    <section
      data-index={index}
      aria-label={v.title}
      // A tap beside the player brings the logo, buttons and bars back (or hides them).
      onClick={(e) => e.target === e.currentTarget && onToggleChrome()}
      className={`relative flex h-dvh snap-start snap-always flex-col items-center justify-center bg-black ${
        big
          ? "pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] pt-[max(0.75rem,env(safe-area-inset-top))]"
          : "pb-[max(5rem,calc(env(safe-area-inset-bottom)+4rem))] pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))]"
      }`}
    >
      {/* As big as fits: the full width, or less when the screen is too short for it. */}
      <div
        className={big ? "max-w-full" : "w-full max-w-[calc((100dvh-15rem)*16/9)]"}
        style={big ? { width: `min(100vw, calc((100dvh - 8rem) * ${box}))` } : undefined}
        onClick={(e) => e.target === e.currentTarget && onToggleChrome()}
      >
        <div
          className={`relative w-full overflow-hidden rounded bg-black [transform:translateZ(0)] ${big ? "" : "aspect-video"}`}
          style={big ? { aspectRatio: String(box) } : undefined}
        >
          {/* Just the player: no picture loaded first. */}
          {active && !panic && <FullPlayer video={v} box={box} bare />}
        </div>
        <div className="flex items-center gap-2 px-4 pt-3">
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-[16px] font-bold leading-snug">{v.title}</h2>
            <p className="mt-0.5 text-[13px] text-white/60">
              {[v.length, v.views ? `${compact(v.views)} views` : ""].filter(Boolean).join(" · ")}
            </p>
          </div>
          <FullLike video={v} className="text-white/70" />
        </div>
      </div>
    </section>
  );
}

function FeedItem({
  video,
  index,
  own,
  active,
  near,
  next,
  muted,
  onSoundBlocked,
  chrome,
  onToggleChrome,
  onBroken,
}: {
  video: Video;
  /** Its place among the slides (for the observer). */
  index: number;
  /** Its place in the feed's own list (for dropping it if it won't play). */
  own: number;
  active: boolean;
  near: boolean;
  /** The video after the one on screen: it downloads now, so a swipe starts it at once. */
  next: boolean;
  muted: boolean;
  onSoundBlocked: () => void;
  chrome: boolean;
  onToggleChrome: () => void;
  onBroken: (id: string, index: number) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const { liked, toggle: toggleLike } = useLike(video);
  const { showOnX } = useSettings();
  useWatchTracking(ref, video.id, active && near);
  useWatchedHistory(ref, video, active && near);
  const [paused, setPaused] = useState(false);
  // Safari takes the poster down as soon as play() is called, long before the first frame is
  // drawn, which left only the blurred glow on screen. The still stays on top until it moves.
  const [moving, setMoving] = useState(false);
  // When this video came on screen, to report how long it took to start (see reportStart).
  const startedAt = useRef<number | null>(null);
  const wasActive = useRef(false);
  /** Its file was let go after the viewer swiped past (see below). */
  const unloaded = useRef(false);
  const soundBlocked = useRef(onSoundBlocked);
  soundBlocked.current = onSoundBlocked;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (active) {
      // Unloaded when the viewer swiped past it (below): load it again.
      if (unloaded.current) {
        unloaded.current = false;
        el.src = video.video.url;
      }
      el.play().catch(() => {
        if (el.muted) return setPaused(true);
        // The browser refused autoplay with sound: play muted; the speaker button unmutes.
        el.muted = true;
        soundBlocked.current();
        el.play().catch(() => setPaused(true));
      });
      recordView(video.id);
      startedAt.current = performance.now();
      wasActive.current = true;
      return undefined;
    }
    el.pause();
    setMoving(false);
    if (startedAt.current !== null) {
      // Swiped on before it started: report how long the viewer waited.
      reportStart(video, (performance.now() - startedAt.current) / 1000, true);
      startedAt.current = null;
    }
    if (wasActive.current) {
      // A video swiped past would keep downloading the rest of its file in the background, slowing
      // the one on screen. It stops, and loads again if the viewer comes back to it.
      unloaded.current = true;
      el.removeAttribute("src");
      el.load();
    } else {
      el.currentTime = 0;
    }
    wasActive.current = false;
    return undefined;
  }, [active, video]);

  const togglePause = () => {
    const el = ref.current;
    if (!el) return;
    // The button shows what the video is really doing: the element's play and pause events set it,
    // so a play the browser refuses (Low Power Mode, no autoplay) leaves a single play button.
    if (el.paused) el.play().catch(() => setPaused(true));
    else el.pause();
  };

  // Vertical videos fill the screen (a sliver off the sides) so a swipe shows picture meeting
  // picture; only wide ones, which would lose too much, sit in the middle on their glow.
  const { width: w, height: h } = video.video;
  const fit = (w && h ? w / h : 9 / 16) <= 0.62 ? "object-cover" : "object-contain";

  const side = "flex flex-col items-center gap-1 text-[12px] font-semibold";
  const sideBtn =
    "grid size-12 place-items-center rounded-full border border-white/12 bg-black/45 backdrop-blur-md";

  return (
    <section
      data-index={index}
      className="relative h-dvh w-full snap-start snap-always overflow-hidden"
    >
      {/* A 3-pixel line between one video and the next, the only gap a swipe shows. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[3px] bg-black"
      />
      {/* The bars around a wide or short video glow with its own colours instead of staying black,
          so a swipe never passes through an empty screen. Only nearby videos draw it (blur costs). */}
      {near && video.video.poster && (
        <img
          src={video.video.poster}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full scale-125 object-cover blur-3xl brightness-[0.45] saturate-150"
        />
      )}
      {near ? (
        <video
          ref={ref}
          src={video.video.url}
          poster={video.video.poster ?? undefined}
          className={`feed-fade absolute inset-0 size-full ${fit}`}
          muted={muted}
          loop
          playsInline
          preload={active || next ? "auto" : "metadata"}
          onClick={onToggleChrome}
          onPlay={() => setPaused(false)}
          onTimeUpdate={(e) => {
            if (moving || e.currentTarget.currentTime <= 0) return;
            setMoving(true);
            if (active && startedAt.current !== null) {
              reportStart(video, (performance.now() - startedAt.current) / 1000);
              startedAt.current = null;
            }
          }}
          // The next video loads while this one plays, so one that won't load is gone before the
          // viewer gets to it (and the one on screen is replaced by the next).
          onError={() => !unloaded.current && onBroken(video.id, own)}
          onPause={() => active && setPaused(true)}
        />
      ) : (
        video.video.poster && (
          <img
            src={video.video.poster}
            alt=""
            className={`absolute inset-0 size-full ${fit}`}
            onClick={onToggleChrome}
          />
        )
      )}
      {near && !moving && video.video.poster && (
        <img
          src={video.video.poster}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 size-full ${fit}`}
        />
      )}
      {chrome && active && near ? (
        <button
          type="button"
          aria-label={paused ? "Play" : "Pause"}
          onClick={togglePause}
          className="absolute left-1/2 top-1/2 grid size-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40"
        >
          {paused ? (
            <Play className="size-8 fill-white" />
          ) : (
            <Pause className="size-8 fill-white" />
          )}
        </button>
      ) : (
        paused &&
        active && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center opacity-80">
            <Play className="size-14 fill-white" />
          </div>
        )
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-200 ${chrome ? "" : "opacity-0"}`}
      />

      <div
        inert={!chrome}
        className={`absolute bottom-[calc(9rem+env(safe-area-inset-bottom))] right-3 flex flex-col gap-4 transition-opacity duration-200 md:bottom-8 ${chrome ? "" : "pointer-events-none opacity-0"}`}
      >
        <button
          type="button"
          className={side}
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          onClick={toggleLike}
        >
          <span className={sideBtn}>
            <HeartIcon className={`size-[26px] ${liked ? "text-like" : ""}`} filled={liked} />
          </span>
          {compact(video.stats.likes)}
        </button>
        <button type="button" className={side} onClick={() => shareVideo(video)}>
          <span className={sideBtn}>
            <ShareIcon className="size-6" />
          </span>
          Share
        </button>
        {showOnX && (
          <a
            className={side}
            href={video.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => track({ kind: "open_x", id: video.id })}
          >
            <span className={sideBtn}>
              <OpenIcon className="size-[22px]" />
            </span>
            Open
          </a>
        )}
      </div>

      <div
        inert={!chrome}
        className={`absolute bottom-[calc(9rem+env(safe-area-inset-bottom))] left-4 right-20 space-y-2 transition-opacity duration-200 md:bottom-8 ${chrome ? "" : "pointer-events-none opacity-0"}`}
      >
        <AuthorRow video={video} dark />
        {video.text && (
          <p className="line-clamp-3 text-[15px] leading-snug drop-shadow">{video.text}</p>
        )}
      </div>
    </section>
  );
}
