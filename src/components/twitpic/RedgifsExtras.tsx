import { ChevronDown } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { CATEGORIES, GIF_ORDERS, type GifOrder } from "@/lib/twitpic/seo";

/** The sorts of a GIF or photo list, on one line that scrolls sideways. */
export function SortChips({
  value,
  onChange,
}: {
  value: GifOrder;
  onChange: (o: GifOrder) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Sort"
      className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4"
    >
      {GIF_ORDERS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-semibold ${
            o.value === value
              ? "border-foreground bg-foreground text-background"
              : "border-line bg-transparent hover:bg-secondary"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A tag's category, if it names one (its page lists more like it). */
function categoryOfTag(tag: string) {
  const t = tag.toLowerCase();
  return CATEGORIES.find((c) => c.name.toLowerCase() === t || c.q.toLowerCase() === t);
}

/** Its tags as chips: one that names a category links to that category's GIFs or photos. */
export function TagLinks({ tags, kind }: { tags: string[]; kind: "gifs" | "photos" }) {
  if (!tags.length) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tags">
      {tags.slice(0, 16).map((t) => {
        const c = categoryOfTag(t);
        return (
          <li key={t}>
            {c ? (
              <Link
                to={kind === "gifs" ? "/gifs/$tag" : "/photos/$tag"}
                params={{ tag: c.slug }}
                className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-[13px] font-semibold hover:bg-secondary"
              >
                {t}
              </Link>
            ) : (
              <span className="inline-flex min-h-9 items-center rounded-full bg-surface/60 px-3 text-[13px] text-muted-foreground">
                {t}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * "Load more": a full-width outlined button with a down arrow, set apart from the list above and
 * what follows (unlike the round filled tags), so it reads as a button and not one more tag.
 */
export function LoadMore({
  onClick,
  loading,
  label = "Load more",
}: {
  onClick: () => void;
  loading: boolean;
  label?: string;
}) {
  return (
    <div className="mb-10 mt-8">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-transparent text-[15px] font-semibold transition-colors hover:border-white/40 hover:bg-white/5 active:scale-[0.99] disabled:opacity-60"
      >
        {loading ? "Loading…" : label}
        {!loading && <ChevronDown className="size-5" aria-hidden />}
      </button>
    </div>
  );
}
