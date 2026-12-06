"use client";

import { updateConnectionSide } from "@/app/actions/connections";
import { secondaryButton } from "@/components/ui";

export function ConnectionVisibility({
  otherUserId,
  returnTo,
  isPublic,
  isClose,
}: {
  otherUserId: string;
  returnTo: string;
  isPublic: boolean;
  isClose: boolean;
}) {
  return (
    <div className="mt-3 flex flex-col items-start gap-2">
      {isPublic ? (
        <p className="text-xs text-muted">Public network</p>
      ) : (
        <form action={updateConnectionSide}>
          <input type="hidden" name="otherUserId" value={otherUserId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="visibilityAction" value="public" />
          <button type="submit" className={secondaryButton}>
            Move to public network
          </button>
        </form>
      )}
      <form action={updateConnectionSide}>
        <input type="hidden" name="otherUserId" value={otherUserId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <input type="hidden" name="visibilityAction" value={isClose ? "unclose" : "close"} />
        <button type="submit" className={secondaryButton}>
          {isClose ? "Clear close friend" : "Mark as close friend"}
        </button>
      </form>
      {isClose && !isPublic ? (
        <p className="text-xs text-muted">Close friend stays off the public network.</p>
      ) : null}
    </div>
  );
}
