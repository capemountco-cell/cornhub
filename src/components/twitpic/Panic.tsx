import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { fetchCover, type CoverWeather } from "@/lib/twitpic/api";
import type { CoverStory } from "../../../backend/twitpic-api/parse.ts";
import { closePanic, openPanic, storyIsFresh, usePanic } from "@/lib/twitpic/panic";

/** The red panic button: one tap puts the news and weather cover over the site. */
export function PanicButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Hide this screen"
      title="Hide this screen (Esc)"
      onClick={openPanic}
      className={`group grid size-11 shrink-0 place-items-center ${className}`}
    >
      {/* A small red square inside the full 44px tap area, so a near miss still counts. */}
      <span className="grid size-8 place-items-center rounded-[9px] bg-[#e5222b] text-white shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-transform group-active:scale-90">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-[18px]"
        >
          <path d="M3 3l18 18" />
          <path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2.5 12S6 19 12 19a9.7 9.7 0 0 0 5.4-1.6" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </svg>
      </span>
    </button>
  );
}

function WeatherIcon({
  symbol,
  className = "size-14",
  night = false,
}: {
  symbol: string;
  className?: string;
  night?: boolean;
}) {
  const rain = /rain|sleet|drizzle/.test(symbol);
  const snow = /snow/.test(symbol);
  const clear = /clearsky|fair/.test(symbol);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="#fff"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      {clear && night ? (
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      ) : clear ? (
        <>
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </>
      ) : (
        <>
          {/partly/.test(symbol) && (
            <>
              <circle cx="9" cy="8" r="3.5" />
              <path d="M9 1.8v1.4M2.8 8h1.4M4.6 3.6l1 1M13.4 3.6l-1 1" />
            </>
          )}
          <path
            d="M7.5 17h9.5a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.6A2.8 2.8 0 0 0 7.5 17z"
            fill="#ffffff33"
          />
          {rain && <path d="M9 19.5l-.8 2M13 19.5l-.8 2M17 19.5l-.8 2" />}
          {snow && <path d="M9 20h.01M13 21h.01M17 20h.01" strokeWidth="2.6" />}
        </>
      )}
    </svg>
  );
}

const hourLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric" });

/** The sky behind the weather: by the weather, and by day or night where it's clear. */
function sky(symbol: string): string {
  const h = new Date().getHours();
  const night = h < 6 || h >= 19;
  if (/snow|sleet/.test(symbol)) return "from-[#5b6b85] via-[#3f4b63] to-[#262d3d]";
  if (/rain|drizzle|thunder/.test(symbol)) return "from-[#3c4a63] via-[#2b3548] to-[#1b2130]";
  if (/cloudy|fog/.test(symbol) && !/partly/.test(symbol))
    return night
      ? "from-[#2b3140] via-[#20242f] to-[#16181f]"
      : "from-[#6b7c96] via-[#4e5d76] to-[#323c50]";
  return night
    ? "from-[#1e2a5a] via-[#161d3f] to-[#0e1126]"
    : "from-[#2f8be6] via-[#2468c4] to-[#1a4a94]";
}

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Whether a time falls between today's sunset and the next sunrise. */
function isNight(iso: string, w: CoverWeather): boolean {
  const t = Date.parse(iso);
  if (!w.sunrise || !w.sunset) return false;
  const rise = Date.parse(w.sunrise);
  const set = Date.parse(w.sunset);
  return t >= set || t < rise;
}

function Weather({ w }: { w: CoverWeather }) {
  const facts = [
    w.feels !== undefined && { label: "Feels like", value: `${w.feels}°` },
    w.wind && { label: "Wind", value: `${w.wind.speed} ${w.wind.unit} ${w.wind.from}` },
    w.humidity !== undefined && { label: "Humidity", value: `${w.humidity}%` },
    w.uv !== undefined && {
      label: "UV",
      value: `${w.uv} ${w.uv <= 2 ? "Low" : w.uv <= 5 ? "Moderate" : w.uv <= 7 ? "High" : "Very high"}`,
    },
  ].filter((f): f is { label: string; value: string } => !!f);
  const sunLine = [
    w.sunrise && `Sunrise ${clock(w.sunrise)}`,
    w.sunset && `Sunset ${clock(w.sunset)}`,
    w.rain && (w.rain.amount > 0 ? `Rain ${w.rain.amount} ${w.rain.unit} today` : "No rain today"),
  ].filter(Boolean);
  return (
    <section
      aria-label="Weather"
      className={`relative overflow-hidden rounded-[20px] bg-gradient-to-br ${sky(w.symbol)} px-4 py-3.5 text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]`}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-white/10 blur-2xl" />
      <div className="relative flex items-center gap-3">
        <WeatherIcon
          symbol={w.symbol}
          night={isNight(new Date().toISOString(), w)}
          className="size-10 shrink-0"
        />
        <p className="text-[38px] font-light leading-none tracking-tight">
          {w.temp}°<span className="align-top text-[16px]">{w.unit}</span>
        </p>
        <div className="min-w-0 flex-1 text-right">
          <p className="flex items-center justify-end gap-1 truncate text-[13px] font-semibold opacity-90">
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="size-3 shrink-0"
            >
              <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
            </svg>
            {w.city}
          </p>
          <p className="truncate text-[13px] font-medium">
            {w.condition}
            <span className="opacity-75">
              {" "}
              · H {w.high}° L {w.low}°
            </span>
          </p>
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="relative mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          {facts.map((f) => (
            <div key={f.label} className="rounded-lg bg-white/[0.1] px-1 py-1">
              <dt className="truncate text-[10px] uppercase tracking-wide opacity-75">{f.label}</dt>
              <dd className="truncate text-[12px] font-semibold">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="relative mt-2.5 grid grid-cols-6 gap-1 text-center text-[11px]">
        {w.hours.map((h) => (
          <div key={h.time} className="flex flex-col items-center">
            <span className="opacity-80">{hourLabel(h.time)}</span>
            {h.symbol && (
              <WeatherIcon symbol={h.symbol} night={isNight(h.time, w)} className="my-0.5 size-4" />
            )}
            <span className="text-[12px] font-semibold">{h.temp}°</span>
          </div>
        ))}
      </div>
      {sunLine.length > 0 && (
        <p className="relative mt-2.5 border-t border-white/15 pt-2 text-center text-[11px] opacity-85">
          {sunLine.join(" · ")}
        </p>
      )}
    </section>
  );
}

/** A soft accent that changes with the day, so the page looks new each morning. */
const ACCENTS = ["#7c9cff", "#5fd4b4", "#ffb86b", "#ff7fa8", "#b69cff", "#5cc8ff", "#f5d76e"];
function accentOfToday(): string {
  const d = new Date();
  const day = Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86_400_000);
  return ACCENTS[day % ACCENTS.length]!;
}

/** A picture Wikimedia didn't send (it refuses bursts now and then) leaves no broken icon. */
function hideBroken(e: { currentTarget: HTMLImageElement }) {
  e.currentTarget.style.display = "none";
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 5
    ? "Good night"
    : h < 12
      ? "Good morning"
      : h < 18
        ? "Good afternoon"
        : "Good evening";
}

function Heading({ children, accent }: { children: string; accent: string }) {
  return (
    <h2 className="mt-5 flex items-center gap-2 px-1 text-[13px] font-bold uppercase tracking-[0.08em] text-[#a9a9b4]">
      <span className="size-1.5 rounded-full" style={{ background: accent }} />
      {children}
    </h2>
  );
}

function DatePill({ date, accent }: { date: string; accent: string }) {
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold"
      style={{ color: accent, background: `${accent}1f` }}
    >
      {date}
    </span>
  );
}

/**
 * The panic cover: a plain "Today" page with local weather and the day's news, over everything.
 * A tap anywhere on it (or Enter on its focused close control) brings the site back; Esc
 * anywhere on the site puts it up. Its data is fetched ahead, so it shows at once.
 */
export function PanicCover() {
  const open = usePanic();
  const back = useRef<HTMLButtonElement>(null);
  const q = useQuery({
    queryKey: ["panic-cover"],
    queryFn: ({ signal }) => fetchCover(signal),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openPanic();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) back.current?.focus();
  }, [open]);
  if (!open) return null;
  const { weather, news } = q.data ?? {};
  const accent = accentOfToday();
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  // The news leads only while its newest story is under a day old; otherwise yesterday's most read
  // (new every day) come first and the news follows as plain cards.
  const stories = news?.stories ?? [];
  const fresh = storyIsFresh(stories[0]?.date);
  const [lead, ...rest] = stories;
  const trending = news?.trending?.length ? (
    <>
      <Heading accent={accent}>Trending today</Heading>
      <div
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
        onClick={(e) => e.stopPropagation()}
      >
        {news.trending.map((t, i) => (
          <article
            key={t.title}
            onClick={closePanic}
            className="relative h-44 w-36 shrink-0 snap-start overflow-hidden rounded-[18px] bg-[#1b1b22]"
          >
            {t.image && (
              <img
                src={t.image}
                alt=""
                referrerPolicy="no-referrer"
                onError={hideBroken}
                className="absolute inset-0 size-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
            <span
              className="absolute left-2.5 top-2.5 grid size-7 place-items-center rounded-full text-[13px] font-extrabold text-black"
              style={{ background: accent }}
            >
              {i + 1}
            </span>
            <div className="absolute inset-x-0 bottom-0 p-2.5">
              <h3 className="line-clamp-2 text-[14px] font-bold leading-tight">{t.title}</h3>
              {t.text && <p className="mt-0.5 line-clamp-1 text-[11px] text-white/70">{t.text}</p>}
            </div>
          </article>
        ))}
      </div>
    </>
  ) : null;
  return (
    <div
      onClick={closePanic}
      className="fixed inset-0 z-[1000] overflow-y-auto bg-[#0b0b0f] font-sans text-[#f2f2f5]"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-40"
        style={{ background: `radial-gradient(70% 100% at 50% 0%, ${accent}55, transparent)` }}
      />
      <button ref={back} type="button" onClick={closePanic} className="sr-only">
        Back
      </button>
      <div className="relative mx-auto max-w-xl pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="px-5 pb-4 text-center">
          <p
            className="text-[13px] font-semibold uppercase tracking-[0.08em]"
            style={{ color: accent }}
          >
            {today}
          </p>
          <h1 className="mt-1 text-[34px] font-extrabold leading-tight tracking-tight">
            {greeting()}
          </h1>
        </header>
        <div className="flex flex-col gap-3 px-4">
          {weather && <Weather w={weather} />}
          {!q.data && (
            <div className="h-[200px] animate-pulse rounded-[20px] bg-[#1b1b22]" aria-hidden />
          )}
          {!fresh && trending}
          {lead && (
            <>
              <Heading accent={accent}>In the news</Heading>
              {fresh && lead.image ? (
                <article className="relative overflow-hidden rounded-[22px] bg-[#1b1b22]">
                  <img
                    src={lead.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={hideBroken}
                    className="h-64 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[12px] font-semibold text-white/75">
                        {lead.title}
                      </p>
                      {lead.date && <DatePill date={lead.date} accent={accent} />}
                    </div>
                    <h3 className="mt-1 text-[19px] font-bold leading-snug">{lead.text}</h3>
                  </div>
                </article>
              ) : (
                <Story s={lead} accent={accent} />
              )}
              {rest.map((s) => (
                <Story key={s.text} s={s} accent={accent} />
              ))}
            </>
          )}
          {fresh && trending}
          {news?.picture && (
            <>
              <Heading accent={accent}>Picture of the day</Heading>
              <figure className="relative overflow-hidden rounded-[22px] bg-[#1b1b22]">
                <img
                  src={news.picture.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={hideBroken}
                  className="max-h-80 w-full object-cover"
                />
                {news.picture.text && (
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4 pt-10 text-[13px] leading-snug text-white/90">
                    <span className="line-clamp-2">{news.picture.text}</span>
                  </figcaption>
                )}
              </figure>
            </>
          )}
          {news?.featured && (
            <>
              <Heading accent={accent}>Featured article</Heading>
              <article className="overflow-hidden rounded-[22px] bg-[#1b1b22]">
                {news.featured.image && (
                  <img
                    src={news.featured.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={hideBroken}
                    className="h-40 w-full object-cover"
                  />
                )}
                <div className="p-4">
                  <h3 className="text-[17px] font-bold leading-snug">{news.featured.title}</h3>
                  <p className="mt-1 line-clamp-4 text-[14px] leading-relaxed text-[#c4c4cc]">
                    {news.featured.text}
                  </p>
                </div>
              </article>
            </>
          )}
          {news?.onThisDay.length ? (
            <>
              <Heading accent={accent}>On this day</Heading>
              <ol className="rounded-[22px] bg-[#1b1b22] p-4">
                {news.onThisDay.map((o, i, all) => (
                  <li key={`${o.year}${o.text}`} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < all.length - 1 && (
                      <span className="absolute bottom-0 left-[5px] top-4 w-px bg-[#2f2f3a]" />
                    )}
                    <span
                      className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 bg-[#1b1b22]"
                      style={{ borderColor: accent }}
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-extrabold" style={{ color: accent }}>
                        {o.year}
                      </p>
                      <p className="mt-0.5 text-[14px] leading-snug">{o.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {q.data && (
            <p className="mt-6 px-1 text-[12px] text-[#7d7d88]">
              News and pictures from Wikipedia and Wikimedia Commons (CC BY-SA). Weather based on
              data from MET Norway.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Story({ s, accent }: { s: CoverStory; accent: string }) {
  return (
    <article className="flex items-center gap-3 rounded-[18px] bg-[#1b1b22] p-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[12px] font-semibold text-[#9a9aa6]">{s.title}</p>
          {s.date && <DatePill date={s.date} accent={accent} />}
        </div>
        <h3 className="mt-1 text-[15px] font-semibold leading-snug">{s.text}</h3>
      </div>
      {s.image && (
        <img
          src={s.image}
          alt=""
          referrerPolicy="no-referrer"
          onError={hideBroken}
          className="size-[72px] shrink-0 rounded-[12px] object-cover"
        />
      )}
    </article>
  );
}
