"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { textButton } from "@/components/ui";
import type { LaidOutGraph, LaidOutNode } from "@/lib/graph-layout";

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 1.7;

export function GraphCanvas({ scene }: { scene: LaidOutGraph }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
    nodeId: string | null;
  } | null>(null);
  const movedRef = useRef(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bubble, setBubble] = useState<{ left: number; top: number } | null>(null);

  const selected = scene.nodes.find((node) => node.id === selectedId) ?? null;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const next = event.deltaY > 0 ? 0.93 : 1.07;
      setZoom((current) => clamp(current * next, MIN_ZOOM, MAX_ZOOM));
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const onClick = (event: MouseEvent) => {
      if (movedRef.current) {
        movedRef.current = false;
        return;
      }
      const target = event.target as Element | null;
      if (!target?.closest) return;
      if (target.closest("[data-bubble]")) return;
      const node = target.closest("[data-node]");
      setSelectedId(node?.getAttribute("data-node") ?? null);
    };
    frame.addEventListener("click", onClick);
    return () => frame.removeEventListener("click", onClick);
  }, []);

  useLayoutEffect(() => {
    if (!selected) {
      setBubble(null);
      return;
    }
    const frame = frameRef.current;
    const dot = frame?.querySelector<SVGGraphicsElement>(`[data-node="${cssEscape(selected.id)}"]`);
    if (!frame || !dot) return;
    const frameBox = frame.getBoundingClientRect();
    const dotBox = dot.getBoundingClientRect();
    const width = 272;
    const height = 250;
    let left = dotBox.right - frameBox.left + 14;
    let top = dotBox.top - frameBox.top - 12;
    if (left + width > frameBox.width - 8) left = dotBox.left - frameBox.left - width - 14;
    if (left < 8) left = 8;
    if (top + height > frameBox.height - 8) top = frameBox.height - height - 8;
    if (top < 8) top = 8;
    setBubble({ left, top });
  }, [selected, pan, zoom, scene]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as Element).closest("[data-bubble]")) return;
    movedRef.current = false;
    const node = (event.target as Element).closest("[data-node]");
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
      nodeId: node?.getAttribute("data-node") ?? null,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (drag.moved) setPan({ x: drag.panX + dx, y: drag.panY + dy });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    movedRef.current = drag.moved;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.moved) return;
    setSelectedId(drag.nodeId);
  }

  return (
    <div
      ref={frameRef}
      className={`relative min-h-0 flex-1 touch-none overflow-hidden ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <svg
        viewBox={scene.viewBox}
        role="group"
        aria-label="Connection graph"
        className="h-full w-full select-none"
        preserveAspectRatio="xMidYMid meet"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        {scene.edges.map((edge) => (
          <line
            key={`${edge.kind}:${edge.fromId}:${edge.toId}`}
            x1={edge.x1}
            y1={edge.y1}
            x2={edge.x2}
            y2={edge.y2}
            stroke={edge.color}
            strokeWidth={edge.kind === "solid" ? 1.35 : edge.kind === "pending" ? 1.15 : 1.2}
            strokeLinecap="round"
            strokeDasharray={edge.kind === "dotted" ? "1.2 6" : undefined}
            strokeOpacity={edge.opacity}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {scene.nodes.map((node) => (
          <g
            key={node.id}
            data-node={node.id}
            role="button"
            tabIndex={0}
            aria-label={nodeAria(node)}
            className="cursor-pointer outline-none"
            onClick={(event) => {
              event.stopPropagation();
              setSelectedId(node.id);
            }}
          >
            <rect {...hitBox(node)} fill="transparent" />
            <circle
              cx={node.x}
              cy={node.y}
              r={node.radius}
              fill={
                node.role === "viewer"
                  ? "#16181d"
                  : node.role === "dotted" || node.role === "pending"
                    ? "#ffffff"
                    : node.color
              }
              stroke={node.role === "viewer" ? "#2f6d66" : node.color}
              strokeWidth={node.role === "viewer" ? 2 : node.role === "pending" ? 1.75 : 1.25}
              strokeDasharray={node.role === "dotted" ? "2.2 2.2" : undefined}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={node.labelX}
              y={node.labelY}
              textAnchor={node.labelAnchor}
              dominantBaseline="central"
              fontSize={12}
              fontFamily="inherit"
              className={`pointer-events-none fill-ink ${
                node.role === "viewer" ? "font-semibold" : "font-medium"
              }`}
            >
              {node.name}
            </text>
          </g>
        ))}
      </svg>
      {selected && bubble ? <ProfileBubble node={selected} left={bubble.left} top={bubble.top} onClose={() => setSelectedId(null)} /> : null}
    </div>
  );
}

function ProfileBubble({
  node,
  left,
  top,
  onClose,
}: {
  node: LaidOutNode;
  left: number;
  top: number;
  onClose: () => void;
}) {
  return (
    <div
      data-bubble
      role="dialog"
      aria-label={`${node.name} profile`}
      className="absolute z-20 w-[17rem] rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-[0_18px_50px_rgba(90,70,120,0.16)] backdrop-blur-xl"
      style={{ left, top }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium" style={{ color: node.role === "viewer" ? "#2f6d66" : node.color }}>
            {roleLabel(node)}
          </p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{node.name}</h3>
          {node.industry || node.title ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {node.industry ? <BubbleTag label="Industry" value={node.industry} /> : null}
              {node.title ? <BubbleTag label="Title" value={node.title} /> : null}
            </ul>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="rounded-full px-2 py-0.5 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
        >
          ×
        </button>
      </div>
      <dl className="mt-3 flex flex-col gap-2 text-sm">
        <div>
          <dt className="text-muted">Email</dt>
          <dd className="mt-0.5 break-all">
            <a href={`mailto:${node.email}`} className="underline-offset-4 hover:underline">
              {node.email}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-muted">LinkedIn</dt>
          <dd className="mt-0.5 break-all">
            {node.linkedin_url ? (
              <a
                href={node.linkedin_url}
                target="_blank"
                rel="noreferrer"
                className="text-blue underline-offset-4 hover:underline"
              >
                {node.linkedin_url.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            ) : (
              <span className="text-muted">Not listed.</span>
            )}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm leading-5 text-muted">{node.summary}</p>
      <Link href={`/u/${node.id}`} className={`${textButton} mt-4 inline-block`}>
        View profile
      </Link>
    </div>
  );
}

function BubbleTag({ label, value }: { label: string; value: string }) {
  return (
    <li className="inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/70 px-2 py-0.5 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
      <span className="text-muted">{label}</span>
      <span>{value}</span>
    </li>
  );
}

function hitBox(node: LaidOutNode): { x: number; y: number; width: number; height: number } {
  const labelWidth = Math.max(48, node.name.length * 6.4);
  const left =
    node.labelAnchor === "start"
      ? node.labelX
      : node.labelAnchor === "end"
        ? node.labelX - labelWidth
        : node.labelX - labelWidth / 2;
  const right = left + labelWidth;
  const x = Math.min(node.x - node.radius, left) - 6;
  const y = Math.min(node.y - node.radius, node.labelY - 10) - 4;
  const maxX = Math.max(node.x + node.radius, right) + 6;
  const maxY = Math.max(node.y + node.radius, node.labelY + 10) + 4;
  return { x, y, width: maxX - x, height: maxY - y };
}

function nodeAria(node: LaidOutNode): string {
  return `${node.name}, ${roleLabel(node).toLowerCase()}`;
}

function roleLabel(node: LaidOutNode): string {
  if (node.role === "viewer" || node.linkKind === "you") return "You";
  if (node.role === "pending" || node.linkKind === "pending") return "Pending";
  if (node.role === "dotted") return "Most recently connected";
  return "Confirmed";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/"/g, "");
}
