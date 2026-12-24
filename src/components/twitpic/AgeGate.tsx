import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ageChoice, updateSettings, useSettings } from "@/lib/twitpic/settings";
import { ADULT_SITE, BRAND } from "@/lib/twitpic/config";

/**
 * First visit: asks once per browser whether the viewer is 18 or older. Adults get sensitive and
 * 18+ videos on; everyone else keeps safe videos only. Settings can change either later.
 */
export function AgeGate() {
  const { age } = useSettings();
  // The server can't know the answer (it lives in localStorage), so only ask after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const open = mounted && age === "unasked";

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  const choose = (a: "adult" | "minor") => {
    if (ADULT_SITE && a === "minor") {
      // There is nothing here for under-18s: send them away.
      window.location.replace("https://www.google.com/");
      return;
    }
    updateSettings(ageChoice(a));
    if (ADULT_SITE) return;
    if (a === "adult")
      toast("Everything is on", {
        description:
          "Sensitive and 18+ videos show alongside the rest. Turn either off in Settings.",
      });
    else
      toast("Safe videos only", {
        description:
          "Sensitive and 18+ videos are filtered out. Nothing age-restricted will appear.",
      });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-md sm:items-center sm:p-4">
      <div
        role="dialog"
        // Search engines quote the page's own description, not this notice.
        data-nosnippet=""
        aria-modal="true"
        aria-labelledby="age-gate-title"
        aria-describedby="age-gate-text"
        className="relative flex w-full max-w-[480px] flex-col items-center gap-3.5 rounded-t-[24px] border-t border-line bg-background px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[104px] text-center text-foreground sm:rounded-[24px] sm:border sm:px-10 sm:pb-8 sm:pt-24"
      >
        <PlayMascot className="absolute -top-[78px] left-1/2 size-[150px] -translate-x-1/2" />
        <Badge18 className="absolute left-6 top-6 size-14" />
        <h1 id="age-gate-title" className="text-[28px] font-extrabold leading-tight tracking-tight">
          Before you watch
        </h1>
        {ADULT_SITE ? (
          <p id="age-gate-text" className="text-[16px] leading-normal text-muted-foreground">
            {BRAND} is an adult website with sexually explicit videos. Enter only if you are 18 or
            older (or the age of majority where you live) and viewing adult material is legal for
            you. By entering you agree to the{" "}
            <a href="/terms" className="font-semibold underline">
              Terms
            </a>
            .
          </p>
        ) : (
          <p id="age-gate-text" className="text-[16px] leading-normal text-muted-foreground">
            Some videos on {BRAND} are age-restricted: nudity, sexual content, violence and shocking
            footage. By entering you confirm you are 18 or older, or the age of majority where you
            live.
          </p>
        )}
        <button
          type="button"
          onClick={() => choose("adult")}
          className="mt-3.5 h-14 w-full rounded-full bg-[#EC5D5E] text-[17px] font-bold text-white outline-none transition-colors hover:bg-[#d94c4d] focus-visible:ring-2 focus-visible:ring-[#EC5D5E] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {ADULT_SITE ? "I'm 18 or older: enter" : "I'm 18 or older"}
        </button>
        <button
          type="button"
          onClick={() => choose("minor")}
          className="h-11 rounded-full px-4 text-[16px] font-semibold text-[#F28B8C] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#EC5D5E]"
        >
          {ADULT_SITE ? "I'm under 18: leave" : "I'm under 18: safe videos only"}
        </button>
      </div>
    </div>
  );
}

/** Xtube's mark, the red brush-stroke X on its dark tile (the app icon), peeking over the sheet. */
function PlayMascot({ className }: { className?: string }) {
  return (
    <span className={`grid place-items-center ${className}`} aria-hidden>
      <img
        src="/apple-touch-icon.png"
        alt=""
        width={180}
        height={180}
        className="size-[110px] rounded-[26px] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_16px_40px_rgba(0,0,0,0.7)]"
      />
    </span>
  );
}

/** The 18+ sign: an octagon in the logo's red. */
function Badge18({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" className={className} role="img" aria-label="18 plus">
      <path d="M17 2 H39 L54 17 V39 L39 54 H17 L2 39 V17 Z" fill="#EC5D5E" />
      <text
        x="28"
        y="35"
        textAnchor="middle"
        fontSize="20"
        fontWeight="800"
        fill="#fff"
        fontFamily="inherit"
      >
        18+
      </text>
    </svg>
  );
}
