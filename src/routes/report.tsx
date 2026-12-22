import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { LegalPage } from "@/components/twitpic/LegalPage";
import { API_BASE, BRAND } from "@/lib/twitpic/config";
import { voterId } from "@/lib/twitpic/library";

type Reason = "minor" | "consent" | "copyright" | "other";
const REASONS: { value: Reason; label: string }[] = [
  { value: "minor", label: "Someone in it may be under 18" },
  { value: "consent", label: "It's me (or someone I represent) and I didn't consent to it" },
  { value: "copyright", label: "It's my copyrighted content" },
  { value: "other", label: "Something else" },
];

/** /report?v=<video id>: report a video or an account, or ask for content to be removed. */
export const Route = createFileRoute("/report")({
  validateSearch: (s: Record<string, unknown>): { v?: string } =>
    typeof s["v"] === "string" && /^\d{1,25}$/.test(s["v"]) ? { v: s["v"] } : {},
  head: () => ({
    meta: [
      { title: `Report or remove content — ${BRAND}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { v } = Route.useSearch();
  const [reason, setReason] = useState<Reason | null>(null);
  const [handle, setHandle] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | string>("idle");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const u = new URL(API_BASE);
      u.searchParams.set("action", "report");
      const r = await fetch(u.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: v, handle, reason, details, contact, device: voterId() }),
      });
      const d = (await r.json().catch(() => null)) as { error?: string } | null;
      setState(r.ok ? "sent" : (d?.error ?? "Couldn't send the report. Try again."));
    } catch {
      setState("Couldn't send the report. Try again.");
    }
  }

  if (state === "sent") {
    return (
      <LegalPage title="Thank you">
        <p>
          We got your report.{" "}
          {reason === "minor" || reason === "consent"
            ? "The video is already hidden for everyone while we review it."
            : "We review every report, usually within 24 hours."}
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage title="Report or remove content">
      <p>
        Every video on {BRAND} comes from a creator&apos;s own X account. If a video shouldn&apos;t
        be here, tell us. Reports that someone may be under 18, or didn&apos;t consent, hide the
        video at once while we review it.
      </p>
      <form onSubmit={send} className="space-y-4 text-foreground">
        {v ? (
          <p className="rounded-xl bg-surface px-3 py-2 text-[14px]">Reporting video {v}</p>
        ) : (
          <label className="block space-y-1 text-[14px] font-semibold">
            Which X account? (or open the video and press its flag)
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@handle"
              className="h-11 w-full rounded-xl border bg-background px-3 font-normal"
            />
          </label>
        )}
        <fieldset className="space-y-2">
          <legend className="text-[14px] font-semibold">What&apos;s wrong?</legend>
          {REASONS.map((r) => (
            <label key={r.value} className="flex items-center gap-2 text-[15px]">
              <input
                type="radio"
                name="reason"
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
              />
              {r.label}
            </label>
          ))}
        </fieldset>
        <label className="block space-y-1 text-[14px] font-semibold">
          Details
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={4}
            className="w-full rounded-xl border bg-background px-3 py-2 font-normal"
          />
        </label>
        <label className="block space-y-1 text-[14px] font-semibold">
          Your email (optional, so we can reply)
          <input
            type="email"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            className="h-11 w-full rounded-xl border bg-background px-3 font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={!reason || (!v && !handle.trim()) || state === "sending"}
          className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-50"
        >
          {state === "sending" ? "Sending…" : "Send report"}
        </button>
        {state !== "idle" && state !== "sending" && (
          <p className="text-[14px] text-destructive">{state}</p>
        )}
      </form>
    </LegalPage>
  );
}
