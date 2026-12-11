"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import * as THREE from "three";
import type { ForceGraphMethods, LinkObject, NodeObject } from "react-force-graph-3d";
import { realizeConnection } from "@/app/actions/connections";
import { ConnectionVisibility } from "@/components/connection-visibility";
import { DeleteMiniNetwork, MiniNetworkMembership } from "@/components/mini-networks";
import { primaryButton, textButton } from "@/components/ui";
import type { LaidOutEdge, LaidOutGraph, LaidOutNode } from "@/lib/graph-layout";

const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), { ssr: false });

type GraphNode = LaidOutNode & NodeObject & { baseX: number; baseY: number; baseZ: number };
type GraphLink = LaidOutEdge & LinkObject<GraphNode> & { source: string | GraphNode; target: string | GraphNode };
type GraphRef = ForceGraphMethods<any, any>;
type OrbitControls = { autoRotate: boolean; autoRotateSpeed: number; addEventListener: (type: string, cb: () => void) => void; removeEventListener: (type: string, cb: () => void) => void };

export function Graph3D({ scene, emphasis = null, origin }: { scene: LaidOutGraph; emphasis?: string[] | null; origin: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<GraphRef | undefined>(undefined);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [objectTick, setObjectTick] = useState(0);
  const sprites = useRef(new Map<string, THREE.Texture>());
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const data = useMemo(() => toGraphData(scene), [scene]);
  const selected = data.nodes.find((node) => node.id === selectedId) ?? null;
  const focus = useMemo(() => selectedId || hoveredId ? pathToYou(data.nodes, data.links, selectedId ?? hoveredId!) : null, [data, selectedId, hoveredId]);
  const emphasisIds = useMemo(() => emphasis?.length ? new Set(emphasis) : null, [emphasis]);

  useEffect(() => {
    if (selectedId && !data.nodes.some((node) => node.id === selectedId)) setSelectedId(null);
  }, [data, selectedId]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const apply = () => setSize({ width: Math.max(1, frame.clientWidth), height: Math.max(1, frame.clientHeight) });
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReducedMotion(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const controls = graph.controls() as OrbitControls;
    controls.autoRotate = !reducedMotion && !selectedId && !interacting;
    controls.autoRotateSpeed = 0.24;
    graph.refresh();
  }, [reducedMotion, selectedId, interacting, objectTick]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    let timer = 0;
    const controls = graph.controls() as OrbitControls;
    const start = () => { window.clearTimeout(timer); setInteracting(true); };
    const end = () => { timer = window.setTimeout(() => setInteracting(false), 1400); };
    controls.addEventListener("start", start);
    controls.addEventListener("end", end);
    return () => {
      window.clearTimeout(timer);
      controls.removeEventListener("start", start);
      controls.removeEventListener("end", end);
    };
  }, [objectTick]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const viewer = data.nodes.find((node) => node.role === "viewer");
    if (viewer) { viewer.fx = 0; viewer.fy = 0; viewer.fz = 0; }
    const floatForce = makeFloatForce(reducedMotion);
    graph.d3Force("float", floatForce);
    graph.d3Force("charge")?.strength?.(-72);
    graph.d3Force("link")?.distance?.((link: GraphLink) => link.kind === "network" ? 34 : 74 + Math.max(0, targetNode(link).degree - 1) * 22);
    graph.d3ReheatSimulation();
  }, [data, reducedMotion, objectTick]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setSelectedId(null); return; }
      if (!arrowVector(event.key) || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as Element | null)?.closest?.("input, textarea, select, [contenteditable='true'], [aria-modal='true']")) return;
      const graph = graphRef.current;
      const current = data.nodes.find((node) => node.id === selectedId) ?? data.nodes.find((node) => node.role === "viewer");
      if (!graph || !current) return;
      const next = nearestScreenNode(graph, data.nodes, current, arrowVector(event.key)!);
      if (!next) return;
      event.preventDefault();
      selectNode(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const nodeObject = useCallback((nodeLike: object) => {
    const node = nodeLike as unknown as GraphNode;
    const group = new THREE.Group();
    const texture = orbTexture(node.color, sprites.current);
    const size = nodeSize(node);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: nodeOpacity(node), depthWrite: false });
    const orb = new THREE.Sprite(material);
    orb.scale.set(size, size, 1);
    group.add(orb);
    const memberships = scene.networks.filter((network) => node.personId && network.memberIds.includes(node.personId));
    memberships.forEach((_, index) => group.add(ringSprite(size + 5 + index * 4)));
    if (showLabel(node, selectedIdRef.current, hoveredId)) group.add(labelSprite(node));
    return group;
  }, [hoveredId, scene.networks]);

  function selectNode(node: GraphNode | null) {
    if (!node) { setSelectedId(null); return; }
    setSelectedId(node.id);
    const graph = graphRef.current;
    if (!graph) return;
    const x = node.x ?? 0, y = node.y ?? 0, z = node.z ?? 0;
    const distance = node.role === "viewer" ? 260 : 150;
    const length = Math.hypot(x, y, z) || 1;
    graph.cameraPosition({ x: x + x / length * distance, y: y + y / length * distance, z: z + z / length * distance + (node.role === "viewer" ? distance : 50) }, { x, y, z }, reducedMotion ? 0 : 900);
  }

  function resetView() {
    setSelectedId(null);
    setHoveredId(null);
    graphRef.current?.cameraPosition({ x: 0, y: 0, z: 360 }, { x: 0, y: 0, z: 0 }, reducedMotion ? 0 : 700);
  }

  return (
    <div ref={frameRef} className="relative min-h-0 flex-1 overflow-hidden" role="application" aria-label="3D connection graph. Drag to rotate, scroll to zoom, and use arrow keys to move between people.">
      <ForceGraph3D
        ref={graphRef}
        width={size.width}
        height={size.height}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        showNavInfo={false}
        controlType="orbit"
        nodeThreeObject={nodeObject}
        nodeLabel={() => ""}
        nodeVisibility={(node) => nodeVisible(node as unknown as GraphNode, emphasisIds)}
        nodePositionUpdate={(object, coords, nodeLike) => {
          const node = nodeLike as unknown as GraphNode;
          const quiet = focus ? !focus.nodes.has(node.id) : !nodeVisible(node, emphasisIds);
          object.visible = !quiet || Boolean(focus);
          object.traverse((child) => { if (child instanceof THREE.Sprite && child.material) child.material.opacity = quiet ? 0.1 : nodeOpacity(node); });
          object.position.set(coords.x, coords.y, coords.z);
          return true;
        }}
        linkColor={(linkLike) => {
          const link = linkLike as unknown as GraphLink;
          return focus && !focus.links.has(edgeKey(link)) ? "rgba(107,107,115,0.08)" : link.kind === "pending" ? "rgba(107,107,115,0.35)" : link.color;
        }}
        linkWidth={(linkLike) => focus?.links.has(edgeKey(linkLike as unknown as GraphLink)) ? 1.6 : (linkLike as unknown as GraphLink).kind === "solid" ? 0.72 : 0.38}
        linkMaterial={(linkLike) => {
          const link = linkLike as unknown as GraphLink;
          const active = focus?.links.has(edgeKey(link));
          const quiet = Boolean(focus && !active);
          const options = { color: quiet ? "#AFAFB4" : link.kind === "pending" ? "#6B6B73" : link.color, transparent: true, opacity: quiet ? 0.07 : active ? 0.82 : link.kind === "solid" ? 0.38 : 0.2 };
          return link.kind === "pending" ? new THREE.LineDashedMaterial({ ...options, dashSize: 3, gapSize: 2 }) : new THREE.LineBasicMaterial(options);
        }}
        linkOpacity={0.34}
        linkCurvature={(linkLike) => (linkLike as unknown as GraphLink).kind === "network" ? 0.08 : 0.14}
        linkCurveRotation={(linkLike) => hashString(edgeKey(linkLike as unknown as GraphLink))}
        linkVisibility={(linkLike) => {
          const link = linkLike as unknown as GraphLink;
          return nodeVisible(sourceNode(link), emphasisIds) && nodeVisible(targetNode(link), emphasisIds);
        }}
        forceEngine="d3"
        cooldownTime={Infinity}
        d3AlphaDecay={0}
        d3VelocityDecay={0.36}
        enableNodeDrag={false}
        onNodeClick={(node) => selectNode(node as unknown as GraphNode)}
        onNodeHover={(node) => setHoveredId((node as unknown as GraphNode | null)?.id ?? null)}
        onBackgroundClick={() => setSelectedId(null)}
        onEngineTick={() => { if (objectTick === 0) setObjectTick(1); }}
      />
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button type="button" onClick={resetView} className="h-10 rounded-full border border-white/90 bg-white/60 px-4 text-sm text-ink shadow-[0_8px_24px_rgba(17,17,20,0.08)] backdrop-blur-xl hover:bg-white/80">Reset view</button>
      </div>
      {selected ? <ProfileCard node={selected} networks={scene.networks} origin={origin} onClose={() => setSelectedId(null)} /> : null}
      <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full border border-white/90 bg-white/60 px-3 py-2 text-xs text-muted shadow-[0_8px_24px_rgba(17,17,20,0.06)] backdrop-blur-xl">Drag to spin · Scroll to zoom · Arrow keys to explore</p>
    </div>
  );
}

function toGraphData(scene: LaidOutGraph): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes = scene.nodes.map((node) => {
    const depth = node.role === "viewer" ? 0 : Math.max(1, node.degree);
    const radius = node.role === "viewer" ? 0 : 72 + (depth - 1) * 54;
    const angle = hashString(node.id) * Math.PI * 2;
    const elevation = (hashString(`${node.id}:z`) - 0.5) * radius * 0.9;
    const x = node.role === "viewer" ? 0 : Math.cos(angle) * radius;
    const y = node.role === "viewer" ? 0 : Math.sin(angle) * radius * 0.72;
    const z = node.role === "viewer" ? 0 : elevation;
    return { ...node, x, y, z, baseX: x, baseY: y, baseZ: z, ...(node.role === "viewer" ? { fx: 0, fy: 0, fz: 0 } : {}) } as GraphNode;
  });
  const links = scene.edges.map((edge) => ({ ...edge, source: edge.fromId, target: edge.toId })) as GraphLink[];
  return { nodes, links };
}

function makeFloatForce(reduced: boolean) {
  let nodes: GraphNode[] = [];
  const force = () => {
    if (reduced) return;
    const time = performance.now() / 1000;
    for (const node of nodes) {
      if (node.role === "viewer") continue;
      const phase = hashString(node.id) * Math.PI * 2;
      node.vx = (node.vx ?? 0) + Math.sin(time * 0.48 + phase) * 0.005;
      node.vy = (node.vy ?? 0) + Math.cos(time * 0.41 + phase * 1.3) * 0.004;
      node.vz = (node.vz ?? 0) + Math.sin(time * 0.37 + phase * 0.7) * 0.003;
    }
  };
  force.initialize = (next: GraphNode[]) => { nodes = next; };
  return force;
}

function orbTexture(color: string, cache: Map<string, THREE.Texture>): THREE.Texture {
  const key = color.toUpperCase();
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  glow.addColorStop(0, "rgba(255,255,255,0.98)");
  glow.addColorStop(0.14, color);
  glow.addColorStop(0.52, `${color}C8`);
  glow.addColorStop(0.76, `${color}55`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}

function ringSprite(size: number): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(64, 64, 49, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(107,107,115,.72)";
  ctx.lineWidth = 3;
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(size * 2, size * 2, 1);
  return sprite;
}

function labelSprite(node: GraphNode): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const scale = 2;
  canvas.width = Math.max(160, (node.name.length * 9 + 32) * scale);
  canvas.height = 44 * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.font = `${node.role === "viewer" ? 600 : 500} 13px Inter, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,.82)";
  roundRect(ctx, 1, 2, canvas.width / scale - 2, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#111114";
  ctx.fillText(node.role === "viewer" ? `${node.name} · You` : node.name, canvas.width / scale / 2, 22);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  const width = Math.min(86, Math.max(45, node.name.length * 5.4 + 20));
  sprite.scale.set(width, 24, 1);
  sprite.position.set(0, nodeSize(node) * 0.62 + 12, 0);
  return sprite;
}

function ProfileCard({ node, networks, origin, onClose }: { node: GraphNode; networks: LaidOutGraph["networks"]; origin: string; onClose: () => void }) {
  const link = node.personId ? `${origin.replace(/\/+$/, "")}/u/${node.personId}` : null;
  return <div role="dialog" aria-label={`${node.name} profile`} className="absolute bottom-14 right-3 z-20 max-h-[min(34rem,calc(100%-5rem))] w-[min(19rem,calc(100%-1.5rem))] overflow-y-auto rounded-[24px] border border-white/90 bg-white/80 p-4 shadow-[0_18px_50px_rgba(17,17,20,0.12)] backdrop-blur-2xl">
    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted">{roleLabel(node)}</p><h3 className="mt-1 text-lg font-semibold tracking-tight">{node.name}</h3></div><button type="button" aria-label="Close" onClick={onClose} className="px-2 text-muted hover:text-ink">×</button></div>
    {node.role !== "hub" ? <dl className="mt-3 flex flex-col gap-2 text-sm"><div><dt className="text-muted">Email</dt><dd className="break-all"><a href={`mailto:${node.email}`} className="hover:underline">{node.email}</a></dd></div>{node.industry ? <div><dt className="text-muted">Industry</dt><dd>{node.industry}</dd></div> : null}{node.title ? <div><dt className="text-muted">Title</dt><dd>{node.title}</dd></div> : null}</dl> : null}
    <p className="mt-3 text-sm leading-5 text-muted">{node.summary}</p>
    {node.personId && node.degree > 1 && node.linkKind === "potential" && node.awaitingThem ? <p className="mt-4 text-sm text-muted">Waiting for {node.name} to confirm.</p> : null}
    {node.personId && node.degree > 1 && node.linkKind === "potential" && !node.awaitingThem ? <form action={realizeConnection} className="mt-4"><input type="hidden" name="otherUserId" value={node.personId}/><input type="hidden" name="returnTo" value="/"/><button type="submit" className={primaryButton}>Send a connection request</button></form> : null}
    {node.role === "solid" && node.personId ? <ConnectionVisibility otherUserId={node.personId} returnTo="/" isPublic={!node.private} isClose={node.closeFriend}/> : null}
    {node.personId && node.role !== "viewer" ? <MiniNetworkMembership personId={node.personId} personName={node.name} networks={networks}/> : null}
    {node.role === "hub" && node.networkId ? <DeleteMiniNetwork networkId={node.networkId} onDone={onClose}/> : null}
    {node.personId && link ? <Link href={`/u/${node.personId}`} className={`${textButton} mt-4 inline-block`}>View profile</Link> : null}
  </div>;
}

function nodeSize(node: GraphNode) { return node.role === "viewer" ? 42 : Math.max(17, 31 - Math.max(0, node.degree - 1) * 5); }
function nodeOpacity(node: GraphNode) { return node.role === "viewer" ? 1 : Math.max(0.42, 0.88 - Math.max(0, node.degree - 1) * 0.16); }
function showLabel(node: GraphNode, selected: string | null, hovered: string | null) { return node.role === "viewer" || node.degree <= 1 || node.id === selected || node.id === hovered; }
function nodeVisible(node: GraphNode, emphasis: Set<string> | null) { return !emphasis || node.role === "viewer" || Boolean(node.personId && emphasis.has(node.personId)); }
function sourceNode(link: GraphLink) { return typeof link.source === "object" ? link.source : ({ id: link.source } as GraphNode); }
function targetNode(link: GraphLink) { return typeof link.target === "object" ? link.target : ({ id: link.target, degree: 1 } as GraphNode); }
function edgeKey(link: GraphLink) { return `${link.kind}:${sourceNode(link).id}:${targetNode(link).id}`; }
function roleLabel(node: GraphNode) { if (node.role === "viewer") return "You"; if (node.role === "hub") return "Mini network"; if (node.linkKind === "pending") return "Pending"; return `${Math.max(1,node.degree)} ${node.degree === 1 ? "degree" : "degrees"} away`; }
function hashString(value: string) { let hash = 0; for (let i=0;i<value.length;i++) hash=(hash*31+value.charCodeAt(i))>>>0; return (hash%10000)/10000; }
function roundRect(ctx: CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function arrowVector(key:string){if(key==="ArrowRight")return{x:1,y:0};if(key==="ArrowLeft")return{x:-1,y:0};if(key==="ArrowUp")return{x:0,y:-1};if(key==="ArrowDown")return{x:0,y:1};return null;}
function nearestScreenNode(graph: GraphRef,nodes:GraphNode[],from:GraphNode,dir:{x:number;y:number}){const a=graph.graph2ScreenCoords(from.x??0,from.y??0,from.z??0);let best:{node:GraphNode;score:number}|null=null;for(const node of nodes){if(node.id===from.id)continue;const b=graph.graph2ScreenCoords(node.x??0,node.y??0,node.z??0);const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,align=dx/d*dir.x+dy/d*dir.y;if(align<.35)continue;const score=d*(1.2-align);if(!best||score<best.score)best={node,score};}return best?.node??null;}
function pathToYou(nodes:GraphNode[],links:GraphLink[],id:string){const nodeSet=new Set<string>([id]);const linkSet=new Set<string>();let current=id;for(let i=0;i<10;i++){const node=nodes.find(n=>n.id===current);if(!node||node.role==="viewer")break;const link=links.find(l=>targetNode(l).id===current);if(!link)break;linkSet.add(edgeKey(link));current=String(sourceNode(link).id);nodeSet.add(current);}return{nodes:nodeSet,links:linkSet};}
