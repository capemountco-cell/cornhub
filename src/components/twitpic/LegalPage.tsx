import type { ReactNode } from "react";
import { AppShell } from "./AppShell";

/**
 * Details only the site's owner can give, shown on the legal pages. Fill these in before launch;
 * until then the pages show the blanks in brackets.
 */
export const OWNER = {
  company: "[Company name]",
  address: "[Postal address]",
  email: "[Contact email]",
  /** The DMCA designated agent registered with the US Copyright Office. */
  dmcaAgent: "[DMCA agent name, address and email]",
  /** Who keeps the 18 U.S.C. §2257 records for content the site itself produces (none). */
  custodian: "[Custodian of records name and address]",
};

/** A plain text page: Terms, 2257, DMCA, reports. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AppShell>
      <main className="mx-auto max-w-2xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
        <div className="mt-4 space-y-4 text-[15px] leading-6 text-muted-foreground [&_a]:font-semibold [&_a]:text-foreground [&_a]:underline [&_h2]:pt-2 [&_h2]:text-[18px] [&_h2]:font-bold [&_h2]:text-foreground">
          {children}
        </div>
      </main>
    </AppShell>
  );
}
