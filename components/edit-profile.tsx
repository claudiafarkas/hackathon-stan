"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveProfile } from "@/app/actions/profile";
import { field, label, primaryButton, secondaryButton } from "@/components/ui";

export function EditProfile({
  name,
  title,
  industry,
  linkedin,
  heading,
  qr,
}: {
  name: string;
  title: string | null;
  industry: string | null;
  linkedin: string | null;
  heading: ReactNode;
  qr: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await saveProfile({
        name: String(data.get("name") ?? ""),
        title: String(data.get("title") ?? ""),
        industry: String(data.get("industry") ?? ""),
        linkedin: String(data.get("linkedin") ?? ""),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
    });
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        {heading}
        <button
          type="button"
          aria-label="Edit profile"
          aria-expanded={open}
          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink/70 transition duration-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          onClick={() => {
            setError(null);
            setOpen((value) => !value);
          }}
        >
          <PencilIcon />
        </button>
        {qr}
      </div>
      {!open && (industry || title) ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {industry ? <ProfileTag label="Industry" value={industry} /> : <span />}
          {title ? <ProfileTag label="Title" value={title} /> : null}
        </div>
      ) : null}
      {open ? (
        <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-3">
          <Field id="profile-name" name="name" label="Name" defaultValue={name} required />
          <Field id="profile-title" name="title" label="Title" defaultValue={title ?? ""} />
          <Field id="profile-industry" name="industry" label="Industry" defaultValue={industry ?? ""} />
          <Field
            id="profile-linkedin"
            name="linkedin"
            label="LinkedIn"
            defaultValue={linkedin ?? ""}
            placeholder="linkedin.com/in/your-name"
          />
          {error ? (
            <p role="alert" className="text-sm">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <button type="submit" className={`${primaryButton} disabled:opacity-60`} disabled={pending}>
              {pending ? "Saving" : "Save"}
            </button>
            <button
              type="button"
              className={`${secondaryButton} disabled:opacity-60`}
              disabled={pending}
              onClick={() => {
                setError(null);
                setOpen(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function ProfileTag({ label: caption, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-2xl border border-white/80 bg-white/50 px-2 py-1 text-[11px] leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-md">
      <span className="text-muted">{caption}</span>
      <span>{value}</span>
    </span>
  );
}

function Field({
  id,
  name,
  label: caption,
  defaultValue,
  placeholder,
  required,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label htmlFor={id} className={label}>
      {caption}
      <input
        id={id}
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        maxLength={name === "name" ? 80 : name === "linkedin" ? 200 : 48}
        className={field}
      />
    </label>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M9.4 3.1l3.5 3.5L6.2 13.3H2.7V9.8L9.4 3.1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M8.2 4.3l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
