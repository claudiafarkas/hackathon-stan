"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  createMiniNetworkAction,
  deleteMiniNetworkAction,
  toggleMiniNetworkMemberAction,
} from "@/app/actions/networks";
import type { GraphNetwork } from "@/lib/graph-layout";

export function NewMiniNetwork({
  personId,
  personName,
}: {
  personId?: string;
  personName?: string;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = name.trim();
    if (!next) {
      setError("Give it a name.");
      return;
    }
    startTransition(async () => {
      const result = await createMiniNetworkAction({ name: next, personId });
      setError(result.error);
      if (!result.error) setName("");
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-3">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={32}
          placeholder="New mini network"
          aria-label="New mini network"
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-white/80 px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-10 shrink-0 rounded-full bg-ink px-3 text-sm text-white disabled:opacity-60"
        >
          {personId ? "Add" : "Create"}
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {personName
          ? `Creates a network and adds ${personName}.`
          : "Mini networks float beside your graph. They don't change who you're connected with."}
      </p>
      {error ? <p className="mt-1 text-xs text-ink">{error}</p> : null}
    </form>
  );
}

export function MiniNetworkMembership({
  personId,
  personName,
  networks,
}: {
  personId: string;
  personName: string;
  networks: GraphNetwork[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle(network: GraphNetwork) {
    const include = !network.memberIds.includes(personId);
    setPendingId(network.id);
    startTransition(async () => {
      const result = await toggleMiniNetworkMemberAction({
        networkId: network.id,
        personId,
        include,
      });
      setError(result.error);
      setPendingId(null);
    });
  }

  return (
    <div className="mt-4 border-t border-line/80 pt-3">
      <p className="text-xs text-muted">Mini networks</p>
      {networks.length > 0 ? (
        <div className="mt-2 flex flex-col gap-2">
          {networks.map((network) => {
            const included = network.memberIds.includes(personId);
            return (
              <button
                key={network.id}
                type="button"
                aria-pressed={included}
                disabled={pendingId === network.id}
                onClick={() => toggle(network)}
                className={`inline-flex h-10 items-center gap-2 rounded-full border px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                  included ? "border-transparent text-ink" : "border-line bg-white/50 text-muted"
                }`}
                style={included ? { backgroundColor: `${network.color}2e` } : undefined}
              >
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: network.color }} />
                <span className="min-w-0 flex-1 truncate">{included ? `In ${network.name}` : `Add to ${network.name}`}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">None yet.</p>
      )}
      <NewMiniNetwork personId={personId} personName={personName} />
      {error ? <p className="mt-1 text-xs text-ink">{error}</p> : null}
    </div>
  );
}

export function DeleteMiniNetwork({ networkId, onDone }: { networkId: string; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const result = await deleteMiniNetworkAction(networkId);
            if (result.error) {
              setError(result.error);
              return;
            }
            onDone();
          });
        }}
        className="text-sm text-blue underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60"
      >
        Delete this network
      </button>
      {error ? <p className="mt-1 text-xs text-ink">{error}</p> : null}
    </div>
  );
}
