"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { glassPanel, primaryButton, secondaryButton, field, label } from "@/components/ui";
import { profileIdFromLink } from "@/lib/profile-link";

export function ScanProfile() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-2xl border border-white/80 bg-white/45 px-2.5 py-1 text-xs text-ink shadow-[0_8px_24px_rgba(90,70,120,0.12)] backdrop-blur-xl transition duration-200 hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue sm:px-4 sm:py-1.5 sm:text-sm"
        aria-label="Scan a profile"
        onClick={() => setOpen(true)}
      >
        <span className="sm:hidden">Scan</span>
        <span className="hidden sm:inline">Scan a profile</span>
      </button>
      {open ? createPortal(<ScanDialog onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function ScanDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [cameraMessage, setCameraMessage] = useState("Looking for a camera…");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const holder = {
      cancelled: false,
      stream: null as MediaStream | null,
      timer: 0,
      found: false,
      waiting: 0,
    };

    function cameraUnavailable() {
      if (!holder.cancelled) {
        setCameraMessage("The camera isn't available. Paste the profile link instead.");
      }
    }

    async function start() {
      if (!video || !navigator.mediaDevices?.getUserMedia) {
        cameraUnavailable();
        return;
      }

      holder.waiting = window.setTimeout(() => {
        if (!holder.cancelled && !holder.stream) cameraUnavailable();
      }, 8000);

      try {
        holder.stream = await openCamera();
      } catch {
        cameraUnavailable();
        return;
      }

      if (holder.cancelled) {
        stopStream(holder.stream);
        return;
      }

      video.srcObject = holder.stream;
      try {
        await video.play();
      } catch {
        if (holder.cancelled) return;
        stopStream(holder.stream);
        cameraUnavailable();
        return;
      }
      if (holder.cancelled) return;
      setCameraMessage("");

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        setCameraMessage("The camera isn't available. Paste the profile link instead.");
        return;
      }

      const { default: jsQR } = await import("jsqr");
      if (holder.cancelled) return;

      let lastScan = 0;
      const tick = (now: number) => {
        holder.timer = requestAnimationFrame(tick);
        if (holder.found || now - lastScan < 200) return;
        if (video.readyState < video.HAVE_ENOUGH_DATA || video.videoWidth === 0) return;
        lastScan = now;

        const scale = video.videoWidth > 720 ? 720 / video.videoWidth : 1;
        const width = Math.max(1, Math.floor(video.videoWidth * scale));
        const height = Math.max(1, Math.floor(video.videoHeight * scale));
        canvas.width = width;
        canvas.height = height;
        context.drawImage(video, 0, 0, width, height);
        const image = context.getImageData(0, 0, width, height);
        const code = jsQR(image.data, width, height, { inversionAttempts: "dontInvert" });
        if (!code?.data) return;

        const id = profileIdFromLink(code.data);
        if (!id) {
          setLinkError("That QR code isn't a LinkUp profile.");
          return;
        }
        holder.found = true;
        cancelAnimationFrame(holder.timer);
        stopStream(holder.stream);
        onCloseRef.current();
        router.push(`/u/${id}`);
      };
      holder.timer = requestAnimationFrame(tick);
    }

    void start();
    return () => {
      holder.cancelled = true;
      holder.found = true;
      window.clearTimeout(holder.waiting);
      cancelAnimationFrame(holder.timer);
      stopStream(holder.stream);
      if (video) video.srcObject = null;
    };
  }, [router]);

  function openLink(raw: string) {
    const id = profileIdFromLink(raw);
    if (!id) {
      setLinkError("Paste a LinkUp profile link, like the one under a QR code.");
      return;
    }
    onClose();
    router.push(`/u/${id}`);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close scanner"
        className="absolute inset-0 bg-ink/40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-title"
        className={`${glassPanel} relative w-full max-w-md px-6 py-7`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="scan-title" className="text-xl font-semibold tracking-tight">
              Scan a profile
            </h2>
            <p className="mt-1 text-sm text-muted">Point the camera at a LinkUp QR code.</p>
          </div>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Close
          </button>
        </div>

        <div
          className={`mt-5 overflow-hidden rounded-2xl bg-ink ${
            cameraMessage.startsWith("The camera") ? "hidden" : ""
          }`}
        >
          <video
            ref={videoRef}
            muted
            autoPlay
            playsInline
            aria-label="Camera preview"
            className="aspect-square w-full object-cover"
          />
        </div>
        {cameraMessage ? (
          <p className="mt-3 text-sm text-muted" role="status">
            {cameraMessage}
          </p>
        ) : null}
        {linkError ? (
          <p className="mt-3 text-sm" role="alert">
            {linkError}
          </p>
        ) : null}

        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            openLink(link);
          }}
        >
          <label htmlFor="profile-link" className={label}>
            Profile link
          </label>
          <input
            id="profile-link"
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkError(null);
            }}
            placeholder="https://…/u/…"
            autoComplete="off"
            autoFocus
            className={field}
          />
          <button type="submit" className={`${primaryButton} mt-4`}>
            Open profile
          </button>
        </form>
      </div>
    </div>
  );
}

async function openCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
  } catch {
    return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
  }
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
