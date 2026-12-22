import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { BackIcon } from "@/components/twitpic/icons";
import {
  ContentSettings,
  TopicSettings,
  PairingSettings,
  PeopleSettings,
  PlaybackSettings,
  RecommendationSettings,
} from "@/components/twitpic/PlaybackSettings";
import { ADULT_SITE } from "@/lib/twitpic/config";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Cornhub" },
      { name: "description", content: "Content, playback and recommendation settings." },
    ],
  }),
  component: SettingsPage,
});

/** The sliders button in the header opens this, as it opens Settings in the iOS app. */
function SettingsPage() {
  const router = useRouter();
  return (
    <AppShell>
      <section className="mx-auto max-w-xl px-4 pb-10 pt-4 md:box-content">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.history.back()}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface transition-colors hover:bg-secondary"
          >
            <BackIcon className="size-5" />
          </button>
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.01em]">Settings</h1>
        </div>
        {!ADULT_SITE && <ContentSettings />}
        <TopicSettings />
        <PairingSettings />
        <PeopleSettings />
        <PlaybackSettings />
        <RecommendationSettings />
      </section>
    </AppShell>
  );
}
