import { Link } from "@tanstack/react-router";
import { CATEGORIES, gifTitle, type Gif } from "@/lib/twitpic/seo";

/** GIFs as a grid of their pictures, each linking to its page. */
export function GifGrid({ gifs }: { gifs: Gif[] }) {
  return (
    <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {gifs.map((g) => (
        <li key={g.id}>
          <Link to="/gif/$id" params={{ id: g.id }} className="group block">
            <img
              src={g.poster}
              alt={gifTitle(g)}
              loading="lazy"
              width={g.width || undefined}
              height={g.height || undefined}
              className="aspect-[3/4] w-full rounded-2xl bg-surface object-cover transition-opacity group-hover:opacity-90"
            />
            <span className="mt-1 block truncate text-[13px] text-muted-foreground">
              {g.tags.slice(0, 3).join(" · ") || "GIF"}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Links to every category's GIF page. */
export function GifTags({ current }: { current?: string }) {
  return (
    <nav aria-label="GIF categories" className="mt-4 flex flex-wrap gap-2">
      {CATEGORIES.map((c) => (
        <Link
          key={c.slug}
          to="/gifs/$tag"
          params={{ tag: c.slug }}
          className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${
            c.slug === current
              ? "bg-primary text-primary-foreground"
              : "bg-surface hover:bg-secondary"
          }`}
        >
          {c.name}
        </Link>
      ))}
    </nav>
  );
}
