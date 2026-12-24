import { Link } from "@tanstack/react-router";
import type { PerformerLink } from "@/lib/twitpic/performer";

const LETTERS = ["0", ..."abcdefghijklmnopqrstuvwxyz"];

/** A–Z links to the directory's letter pages. */
export function Letters({ current }: { current?: string }) {
  return (
    <nav aria-label="Performers A to Z" className="mt-4 flex flex-wrap gap-1.5">
      {LETTERS.map((l) => (
        <Link
          key={l}
          to="/stars/$letter"
          params={{ letter: l }}
          className={`grid h-9 min-w-9 place-items-center rounded-lg px-2 text-[14px] font-semibold ${
            l === current ? "bg-primary text-primary-foreground" : "bg-surface hover:bg-secondary"
          }`}
        >
          {l === "0" ? "0–9" : l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}

/** Performers' names as links to their pages, in columns. */
export function NameGrid({ list }: { list: PerformerLink[] }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-4">
      {list.map((p) => (
        <li key={p.slug} className="truncate">
          <Link
            to="/star/$slug"
            params={{ slug: p.slug }}
            className="text-[15px] leading-8 hover:text-primary hover:underline"
          >
            {p.name}
            {p.died && <span className="ml-1 text-muted-foreground">†</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
