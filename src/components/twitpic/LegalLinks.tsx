/**
 * The site's main sections, at the foot of every page of the 18+ build. Plain links with clear
 * names on every page are what Google reads to pick a site's sitelinks (the extra links under
 * its result), so the pages worth showing there are all here.
 */
const BROWSE = [
  { href: "/trending/today", label: "Trending today" },
  { href: "/feed", label: "For You" },
  { href: "/trends", label: "Trending searches" },
  { href: "/articles", label: "Top 10 of the week" },
  { href: "/search", label: "Search videos" },
] as const;

/** Popular categories, each a topic page. */
const CATEGORIES = [
  { href: "/topic/straight", label: "Straight" },
  { href: "/topic/lesbian", label: "Lesbian" },
  { href: "/topic/gay", label: "Gay" },
  { href: "/topic/trans", label: "Trans" },
  { href: "/topic/couples", label: "Couples" },
  { href: "/topic/solo", label: "Solo" },
  { href: "/topic/pov", label: "POV" },
  { href: "/topic/group", label: "Group" },
  { href: "/topic/curvy", label: "Curvy" },
  { href: "/topic/lingerie", label: "Lingerie" },
] as const;

const LINK = "text-muted-foreground hover:text-foreground hover:underline";

/** The site's sections, categories and legal pages, at the foot of every page. */
export function LegalLinks() {
  return (
    <div className="mt-10 grid gap-6 text-[13px]">
      <nav aria-label="Browse" className="grid gap-2">
        <h2 className="text-[13px] font-semibold text-foreground">Browse</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {BROWSE.map((l) => (
            <li key={l.href}>
              <a href={l.href} className={LINK}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="Categories" className="grid gap-2">
        <h2 className="text-[13px] font-semibold text-foreground">Categories</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {CATEGORIES.map((l) => (
            <li key={l.href}>
              <a href={l.href} className={LINK}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2">
        <a href="/terms" className={LINK}>
          Terms
        </a>
        <a href="/2257" className={LINK}>
          18 U.S.C. 2257
        </a>
        <a href="/dmca" className={LINK}>
          DMCA
        </a>
        <a href="/report" className={LINK}>
          Report or remove content
        </a>
      </nav>
    </div>
  );
}
