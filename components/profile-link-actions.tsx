"use client";

import { useState } from "react";
import { secondaryButton } from "@/components/ui";

export function ProfileLinkActions({ url }: { url: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote("Copied");
    } catch {
      setNote("Couldn't copy");
    }
  }

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy();
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" className={secondaryButton} onClick={() => void copy()}>
        Copy link
      </button>
      <button type="button" className={secondaryButton} onClick={() => void share()}>
        Share
      </button>
      {note ? <span className="text-xs text-muted">{note}</span> : null}
    </div>
  );
}
