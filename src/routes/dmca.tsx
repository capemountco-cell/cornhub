import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, OWNER } from "@/components/twitpic/LegalPage";
import { BRAND } from "@/lib/twitpic/config";

export const Route = createFileRoute("/dmca")({
  head: () => ({ meta: [{ title: `DMCA policy — ${BRAND}` }] }),
  component: () => (
    <LegalPage title="DMCA and copyright policy">
      <p>
        {BRAND} respects copyright. If a video on {BRAND} uses your copyrighted work without
        permission, send a notice with: the work, the {BRAND} page or video, your contact details, a
        statement of good-faith belief that the use is not authorized, a statement that the notice
        is accurate and, under penalty of perjury, that you are the owner or authorized to act for
        them, and your signature.
      </p>
      <p>
        Send it through the <a href="/report">report page</a> (choose &quot;It&apos;s my copyrighted
        content&quot;) or to our designated agent: {OWNER.dmcaAgent}.
      </p>
      <p>
        We remove the content promptly, and take an account off the site entirely after repeated
        valid notices.
      </p>
    </LegalPage>
  ),
});
