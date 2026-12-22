import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, OWNER } from "@/components/twitpic/LegalPage";
import { BRAND } from "@/lib/twitpic/config";

export const Route = createFileRoute("/2257")({
  head: () => ({ meta: [{ title: `18 U.S.C. 2257 statement — ${BRAND}` }] }),
  component: () => (
    <LegalPage title="18 U.S.C. 2257 record-keeping statement">
      <p>
        {BRAND} is not a producer (primary or secondary) of any of the visual content it shows. All
        videos are posted by third-party creators on their own X accounts; {BRAND} only displays and
        links to those public posts.
      </p>
      <p>
        The creators included on {BRAND} sell through platforms that verify their identity and age
        and require records for everyone who appears in their content. Records required by 18 U.S.C.
        2257 for any video are held by the creator who produced it.
      </p>
      <p>
        For content {BRAND} itself produces (none at present), the custodian of records is:{" "}
        {OWNER.custodian}.
      </p>
      <p>
        To report a video that may show someone under 18, use the <a href="/report">report page</a>:
        the video is hidden at once.
      </p>
    </LegalPage>
  ),
});
