import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, OWNER } from "@/components/twitpic/LegalPage";
import { BRAND } from "@/lib/twitpic/config";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: `Terms — ${BRAND}` }] }),
  component: () => (
    <LegalPage title="Terms of use">
      <p>
        {BRAND} is run by {OWNER.company}. By using it you agree to these terms.
      </p>
      <h2>Adults only</h2>
      <p>
        {BRAND} shows sexually explicit material. You may use it only if you are at least 18 (or the
        age of majority where you live, if higher) and viewing such material is legal where you are.
        Where the law requires age verification, the site is not available until verification is in
        place.
      </p>
      <h2>Where the videos come from</h2>
      <p>
        {BRAND} does not host or produce videos. It shows public posts that adult creators made on
        their own X accounts, and links to them. Only accounts tied to a creator platform that
        verifies its creators&apos; identity and age are included, and accounts suggesting leaks,
        reposts, minors or non-consensual material are excluded.
      </p>
      <h2>Zero tolerance</h2>
      <p>
        We do not allow content involving anyone under 18, or anyone who did not consent. Any such
        report hides the video immediately; confirmed cases are removed and reported to the relevant
        authorities (in the US, NCMEC). <a href="/report">Report content here</a>.
      </p>
      <h2>Removal requests</h2>
      <p>
        Creators and anyone shown in a video can ask for it to be removed through the{" "}
        <a href="/report">report page</a> or by writing to {OWNER.email}. Copyright notices follow
        our <a href="/dmca">DMCA policy</a>.
      </p>
      <h2>Contact</h2>
      <p>
        {OWNER.company}, {OWNER.address}, {OWNER.email}
      </p>
    </LegalPage>
  ),
});
