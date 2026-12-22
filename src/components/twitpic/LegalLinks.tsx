/** Links to the legal pages, at the foot of every page of the 18+ build. */
export function LegalLinks() {
  return (
    <nav aria-label="Legal" className="mt-10 flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
      <a href="/terms" className="text-muted-foreground hover:underline">
        Terms
      </a>
      <a href="/2257" className="text-muted-foreground hover:underline">
        18 U.S.C. 2257
      </a>
      <a href="/dmca" className="text-muted-foreground hover:underline">
        DMCA
      </a>
      <a href="/report" className="text-muted-foreground hover:underline">
        Report or remove content
      </a>
    </nav>
  );
}
