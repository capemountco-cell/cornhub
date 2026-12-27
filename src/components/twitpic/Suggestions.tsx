import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpLeft, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSuggestions } from "@/lib/twitpic/api";
import { suggestPerformers } from "@/lib/twitpic/performer";

/**
 * Performers' names that start with what's typed lead (Google's suggestions leave most of them
 * out), then the rest: past searches, tags and Google's. Each once, eight at most.
 */
async function allSuggestions(q: string, signal?: AbortSignal): Promise<string[]> {
  const [names, rest] = await Promise.all([
    suggestPerformers({ data: q }).catch(() => [] as string[]),
    fetchSuggestions(q, signal).catch(() => [] as string[]),
  ]);
  const seen = new Set<string>();
  return [...names, ...rest]
    .filter((s) => {
      const k = s.toLowerCase().trim();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 8);
}

/** Autocomplete for what's typed, a beat after typing stops. Empty while nothing is typed. */
export function useSuggestions(text: string, enabled = true): string[] {
  const [q, setQ] = useState(text.trim());
  useEffect(() => {
    const t = setTimeout(() => setQ(text.replace(/\s+/g, " ").trim()), 150);
    return () => clearTimeout(t);
  }, [text]);
  const res = useQuery({
    queryKey: ["suggest", q.toLowerCase()],
    queryFn: ({ signal }) => allSuggestions(q, signal),
    enabled: enabled && q.length > 0,
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
  if (!enabled || !text.trim()) return [];
  const list = res.data ?? [];
  // While the new list loads, the last one shows only where it still fits what's typed, so typing
  // "a" never shows the suggestions for "s".
  if (!res.isPlaceholderData && q === text.replace(/\s+/g, " ").trim()) return list;
  const typed = text.replace(/\s+/g, " ").trim().toLowerCase();
  return list.filter((s) => s.toLowerCase().startsWith(typed));
}

/**
 * The list under (or, on phones, above) a search field. Tapping a row searches it; the arrow
 * puts it in the field to keep typing. mouseDown keeps the field focused while tapping.
 */
export function SuggestionList({
  items,
  typed,
  onPick,
  onFill,
  className = "",
  plain = false,
  above = false,
}: {
  items: string[];
  typed: string;
  onPick: (s: string) => void;
  onFill: (s: string) => void;
  className?: string;
  /** Plain rows in the page's own style (no card), where they replace the Recent list. */
  plain?: boolean;
  /** Shown above the field: the fill-in arrows point down to it. */
  above?: boolean;
}) {
  if (!items.length) return null;
  const t = typed.trim().toLowerCase();
  return (
    <ul
      role="listbox"
      aria-label="Suggestions"
      className={`${
        plain
          ? "space-y-2"
          : "overflow-hidden rounded-2xl border border-white/10 bg-[#16181c] py-1 text-[#e7e9ea] shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
      } ${className}`}
    >
      {items.map((s) => {
        const starts = s.toLowerCase().startsWith(t);
        return (
          <li key={s} role="option" aria-selected={false} className="flex items-center">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
              className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left text-[16px] ${
                plain ? "" : "px-4 hover:bg-white/5"
              }`}
            >
              <Search
                className={plain ? "size-5 shrink-0" : "size-4 shrink-0 text-[#8b98a5]"}
                aria-hidden
              />
              <span className="min-w-0 truncate">
                {starts ? (
                  <>
                    {s.slice(0, t.length)}
                    <b className="font-bold">{s.slice(t.length)}</b>
                  </>
                ) : (
                  s
                )}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Fill in ${s}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onFill(s)}
              className={`grid size-11 shrink-0 place-items-center ${
                plain ? "-mr-3 text-muted-foreground" : "text-[#8b98a5] hover:text-white"
              }`}
            >
              {above ? (
                <ArrowDownLeft className="size-4" aria-hidden />
              ) : (
                <ArrowUpLeft className="size-4" aria-hidden />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
