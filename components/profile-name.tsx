"use client";

import { useLayoutEffect, useRef } from "react";

export function ProfileName({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const parts = splitName(name);

  useLayoutEffect(() => {
    const heading = ref.current;
    if (!heading) return;

    const qr = heading.parentElement?.querySelector("[data-profile-qr]");
    if (!qr) return;

    const fit = () => {
      const lines = [...heading.querySelectorAll("span")];
      const target = qr.getBoundingClientRect().height;
      const available = heading.clientWidth;
      if (target < 1 || available < 1 || lines.length === 0) return;
      let low = 16;
      let high = 48;
      let best = 16;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        heading.style.fontSize = `${mid}px`;
        const widest = Math.max(...lines.map((line) => line.scrollWidth));
        const height = heading.getBoundingClientRect().height;
        if (height <= target + 1 && widest <= available + 1) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      heading.style.fontSize = `${best}px`;
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(heading);
    observer.observe(qr);
    return () => observer.disconnect();
  }, [name]);

  return (
    <h1 ref={ref} className="flex min-w-0 flex-1 flex-col font-semibold leading-none tracking-tight">
      {parts.map((part, index) => (
        <span key={index} className="w-max">
          {part}
        </span>
      ))}
    </h1>
  );
}

function splitName(name: string): string[] {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return [name];
  return [parts[0], parts.slice(1).join(" ")];
}
