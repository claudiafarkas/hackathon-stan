"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import {
  createMiniNetworkAction,
  deleteMiniNetworkAction,
  renameMiniNetworkAction,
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
          : "A ring around people already on your graph. It doesn't change who you're connected with."}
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

export function MiniNetworkBoard({
  networks,
  people,
  focusedIds,
  onToggleFocus,
}: {
  networks: GraphNetwork[];
  people: { id: string; name: string }[];
  focusedIds: string[];
  onToggleFocus: (networkId: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const names = new Map(people.map((person) => [person.id, person.name]));

  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="w-full">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-center justify-between text-xs text-muted"
        >
          Mini networks
          <span aria-hidden>{open ? "Hide" : "Show"}</span>
        </button>
      </legend>
      {open ? (
        <div className="mt-2 flex flex-col gap-3">
          {networks.length === 0 ? <p className="text-sm text-muted">None yet.</p> : null}
          {networks.map((network) => (
            <NetworkCard
              key={network.id}
              network={network}
              names={names}
              people={people}
              focused={focusedIds.includes(network.id)}
              onToggleFocus={() => onToggleFocus(network.id)}
            />
          ))}
          <NewMiniNetwork />
          <p className="text-xs leading-relaxed text-muted">
            Click a network to highlight those people. Add someone from here, or from their card.
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">
          {networks.length === 0 ? "None yet." : `${networks.length} ${networks.length === 1 ? "network" : "networks"}`}
        </p>
      )}
    </fieldset>
  );
}

function NetworkCard({
  network,
  names,
  people,
  focused,
  onToggleFocus,
}: {
  network: GraphNetwork;
  names: Map<string, string>;
  people: { id: string; name: string }[];
  focused: boolean;
  onToggleFocus: () => void;
}) {
  const [name, setName] = useState(network.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  useEffect(() => setName(network.name), [network.name]);
  const available = people.filter((person) => !network.memberIds.includes(person.id));

  function saveName() {
    const next = name.trim();
    if (!next || next === network.name) {
      setName(network.name);
      return;
    }
    startTransition(async () => {
      const result = await renameMiniNetworkAction({ networkId: network.id, name: next });
      setError(result.error);
      if (result.error) setName(network.name);
    });
  }

  function changeMember(personId: string, include: boolean) {
    startTransition(async () => {
      const result = await toggleMiniNetworkMemberAction({ networkId: network.id, personId, include });
      setError(result.error);
    });
  }

  return (
    <div className="rounded-2xl border border-line/80 bg-white/50 p-2.5">
      <button
        type="button"
        aria-pressed={focused}
        onClick={onToggleFocus}
        className={`flex h-10 w-full items-center gap-2 rounded-full border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
          focused ? "border-transparent text-white" : "border-line bg-white/70 text-muted"
        }`}
        style={focused ? { backgroundColor: network.color } : undefined}
      >
        {focused ? <Check /> : <span aria-hidden className="h-2 w-2 rounded-full opacity-50" style={{ backgroundColor: network.color }} />}
        <span className="min-w-0 flex-1 truncate text-left">{network.name}</span>
        <span className={focused ? "text-white/80" : "text-muted"}>{network.memberIds.length}</span>
      </button>
      <label className="mt-2 block text-xs text-muted">
        Name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={saveName}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveName();
            }
          }}
          maxLength={32}
          className="mt-1 h-10 w-full rounded-full border border-line bg-white px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
        />
      </label>
      <ul className="mt-2 flex flex-col gap-1">
        {network.memberIds.length === 0 ? <li className="text-xs text-muted">No one yet.</li> : null}
        {network.memberIds.map((id) => (
          <li key={id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{names.get(id) ?? "Not on this graph"}</span>
            <button
              type="button"
              disabled={pending}
              onClick={() => changeMember(id, false)}
              className="shrink-0 text-xs text-blue underline-offset-4 hover:underline disabled:opacity-60"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {available.length > 0 ? (
        <label className="mt-2 block text-xs text-muted">
          Add a person
          <select
            value=""
            disabled={pending}
            onChange={(event) => {
              const personId = event.target.value;
              if (personId) changeMember(personId, true);
            }}
            className="mt-1 h-10 w-full rounded-full border border-line bg-white px-3 text-sm text-ink"
          >
            <option value="">Choose someone</option>
            {available.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const result = await deleteMiniNetworkAction(network.id);
            setError(result.error);
          });
        }}
        className="mt-2 text-xs text-blue underline-offset-4 hover:underline disabled:opacity-60"
      >
        Delete network
      </button>
      {error ? <p className="mt-1 text-xs text-ink">{error}</p> : null}
    </div>
  );
}

function Check() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
      <path d="M2 6.2 4.6 8.8 10 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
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
