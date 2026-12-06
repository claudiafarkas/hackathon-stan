"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { realizeConnection } from "@/app/actions/connections";
import { ConnectionVisibility } from "@/components/connection-visibility";
import { DeleteMiniNetwork, MiniNetworkMembership } from "@/components/mini-networks";
import { primaryButton, textButton } from "@/components/ui";
import type { LaidOutEdge, LaidOutGraph, LaidOutNode } from "@/lib/graph-layout";

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 3.2;

export function GraphCanvas({
  scene,
  emphasis = null,
  origin,
}: {
  scene: LaidOutGraph;
  emphasis?: string[] | null;
  origin: string;
}) {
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
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverTarget>(null);
  const [bubble, setBubble] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const [pixelsPerUnit, setPixelsPerUnit] = useState(1);

  const selected = scene.nodes.find((node) => node.id === selectedId) ?? null;
  const pointed: HoverTarget = hover ?? (selected ? { kind: "node", id: selected.id } : null);
  const focus = focusOf(scene, pointed);
  const [keyboardHint, setKeyboardHint] = useState(false);
  const caption = hoverCaption(scene, pointed) ?? (keyboardHint ? "Arrow keys move between people." : null);
  const emphasisIds = emphasis && emphasis.length > 0 ? new Set(emphasis) : null;

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const apply = () => setKeyboardHint(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nodes = new Map(scene.nodes.map((node) => [node.id, node]));
    let raf = 0;

    const paint = (time: number | null) => {
      for (const node of scene.nodes) {
        const group = frame.querySelector<SVGGElement>(`[data-node="${cssEscape(node.id)}"]`);
        if (!group) continue;
        const circle = group.querySelector("[data-dot]");
        if (time === null) {
          group.removeAttribute("transform");
          circle?.setAttribute("r", String(node.radius));
          continue;
        }
        const offset = floatOffset(node.id, time);
        group.setAttribute("transform", `translate(${offset.x} ${offset.y})`);
        circle?.setAttribute("r", String(node.radius * offset.scale));
      }
      for (const edge of scene.edges) {
        const group = frame.querySelector<SVGGElement>(`[data-edge="${cssEscape(edgeKey(edge))}"]`);
        const from = nodes.get(edge.fromId);
        const to = nodes.get(edge.toId);
        if (!group || !from || !to) continue;
        const a = time === null ? null : floatOffset(from.id, time);
        const b = time === null ? null : floatOffset(to.id, time);
        for (const line of group.querySelectorAll("line")) {
          line.setAttribute("x1", String(from.x + (a?.x ?? 0)));
          line.setAttribute("y1", String(from.y + (a?.y ?? 0)));
          line.setAttribute("x2", String(to.x + (b?.x ?? 0)));
          line.setAttribute("y2", String(to.y + (b?.y ?? 0)));
        }
      }
    };

    const loop = (time: number) => {
      paint(media.matches ? null : time);
      if (!media.matches) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (media.matches) paint(null);
      else raf = requestAnimationFrame(loop);
    };
    start();
    media.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(raf);
      media.removeEventListener("change", start);
    };
  }, [scene]);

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
      if (event.key === "Escape") {
        setSelectedId(null);
        return;
      }
      const direction = arrowVector(event.key);
      if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable='true'], [aria-modal='true'], [data-bubble]")
      ) {
        return;
      }
      const origin =
        scene.nodes.find((node) => node.id === selectedId) ??
        scene.nodes.find((node) => node.role === "viewer") ??
        scene.nodes[0];
      if (!origin) return;
      const next = nearestInDirection(scene.nodes, origin, direction);
      if (!next) return;
      event.preventDefault();
      setHover(null);
      setSelectedId(next.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene, selectedId]);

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
    if (!selected) return;
    const frame = frameRef.current;
    const dot = frame?.querySelector<SVGGraphicsElement>(`[data-node="${cssEscape(selected.id)}"]`);
    if (!frame || !dot) return;
    const frameBox = frame.getBoundingClientRect();
    const dotBox = dot.getBoundingClientRect();
    const margin = 72;
    let dx = 0;
    let dy = 0;
    if (dotBox.left < frameBox.left + margin) dx = frameBox.left + margin - dotBox.left;
    else if (dotBox.right > frameBox.right - margin) dx = frameBox.right - margin - dotBox.right;
    if (dotBox.top < frameBox.top + margin) dy = frameBox.top + margin - dotBox.top;
    else if (dotBox.bottom > frameBox.bottom - margin) dy = frameBox.bottom - margin - dotBox.bottom;
    if (dx === 0 && dy === 0) return;
    setPan((current) => ({ x: current.x + dx, y: current.y + dy }));
  }, [selected]);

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
    const width = Math.min(272, frameBox.width - 16);
    const wanted = selected.role === "hub" ? 260 : selected.role === "viewer" ? 280 : 560;
    const height = Math.min(wanted, frameBox.height - 16);
    let left = dotBox.right - frameBox.left + 14;
    let top = dotBox.top - frameBox.top - 12;
    if (left + width > frameBox.width - 8) left = dotBox.left - frameBox.left - width - 14;
    if (left < 8) left = 8;
    if (top + height > frameBox.height - 8) top = frameBox.height - height - 8;
    if (top < 8) top = 8;
    setBubble({ left, top, maxHeight: height });
  }, [selected, pan, zoom, scene]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const apply = () => {
      const svg = frame.querySelector("svg");
      const box = frame.getBoundingClientRect();
      const viewBox = svg?.viewBox.baseVal;
      if (!svg || !viewBox?.width || !viewBox.height || box.height < 1) return;
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      const fit = Math.min(box.width / viewBox.width, box.height / viewBox.height);
      const panNow = panRef.current;
      if (box.width < 800 && Math.abs(zoomRef.current - 1) < 0.02 && panNow.x === 0 && panNow.y === 0) {
        const readable = clamp((14 / 12) / Math.max(fit, 0.05), 1, 2.15);
        const viewer = frame.querySelector<SVGGraphicsElement>('[aria-label$=", you"]');
        if (viewer && readable > 1.05) {
          const dot = viewer.getBoundingClientRect();
          const originX = box.left + box.width / 2;
          const originY = box.top + box.height / 2;
          const nextX = originX + (dot.left + dot.width / 2 - originX) * readable;
          const nextY = originY + (dot.top + dot.height / 2 - originY) * readable;
          setPan({
            x: box.left + box.width * 0.42 - nextX,
            y: box.top + box.height * 0.58 - nextY,
          });
          setZoom(readable);
        }
      }
      setPixelsPerUnit(Math.max(0.05, fit * zoomRef.current));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [scene.viewBox, zoom]);

  function showHover(event: ReactPointerEvent, next: Exclude<HoverTarget, null>) {
    if (event.pointerType !== "mouse") return;
    setHover(next);
  }

  function changeZoom(factor: number) {
    setZoom((current) => clamp(current * factor, MIN_ZOOM, MAX_ZOOM));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as Element).closest("[data-zoom]")) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size >= 2) {
      pinchRef.current = { distance: pointerDistance(pointersRef.current), zoom: zoomRef.current };
      dragRef.current = null;
      return;
    }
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
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    const pinch = pinchRef.current;
    if (pointersRef.current.size >= 2 && pinch && pinch.distance > 0) {
      const ratio = pointerDistance(pointersRef.current) / pinch.distance;
      setZoom(clamp(pinch.zoom * ratio, MIN_ZOOM, MAX_ZOOM));
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      setDragging(true);
      setHover(null);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (drag.moved) setPan({ x: drag.panX + dx, y: drag.panY + dy });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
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
        {scene.edges.map((edge) => {
          const key = edgeKey(edge);
          const active = focus?.edges.has(key) ?? false;
          const from = scene.nodes.find((node) => node.id === edge.fromId);
          const to = scene.nodes.find((node) => node.id === edge.toId);
          const quiet = focus
            ? !active
            : Boolean(emphasisIds && from && to && !(personLit(from, emphasisIds) && personLit(to, emphasisIds)));
          return (
            <g
              key={key}
              data-edge={key}
              className="cursor-pointer"
              style={{ opacity: quiet ? 0.14 : 1, transition: "opacity 160ms ease" }}
              onPointerEnter={(event) => showHover(event, { kind: "edge", id: key })}
              onPointerLeave={() => setHover((current) => (current?.kind === "edge" && current.id === key ? null : current))}
            >
              {edge.kind === "solid" ? (
                <line
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke={edge.color}
                  strokeWidth={screenUnits(edgeWeight(edge, scene) + 4.5, pixelsPerUnit)}
                  strokeLinecap="round"
                  strokeOpacity={0.18}
                  pointerEvents="none"
                />
              ) : null}
              <line
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                stroke={edge.color}
                strokeWidth={screenUnits(edgeWeight(edge, scene) * (active ? 1.8 : 1), pixelsPerUnit)}
                strokeLinecap="round"
                strokeDasharray={edge.kind === "dotted" ? dotPattern(pixelsPerUnit) : undefined}
                strokeOpacity={edge.opacity}
                pointerEvents="none"
              />
              <line
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                stroke="transparent"
                strokeWidth={screenUnits(16, pixelsPerUnit)}
                strokeLinecap="round"
              >
                <title>{from && to ? `${from.name} and ${to.name}` : "Connection"}</title>
              </line>
            </g>
          );
        })}
        {scene.nodes.map((node) => {
          const active = pointed?.kind === "node" && pointed.id === node.id;
          const quiet = focus ? !focus.nodes.has(node.id) : !personLit(node, emphasisIds);
          const rings = scene.networks.filter((network) => node.personId && network.memberIds.includes(node.personId));
          return (
            <g
              key={node.id}
              data-node={node.id}
              role="button"
              tabIndex={0}
              aria-label={nodeAria(node)}
              className="cursor-pointer outline-none"
              style={{ opacity: quiet ? 0.16 : 1, transition: "opacity 160ms ease" }}
              onPointerEnter={(event) => showHover(event, { kind: "node", id: node.id })}
              onPointerLeave={() => setHover((current) => (current?.kind === "node" && current.id === node.id ? null : current))}
              onClick={(event) => {
                event.stopPropagation();
                setSelectedId(node.id);
              }}
            >
              <rect {...hitBox(node)} fill="transparent" />
              {active ? (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.radius + screenUnits(6, pixelsPerUnit)}
                  fill="none"
                  stroke={node.role === "viewer" ? "#2f6d66" : node.color}
                  strokeOpacity={0.45}
                  strokeWidth={screenUnits(1.6, pixelsPerUnit)}
                  pointerEvents="none"
                />
              ) : null}
              <circle
                data-dot=""
                cx={node.x}
                cy={node.y}
                r={node.radius}
                fill={
                  node.role === "hub"
                    ? node.color
                    : hollowNode(node)
                      ? "#ffffff"
                      : node.color
                }
                fillOpacity={node.role === "hub" ? 0.28 : node.private ? 0.35 : 1}
                stroke={node.role === "viewer" ? "#2f6d66" : node.color}
                strokeOpacity={node.private ? 0.4 : 1}
                strokeWidth={screenUnits(node.role === "viewer" ? 2 : node.role === "pending" ? 1.75 : 1.25, pixelsPerUnit)}
              />
              {node.closeFriend ? (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.radius + screenUnits(3.5, pixelsPerUnit)}
                  fill="none"
                  stroke="#2f6d66"
                  strokeOpacity={0.9}
                  strokeWidth={screenUnits(1.6, pixelsPerUnit)}
                  pointerEvents="none"
                />
              ) : null}
              {rings.map((network, index) => (
                <circle
                  key={network.id}
                  cx={node.x}
                  cy={node.y}
                  r={node.radius + screenUnits(5 + index * 3.5, pixelsPerUnit)}
                  fill="none"
                  stroke={network.color}
                  strokeOpacity={0.85}
                  strokeWidth={screenUnits(1.8, pixelsPerUnit)}
                  pointerEvents="none"
                />
              ))}
              <text
                x={node.labelX}
                y={node.labelY}
                textAnchor={node.labelAnchor}
                dominantBaseline="central"
                fontSize={12}
                fontFamily="inherit"
                className={`pointer-events-none fill-ink ${node.role === "viewer" ? "font-semibold" : "font-medium"}`}
              >
                {node.name}
              </text>
              {node.role === "viewer" ? (
                <text
                  x={node.labelX}
                  y={node.labelY + 14}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={11}
                  fontFamily="inherit"
                  className="pointer-events-none fill-muted"
                >
                  (You)
                </text>
              ) : degreeCaption(node) ? (
                <text
                  x={node.labelX}
                  y={node.labelY + 14}
                  textAnchor={node.labelAnchor}
                  dominantBaseline="central"
                  fontSize={11}
                  fontFamily="inherit"
                  className="pointer-events-none fill-muted"
                >
                  {degreeCaption(node)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      {caption ? (
        <p
          aria-live="polite"
          className={`pointer-events-none absolute bottom-3 left-3 z-10 max-w-[calc(100%-4.5rem)] rounded-2xl border border-white/80 bg-white/80 px-3 py-2 text-xs shadow-[0_8px_24px_rgba(90,70,120,0.12)] backdrop-blur-xl ${
            pointed ? "text-ink" : "text-muted"
          }`}
        >
          {caption}
        </p>
      ) : null}
      {selected && bubble ? (
        <ProfileBubble
          node={selected}
          networks={scene.networks}
          left={bubble.left}
          top={bubble.top}
          maxHeight={bubble.maxHeight}
          origin={origin}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
      <div data-zoom className="absolute bottom-3 right-3 z-10 flex flex-col gap-2">
        <ZoomButton label="Zoom in" onClick={() => changeZoom(1.2)}>
          +
        </ZoomButton>
        <ZoomButton label="Zoom out" onClick={() => changeZoom(1 / 1.2)}>
          −
        </ZoomButton>
      </div>
    </div>
  );
}

function ZoomButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/80 bg-white/45 text-xl leading-none text-ink shadow-[0_8px_24px_rgba(90,70,120,0.12)] backdrop-blur-xl transition duration-200 hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
    >
      {children}
    </button>
  );
}

function ProfileBubble({
  node,
  networks,
  left,
  top,
  maxHeight,
  origin,
  onClose,
}: {
  node: LaidOutNode;
  networks: LaidOutGraph["networks"];
  left: number;
  top: number;
  maxHeight: number;
  origin: string;
  onClose: () => void;
}) {
  const link = node.personId ? `${origin.replace(/\/+$/, "")}/u/${node.personId}` : null;
  return (
    <div
      data-bubble
      role="dialog"
      aria-label={`${node.name} profile`}
      className="absolute z-20 w-[min(17rem,calc(100%-1rem))] overflow-y-auto rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-[0_18px_50px_rgba(90,70,120,0.16)] backdrop-blur-xl"
      style={{ left, top, maxHeight }}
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
      {node.role === "hub" ? null : (
        <dl className="mt-3 flex flex-col gap-2 text-sm">
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="mt-0.5 break-all">
              <a href={`mailto:${node.email}`} className="underline-offset-4 hover:underline">
                {node.email}
              </a>
            </dd>
          </div>
          {link ? (
            <div>
              <dt className="text-muted">LinkUp</dt>
              <dd className="mt-0.5 break-all text-xs">
                <a href={link} className="underline-offset-4 hover:underline">
                  {link}
                </a>
              </dd>
            </div>
          ) : null}
          {node.linkedin_url ? (
            <div>
              <dt className="text-muted">LinkedIn</dt>
              <dd className="mt-0.5">
                <a
                  href={node.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue underline-offset-4 hover:underline"
                >
                  View LinkedIn
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      )}
      <p className="mt-3 text-sm leading-5 text-muted">{node.summary}</p>
      {node.personId && node.degree > 1 && node.linkKind === "potential" && node.awaitingThem ? (
        <p className="mt-4 text-sm text-muted">Waiting for {node.name} to confirm.</p>
      ) : null}
      {node.personId && node.degree > 1 && node.linkKind === "potential" && !node.awaitingThem ? (
        <form action={realizeConnection} className="mt-4">
          <input type="hidden" name="otherUserId" value={node.personId} />
          <input type="hidden" name="returnTo" value="/" />
          <button type="submit" className={primaryButton}>
            Send a connection request
          </button>
          <p className="mt-2 text-xs leading-5 text-muted">
            They have to confirm. Until then they stay on this path.
          </p>
        </form>
      ) : null}
      {node.role === "solid" && node.personId ? (
        <ConnectionVisibility
          otherUserId={node.personId}
          returnTo="/"
          isPublic={!node.private}
          isClose={node.closeFriend}
        />
      ) : null}
      {node.personId && node.role !== "viewer" ? (
        <MiniNetworkMembership personId={node.personId} personName={node.name} networks={networks} />
      ) : null}
      {node.role === "hub" && node.networkId ? <DeleteMiniNetwork networkId={node.networkId} onDone={onClose} /> : null}
      {node.personId ? (
        <Link href={`/u/${node.personId}`} className={`${textButton} mt-4 inline-block`}>
          View profile
        </Link>
      ) : null}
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
  const labelWidth = Math.max(108, node.name.length * 6.4);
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
  const maxY = Math.max(node.y + node.radius, node.labelY + 24) + 4;
  return { x, y, width: maxX - x, height: maxY - y };
}

function personLit(node: LaidOutNode, emphasisIds: Set<string> | null): boolean {
  if (!emphasisIds) return true;
  if (node.role === "viewer") return true;
  return node.personId != null && emphasisIds.has(node.personId);
}

function nodeAria(node: LaidOutNode): string {
  return `${node.name}, ${roleLabel(node).toLowerCase()}`;
}

type HoverTarget = { kind: "node" | "edge"; id: string } | null;

function focusOf(scene: LaidOutGraph, hover: HoverTarget): { nodes: Set<string>; edges: Set<string> } | null {
  if (!hover) return null;
  if (hover.kind === "node") return pathToYou(scene, hover.id);
  const edge = scene.edges.find((item) => edgeKey(item) === hover.id);
  if (!edge) return null;
  return { nodes: new Set([edge.fromId, edge.toId]), edges: new Set([hover.id]) };
}

function pathToYou(scene: LaidOutGraph, id: string): { nodes: Set<string>; edges: Set<string> } | null {
  const node = scene.nodes.find((item) => item.id === id);
  if (!node) return null;
  const nodes = new Set<string>([id]);
  const edges = new Set<string>();
  let current = id;
  for (let step = 0; step < 8; step += 1) {
    const here = scene.nodes.find((item) => item.id === current);
    if (!here || here.role === "viewer") break;
    const edge = scene.edges.find((item) => item.toId === current);
    if (!edge) break;
    edges.add(edgeKey(edge));
    nodes.add(edge.fromId);
    current = edge.fromId;
  }
  return { nodes, edges };
}

function hoverCaption(scene: LaidOutGraph, hover: HoverTarget): string | null {
  if (!hover) return null;
  if (hover.kind === "node") {
    const node = scene.nodes.find((item) => item.id === hover.id);
    if (!node) return null;
    if (node.role === "viewer") return "You";
    if (node.role === "hub") return node.networkName ?? node.name;
    if (node.role === "member" && node.networkName) return `${node.name} · ${node.networkName}`;
    const base = node.eventName ? `${node.name} · ${node.eventName}` : node.name;
    const membership = scene.networks
      .filter((network) => node.personId && network.memberIds.includes(node.personId))
      .map((network) => network.name);
    return membership.length > 0 ? `${base} · ${membership.join(", ")}` : base;
  }
  const edge = scene.edges.find((item) => edgeKey(item) === hover.id);
  if (!edge) return null;
  const from = scene.nodes.find((node) => node.id === edge.fromId);
  const to = scene.nodes.find((node) => node.id === edge.toId);
  if (!from || !to) return null;
  if (edge.kind === "network") return to.networkName ? `${to.name} · ${to.networkName}` : to.name;
  const further = to.degree >= from.degree ? to : from;
  const kind = edge.kind === "pending" ? "Not connected yet" : distancePhrase(further);
  return to.eventName
    ? `${from.name} — ${to.name} · ${kind} · ${to.eventName}`
    : `${from.name} — ${to.name} · ${kind}`;
}

function hollowNode(node: LaidOutNode): boolean {
  if (node.role === "viewer" || node.role === "pending" || node.role === "member") return true;
  return node.linkKind === "potential";
}

function degreeCaption(node: LaidOutNode): string | null {
  if (node.role === "hub" || node.role === "member" || node.role === "viewer") return null;
  if (node.role === "pending" || node.linkKind === "pending") return "(Not connected yet)";
  const steps = Math.max(node.degree, 1);
  return `(${steps} ${steps === 1 ? "degree" : "degrees"} away)`;
}

function distancePhrase(node: LaidOutNode): string {
  return degreeCaption(node)?.replace(/[()]/g, "") ?? roleLabel(node);
}

function roleLabel(node: LaidOutNode): string {
  if (node.role === "hub") return "Mini network";
  if (node.role === "member") return node.networkName ? `In ${node.networkName}` : "Mini network";
  if (node.role === "viewer" || node.linkKind === "you") return "You";
  const away = distancePhrase(node);
  if (node.role === "pending" || node.linkKind === "pending") return away;
  if (node.linkKind === "potential") return away;
  if (node.degree > 1) return `${away} · Real`;
  if (node.private && node.closeFriend) return `${away} · Close friend`;
  if (node.private) return `${away} · Private`;
  if (node.closeFriend) return `${away} · Close friend`;
  return away;
}

function separationPhrase(scene: LaidOutGraph, node: LaidOutNode): string {
  const label = roleLabel(node);
  if (node.degree <= 1) return label;
  const names = scene.edges
    .filter((edge) => edge.toId === node.id)
    .map((edge) => scene.nodes.find((item) => item.id === edge.fromId)?.name)
    .filter((name): name is string => Boolean(name));
  return names.length > 0 ? `${label}, through ${names.join(" and ")}` : label;
}

function edgeWeight(edge: LaidOutEdge, scene: LaidOutGraph): number {
  if (edge.kind === "dotted") return 1.05;
  if (edge.kind === "pending") return 1.25;
  const ends = [edge.fromId, edge.toId].map((id) => scene.nodes.find((node) => node.id === id));
  return ends.some((node) => node?.closeFriend) ? 2.4 : 1.8;
}

function arrowVector(key: string): { x: number; y: number } | null {
  if (key === "ArrowRight") return { x: 1, y: 0 };
  if (key === "ArrowLeft") return { x: -1, y: 0 };
  if (key === "ArrowUp") return { x: 0, y: -1 };
  if (key === "ArrowDown") return { x: 0, y: 1 };
  return null;
}

function nearestInDirection(
  nodes: LaidOutNode[],
  from: LaidOutNode,
  direction: { x: number; y: number },
): LaidOutNode | null {
  let best: { node: LaidOutNode; score: number } | null = null;
  let loose: { node: LaidOutNode; align: number } | null = null;
  for (const node of nodes) {
    if (node.id === from.id) continue;
    const dx = node.x - from.x;
    const dy = node.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 8) continue;
    const align = (dx / distance) * direction.x + (dy / distance) * direction.y;
    if (!loose || align > loose.align) loose = { node, align };
    if (align < 0.4) continue;
    const score = distance * (1.15 - align);
    if (!best || score < best.score) best = { node, score };
  }
  if (best) return best.node;
  return loose && loose.align > 0.05 ? loose.node : null;
}

function edgeKey(edge: LaidOutEdge): string {
  return `${edge.kind}:${edge.fromId}:${edge.toId}`;
}

function floatOffset(id: string, time: number): { x: number; y: number; scale: number } {
  const phase = hashString(id);
  const t = time / 1000;
  return {
    x: Math.sin(t * 0.55 + phase) * 8,
    y: Math.cos(t * 0.47 + phase * 1.3) * 6,
    scale: 1 + Math.sin(t * 0.36 + phase * 0.8) * 0.07,
  };
}

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return (hash % 6283) / 1000;
}

function screenUnits(pixels: number, pixelsPerUnit: number): number {
  return pixels / Math.max(pixelsPerUnit, 0.05);
}

function dotPattern(pixelsPerUnit: number): string {
  return `${screenUnits(1.6, pixelsPerUnit)} ${screenUnits(3.2, pixelsPerUnit)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pointerDistance(pointers: Map<number, { x: number; y: number }>): number {
  const points = [...pointers.values()];
  if (points.length < 2) return 0;
  return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/"/g, "");
}
