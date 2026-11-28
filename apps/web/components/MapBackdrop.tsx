"use client";

import { useEffect, useRef } from "react";

/**
 * Cartographic section backgrounds for the landing page (WP-0053): contour lines, a survey grid,
 * location pins with distances, a dotted map field, a north arrow and scale bar. Decorative only:
 * aria-hidden, no pointer events, faint strokes in brand tokens, faded away from text with a mask.
 * Shapes come from fixed maths (no randomness), so server and browser render the same SVG.
 * Under a fine pointer the drawing drifts a few pixels against the pointer and eases back when it
 * leaves (WP-0055): a lerp toward the target each frame, transform only, off under reduced motion.
 */

type Variant = "contours" | "contours-light" | "grid" | "pins" | "dots" | "scale";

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
          <path key={`${hi}-${i}`} d={ring(h.cx, h.cy, h.r0 + i * h.dr, i + hi * 3)}
            strokeWidth={i % 4 === 3 ? 1.6 : 1} />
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
        <pattern id="mb-grid-major" width="288" height="288" patternUnits="userSpaceOnUse">
          <path d="M288 0H0V288" fill="none" stroke="var(--pt-brand)" strokeWidth="1" opacity="0.12" />
        </pattern>
      </defs>
      <rect width="1440" height="900" fill="url(#mb-grid)" />
      <rect width="1440" height="900" fill="url(#mb-grid-major)" />
      <g fill="var(--pt-brand)" opacity="0.28" fontSize="11" letterSpacing="0.04em">
        {labelsX.map((l, i) => <text key={l} x={288 * (i + 1) - 34} y={18}>{l}</text>)}
        {labelsY.map((l, i) => <text key={l} x={8} y={288 * (i + 1) - 6}>{l}</text>)}
      </g>
    </svg>
  );
}

function Pin({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0c-9-12-14-19-14-26a14 14 0 1 1 28 0c0 7-5 14-14 26z" fill="var(--pt-brand)" opacity="0.16" />
      <circle cx="0" cy="-26" r="5" fill="var(--pt-surface)" opacity="0.9" />
    </g>
  );
}

function Pins() {
  const pts = [{ x: 120, y: 84 }, { x: 430, y: 66 }, { x: 760, y: 92 }, { x: 1120, y: 70 }, { x: 1330, y: 96 }];
  const legs = ["850 m", "1.2 km", "2.4 km", "640 m"];
  return (
    <svg className="h-full w-full" viewBox="0 0 1440 104" preserveAspectRatio="xMidYMin slice">
      <g fill="none" stroke="var(--pt-brand)" strokeWidth="1.2" strokeDasharray="4 7" opacity="0.18">
        <path d={`M${pts.map((p) => `${p.x},${p.y - 26}`).join("L")}`} />
      </g>
      <g fill="var(--pt-brand)" opacity="0.32" fontSize="12" textAnchor="middle">
        {legs.map((l, i) => {
          const a = pts[i]!, b = pts[i + 1]!;
          return <text key={l} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 34}>{l}</text>;
        })}
      </g>
      {pts.map((p) => <Pin key={`${p.x}`} x={p.x} y={p.y} />)}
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
        <path d="M0 -60L12 -24L0 -32L-12 -24Z" fill="var(--pt-brand)" fillOpacity="0.5" />
        <circle cx="0" cy="-36" r="30" strokeWidth="1" />
        <text x="-4" y="-72" fill="var(--pt-brand)" stroke="none" fontSize="12">N</text>
      </g>
      <g transform="translate(1080 86)" opacity="0.32">
        <rect width="60" height="6" fill="var(--pt-brand)" />
        <rect x="60" width="60" height="6" fill="none" stroke="var(--pt-brand)" />
        <rect x="120" width="60" height="6" fill="var(--pt-brand)" />
        <g fill="var(--pt-brand)" fontSize="11">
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
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current, host = el?.parentElement?.parentElement;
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

  const art = { contours: <Contours />, "contours-light": <Contours light />, grid: <Grid />, pins: <Pins />, dots: <Dots />, scale: <Scale /> }[variant];
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${variant === "pins" ? "bottom-auto h-16 md:h-[104px]" : ""} select-none overflow-hidden ${className}`}
      style={MASK[variant] === "none" ? undefined : { maskImage: MASK[variant], WebkitMaskImage: MASK[variant] }}>
      {/* Oversized by the drift so moving never shows an edge. */}
      <div ref={layer} className={`absolute will-change-transform ${variant === "pins" ? "inset-y-0 -inset-x-6" : "-inset-8"}`}>{art}</div>
    </div>
  );
}
