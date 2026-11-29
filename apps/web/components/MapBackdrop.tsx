"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Cartographic section backgrounds (WP-0053): contour lines, a survey grid, location pins with
 * distances, a dotted map field, a north arrow and scale bar. Decorative only: aria-hidden, no pointer
 * events, faint strokes in brand tokens, faded away from text with a mask. Shapes come from fixed maths
 * (no randomness), so server and browser render the same SVG.
 *
 * Motion, layered so each part does one job:
 * - pointer drift (WP-0055): the layer eases a few pixels against a fine pointer, lerp per frame;
 * - draw-in (WP-0056): when the section first scrolls into view, contour rings draw line by line from the
 *   summit out, the route draws point to point with each pin and distance arriving as the line reaches it,
 *   then a marker travels the route;
 * - zoom and pan (WP-0056): the drawing breathes slowly in scale and position.
 * All of it is transform, opacity or stroke offset, and none of it runs under reduced motion: the drawing
 * is then shown complete and still. Without JavaScript nothing is hidden.
 */

type Variant = "contours" | "contours-light" | "grid" | "pins" | "dots" | "scale";

const d = (ms: number) => ({ "--mb-d": `${ms}ms` }) as CSSProperties;

/** One closed contour ring: an ellipse bent by two slow sine waves, as terrain rings are. */
function ring(cx: number, cy: number, r: number, i: number, squash = 0.72): string {
  const pts: string[] = [];
  for (let k = 0; k <= 96; k++) {
    const t = (k / 96) * Math.PI * 2;
    const rr = r + 9 * Math.sin(3 * t + i * 0.7) + 5 * Math.sin(5 * t + 1.3 + i * 0.4);
    pts.push(`${(cx + rr * Math.cos(t)).toFixed(1)},${(cy + rr * squash * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

function Contours({ light = false }: { light?: boolean }) {
  const hills = [
    { cx: 980, cy: 260, rings: 11, r0: 30, dr: 26 },
    { cx: 260, cy: 520, rings: 7, r0: 24, dr: 30 },
  ];
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 720" preserveAspectRatio="xMidYMid slice">
      <g fill="none" stroke={light ? "#ffffff" : "var(--pt-brand)"} strokeWidth="1" opacity={light ? 0.1 : 0.14}>
        {hills.flatMap((h, hi) => Array.from({ length: h.rings }, (_, i) => (
          // Summit first, then outward: each ring starts a beat after the one inside it.
          <path key={`${hi}-${i}`} className="mb-line" pathLength={1} style={d(hi * 260 + i * 110)}
            d={ring(h.cx, h.cy, h.r0 + i * h.dr, i + hi * 3)} strokeWidth={i % 4 === 3 ? 1.6 : 1} />
        )))}
      </g>
    </svg>
  );
}

function Grid() {
  const labelsX = ["102°36′E", "102°37′E", "102°38′E", "102°39′E", "102°40′E"];
  const labelsY = ["17°59′N", "17°58′N", "17°57′N"];
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="mb-grid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M48 0H0V48" fill="none" stroke="var(--pt-brand)" strokeWidth="0.6" opacity="0.08" />
        </pattern>
      </defs>
      <rect width="1440" height="900" fill="url(#mb-grid)" />
      {/* Major survey lines draw across the sheet one after another, as a plotter would. */}
      <g fill="none" stroke="var(--pt-brand)" strokeWidth="1" opacity="0.12">
        {[1, 2, 3, 4, 5].map((i) => <path key={`v${i}`} className="mb-line" pathLength={1} style={d(i * 120)} d={`M${288 * i} 0V900`} />)}
        {[1, 2, 3].map((i) => <path key={`h${i}`} className="mb-line" pathLength={1} style={d(500 + i * 140)} d={`M0 ${288 * i}H1440`} />)}
      </g>
      <g fill="var(--pt-brand)" opacity="0.28" fontSize="11" letterSpacing="0.04em">
        {labelsX.map((l, i) => <text key={l} className="mb-pop" style={d(300 + i * 120)} x={288 * (i + 1) - 34} y={18}>{l}</text>)}
        {labelsY.map((l, i) => <text key={l} className="mb-pop" style={d(800 + i * 140)} x={8} y={288 * (i + 1) - 6}>{l}</text>)}
      </g>
    </svg>
  );
}

function Pin({ x, y, ms }: { x: number; y: number; ms: number }) {
  return (
    <g className="mb-pop mb-pin" style={d(ms)}>
      <g transform={`translate(${x} ${y})`}>
        <path d="M0 0c-9-12-14-19-14-26a14 14 0 1 1 28 0c0 7-5 14-14 26z" fill="var(--pt-brand)" opacity="0.16" />
        <circle cx="0" cy="-26" r="5" fill="var(--pt-surface)" opacity="0.9" />
      </g>
    </g>
  );
}

const ROUTE_MS = 2400;

function Pins({ moving }: { moving: boolean }) {
  const pts = [{ x: 120, y: 84 }, { x: 430, y: 66 }, { x: 760, y: 92 }, { x: 1120, y: 70 }, { x: 1330, y: 96 }];
  const legs = ["850 m", "1.2 km", "2.4 km", "640 m"];
  const route = `M${pts.map((p) => `${p.x},${p.y - 26}`).join("L")}`;
  // When the line reaches each pin: its share of the route's length, so pins arrive with the line.
  const len = pts.slice(1).reduce((acc, p, i) => [...acc, acc[i]! + Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y)], [0]);
  const at = (i: number) => Math.round((len[i]! / len[len.length - 1]!) * ROUTE_MS);
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 104" preserveAspectRatio="xMidYMin slice">
      <path className="mb-line mb-route" pathLength={1} style={{ ...d(0), "--mb-dur": `${ROUTE_MS}ms` } as CSSProperties}
        d={route} fill="none" stroke="var(--pt-brand)" strokeWidth="1.2" opacity="0.18" />
      <g fill="var(--pt-brand)" opacity="0.32" fontSize="12" textAnchor="middle">
        {legs.map((l, i) => {
          const a = pts[i]!, b = pts[i + 1]!;
          return <text key={l} className="mb-pop" style={d((at(i) + at(i + 1)) / 2)} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 34}>{l}</text>;
        })}
      </g>
      {pts.map((p, i) => <Pin key={`${p.x}`} x={p.x} y={p.y} ms={at(i)} />)}
      {moving && (
        <circle r="3.5" fill="var(--pt-green)" opacity="0.55">
          <animateMotion dur="9s" repeatCount="indefinite" path={route} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
        </circle>
      )}
    </svg>
  );
}

function Dots() {
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 600" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="mb-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="1.4" fill="var(--pt-brand)" opacity="0.14" />
        </pattern>
      </defs>
      <rect width="1440" height="600" fill="url(#mb-dots)" />
    </svg>
  );
}

function Scale() {
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 600" preserveAspectRatio="xMaxYMin slice">
      <g transform="translate(1330 120)" fill="none" stroke="var(--pt-brand)" opacity="0.3">
        <circle cx="0" cy="-36" r="30" strokeWidth="1" className="mb-line" pathLength={1} style={d(0)} />
        <g className="mb-needle"><path d="M0 -60L12 -24L0 -32L-12 -24Z" fill="var(--pt-brand)" fillOpacity="0.5" /></g>
        <text x="-4" y="-72" fill="var(--pt-brand)" stroke="none" fontSize="12" className="mb-pop" style={d(500)}>N</text>
      </g>
      <g transform="translate(1080 86)" opacity="0.32">
        <g className="mb-pop" style={d(200)}><rect width="60" height="6" fill="var(--pt-brand)" /></g>
        <g className="mb-pop" style={d(320)}><rect x="60" width="60" height="6" fill="none" stroke="var(--pt-brand)" /></g>
        <g className="mb-pop" style={d(440)}><rect x="120" width="60" height="6" fill="var(--pt-brand)" /></g>
        <g fill="var(--pt-brand)" fontSize="11" className="mb-pop" style={d(600)}>
          <text x="-3" y="22">0</text><text x="112" y="22">100</text><text x="168" y="22">150 m</text>
        </g>
      </g>
    </svg>
  );
}

const MASK: Record<Variant, string> = {
  contours: "radial-gradient(ellipse 70% 80% at 70% 40%, #000 30%, transparent 75%)",
  "contours-light": "linear-gradient(90deg, transparent 0%, #000 45%, #000 100%)",
  grid: "linear-gradient(180deg, #000 0%, rgba(0,0,0,.55) 60%, transparent 100%)",
  pins: "none",
  dots: "radial-gradient(ellipse 60% 90% at 85% 50%, #000 20%, transparent 70%)",
  scale: "none",
};

/** How far each drawing drifts at the section's edge, in px: big shapes move more, fine ones less. */
const DEPTH: Record<Variant, number> = { contours: 28, "contours-light": 22, grid: 12, pins: 18, dots: 16, scale: 10 };

export function MapBackdrop({ variant, className = "" }: { variant: Variant; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);

  // Draw-in, zoom and pan: armed (lines hidden) only once JavaScript knows motion is welcome, and run
  // when the section first enters the viewport. On screen at load, it runs at once.
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.dataset.anim = "armed";
    let timer = 0;
    const io = new IntersectionObserver(([en]) => {
      if (!en?.isIntersecting) return;
      el.dataset.anim = "run";
      timer = window.setTimeout(() => setMoving(true), ROUTE_MS + 300);   // the marker sets off once the route is drawn
      io.disconnect();
    }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el.parentElement ?? el);
    return () => { io.disconnect(); clearTimeout(timer); };
  }, []);

  // Pointer drift on the layer; the zoom-and-pan lives on the element inside it, so the two never fight.
  useEffect(() => {
    const el = layer.current, host = root.current?.parentElement;
    if (!el || !host || !matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const depth = DEPTH[variant];
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const tick = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;      // ease toward the pointer: momentum without a library
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      tx = -((e.clientX - r.left) / r.width - 0.5) * depth;
      ty = variant === "pins" ? 0 : -((e.clientY - r.top) / r.height - 0.5) * depth;
      kick();
    };
    const leave = () => { tx = 0; ty = 0; kick(); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf); };
  }, [variant]);

  const art = { contours: <Contours />, "contours-light": <Contours light />, grid: <Grid />, pins: <Pins moving={moving} />, dots: <Dots />, scale: <Scale /> }[variant];
  return (
    <div ref={root} aria-hidden="true" className={`mb pointer-events-none absolute inset-0 -z-10 ${variant === "pins" ? "bottom-auto h-16 md:h-[104px]" : ""} select-none overflow-hidden ${className}`}
      style={MASK[variant] === "none" ? undefined : { maskImage: MASK[variant], WebkitMaskImage: MASK[variant] }}>
      {/* Oversized by the drift so moving never shows an edge. */}
      <div ref={layer} className={`absolute will-change-transform ${variant === "pins" ? "inset-y-0 -inset-x-6" : "-inset-8"}`}>
        <div className={`h-full w-full ${variant === "pins" ? "" : "mb-drift"}`}>{art}</div>
      </div>
    </div>
  );
}
