"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { rememberWelcome } from "@/app/actions/welcome";
import { AristotleDrawing } from "@/components/aristotle-drawing";

const steps = [
  {
    number: "01",
    title: "Connect",
    body: "Exchange profiles and remember who you meet.",
  },
  {
    number: "02",
    title: "Discover",
    body: "Explore your network and paths to new people.",
  },
  {
    number: "03",
    title: "Reconnect",
    body: "Find shared spaces and opportunities to meet again.",
  },
];

export function WelcomeGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function continueIn() {
    setError(null);
    try {
      await rememberWelcome();
    } catch {
      setError("LinkUp couldn't remember that on this browser. Try again.");
      return;
    }
    setOpen(false);
    const params = new URLSearchParams(window.location.search);
    params.delete("welcome");
    const next = params.size > 0 ? `/?${params.toString()}` : "/";
    router.replace(next);
  }

  return (
    <>
      <div
        className={open ? "h-dvh overflow-hidden" : "contents"}
        inert={open ? true : undefined}
        aria-hidden={open ? true : undefined}
      >
        {children}
      </div>
      {open ? <WelcomeScreen onContinue={continueIn} error={error} /> : null}
    </>
  );
}

function WelcomeScreen({
  onContinue,
  error,
}: {
  onContinue: () => Promise<void>;
  error: string | null;
}) {
  const [pending, startTransition] = useTransition();

  function continueIn() {
    startTransition(async () => {
      await onContinue();
    });
  }

  return (
    <div className="welcome-page fixed inset-0 z-50 overflow-y-auto bg-[#f7f3f4] text-ink">
      <div aria-hidden className="atmosphere pointer-events-none fixed inset-[-12%]" />
      <div className="relative mx-auto w-full max-w-lg px-5 pt-5 pb-10 sm:px-6 sm:pt-8">
        <p className="font-sans text-lg font-semibold tracking-tight">LinkUp</p>

        <header className="mt-8 text-center sm:mt-10">
          <h1 className="welcome-script text-5xl leading-none sm:text-6xl">Welcome</h1>
          <p className="mx-auto mt-5 text-[1.85rem] leading-[1.15] sm:text-[2.35rem]">
            Good connections shouldn't end when the event does.
          </p>
          <p className="mx-auto mt-4 max-w-md font-sans text-[15px] leading-relaxed text-muted sm:text-base">
            LinkUp helps you keep track of the people you meet, discover who you could reach
            through them, and find the shared spaces where connections can grow.
          </p>
        </header>

        <section
          className="mt-8 rounded-[28px] border border-black/8 bg-white/70 px-5 py-6 shadow-[0_16px_40px_rgba(90,70,120,0.08)] backdrop-blur-xl sm:px-6 sm:py-7"
          aria-label="The idea behind LinkUp"
        >
          <div className="grid size-[4.75rem] place-items-center rounded-[18px] bg-[#e4dcf4]">
            <AristotleDrawing className="h-14 w-12 text-ink" />
          </div>
          <p className="mt-5 text-[1.35rem] leading-snug italic sm:text-2xl">
            Friendship grows through shared time, not contact lists.
          </p>
          <p className="mt-4 font-sans text-sm leading-relaxed text-muted">
            Inspired by propinquity: the idea that familiarity grows through proximity, repeated
            encounters, and shared experiences.
          </p>
        </section>

        <ol className="mt-9 space-y-7">
          {steps.map((step) => (
            <li key={step.number}>
              <h2 className="font-sans text-lg tracking-tight sm:text-xl">
                <span className="mr-2.5 font-medium text-muted">{step.number}</span>
                <span className="font-semibold">{step.title}</span>
              </h2>
              <p className="mt-1.5 font-sans text-[15px] leading-snug text-muted sm:text-base">
                {step.body}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-10 text-center">
          <p className="welcome-script text-[1.7rem] leading-tight sm:text-[1.85rem]">
            Your network starts with
            <br />
            the people you already know.
          </p>
          {error ? (
            <p className="mt-4 font-sans text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-8 py-3 font-sans text-base font-medium text-white transition duration-200 hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60"
            onClick={continueIn}
            disabled={pending}
            aria-busy={pending}
          >
            Get started
          </button>
        </div>
      </div>
    </div>
  );
}
