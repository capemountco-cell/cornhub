import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { fetchCover, type CoverWeather } from "@/lib/twitpic/api";
import { closePanic, openPanic, usePanic } from "@/lib/twitpic/panic";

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

function WeatherIcon({ symbol }: { symbol: string }) {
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
      className="size-14"
    >
      {clear ? (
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

function Weather({ w }: { w: CoverWeather }) {
  return (
    <section aria-label="Weather" className="rounded-[18px] bg-[#1b1b22] p-[18px] text-[#f2f2f5]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[14px] font-semibold">{w.city}</p>
          <p className="mt-0.5 text-[56px] font-light leading-none">
            {w.temp}°<span className="align-top text-[22px]">{w.unit}</span>
          </p>
          <p className="mt-1.5 text-[14px]">
            {w.condition} · H {w.high}° L {w.low}°
          </p>
        </div>
        <WeatherIcon symbol={w.symbol} />
      </div>
      <div className="mt-4 grid grid-cols-5 gap-1 text-center text-[12px]">
        {w.hours.map((h) => (
          <div key={h.time} className="flex flex-col gap-1">
            <span className="opacity-85">{hourLabel(h.time)}</span>
            <span className="font-semibold">{h.temp}°</span>
          </div>
        ))}
      </div>
    </section>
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
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return (
    <div
      onClick={closePanic}
      className="fixed inset-0 z-[1000] overflow-y-auto bg-[#0b0b0f] font-sans text-[#f2f2f5]"
    >
      <button ref={back} type="button" onClick={closePanic} className="sr-only">
        Back
      </button>
      <div className="mx-auto max-w-xl pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <header className="px-5 pb-3 text-center">
          <p className="text-[13px] font-semibold text-[#9a9aa6]">{today}</p>
          <h1 className="mt-0.5 text-[30px] font-bold tracking-tight">Today</h1>
        </header>
        <div className="flex flex-col gap-3 px-4">
          {weather && <Weather w={weather} />}
          {!q.data && (
            <div className="h-[178px] animate-pulse rounded-[18px] bg-[#1b1b22]" aria-hidden />
          )}
          {news?.stories.length ? (
            <h2 className="mt-3 px-1 text-[13px] font-bold uppercase tracking-wide text-[#9a9aa6]">
              In the news
            </h2>
          ) : null}
          {news?.stories.map((s, i) => (
            <article
              key={s.text}
              className={`overflow-hidden rounded-2xl bg-[#1b1b22] ${i === 0 && s.image ? "" : "flex items-center gap-3 p-3.5"}`}
            >
              {i === 0 && s.image ? (
                <>
                  <img
                    src={s.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover"
                  />
                  <div className="p-3.5">
                    <p className="text-[12px] font-semibold text-[#9a9aa6]">{s.title}</p>
                    <h3 className="mt-1 text-[17px] font-bold leading-snug">{s.text}</h3>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold text-[#9a9aa6]">{s.title}</p>
                    <h3 className="mt-0.5 text-[15px] font-semibold leading-snug">{s.text}</h3>
                  </div>
                  {s.image && (
                    <img
                      src={s.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="size-16 shrink-0 rounded-[10px] object-cover"
                    />
                  )}
                </>
              )}
            </article>
          ))}
          {news?.featured && (
            <>
              <h2 className="mt-3 px-1 text-[13px] font-bold uppercase tracking-wide text-[#9a9aa6]">
                Featured article
              </h2>
              <article className="flex gap-3 rounded-2xl bg-[#1b1b22] p-3.5">
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-bold leading-snug">{news.featured.title}</h3>
                  <p className="mt-1 line-clamp-4 text-[14px] leading-snug text-[#c4c4cc]">
                    {news.featured.text}
                  </p>
                </div>
                {news.featured.image && (
                  <img
                    src={news.featured.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-20 shrink-0 rounded-[10px] object-cover"
                  />
                )}
              </article>
            </>
          )}
          {news?.onThisDay.length ? (
            <>
              <h2 className="mt-3 px-1 text-[13px] font-bold uppercase tracking-wide text-[#9a9aa6]">
                On this day
              </h2>
              <ul className="flex flex-col divide-y divide-[#2a2a33] rounded-2xl bg-[#1b1b22] px-3.5">
                {news.onThisDay.map((o) => (
                  <li key={`${o.year}${o.text}`} className="py-3 text-[14px] leading-snug">
                    <span className="font-bold">{o.year}</span> · {o.text}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {q.data && (
            <p className="mt-4 px-1 text-[12px] text-[#9a9aa6]">
              News from Wikipedia (CC BY-SA). Weather based on data from MET Norway.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
