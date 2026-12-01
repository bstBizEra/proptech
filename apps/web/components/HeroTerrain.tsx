"use client";

import { Source_Sans_3 } from "next/font/google";
import { useEffect, useRef } from "react";

/**
 * Hero background (WP-0060): a topographic contour animation that plays once on load and holds.
 *
 * Terrain: a heightfield of gaussian peaks and ridges plus seeded value noise, sampled on a 240-wide grid;
 * contours traced with marching squares and linear interpolation, chained into polylines and smoothed with
 * two Chaikin passes. Every terrain change comes from blending heightfield parameters by time; the noise
 * is seeded once and never reseeded, so nothing flickers. draw(t) sets every visual from t alone.
 *
 * Timeline (10 s): tints fade up; contours draw on lowest to highest; a second peak rises, the valley
 * deepens and a tarn fills; index labels (tops uphill, knocked out of their lines) and spot heights fade
 * in; a dashed trail draws from the tarn to the summit; the camera drift eases to stillness and holds.
 * Map furniture and place names are left out: the hero's own text is the title, and invented names would
 * mislead on a property site. Reduced motion shows the final frame.
 */

const sans = Source_Sans_3({ subsets: ["latin"], weight: "600", display: "swap" });

const DUR = 10;
const ELO = 1200, EHI = 3140, CI = 40;
const LEVELS: number[] = []; for (let e = ELO + CI; e < EHI; e += CI) LEVELS.push(e);
const LIGHT = { tints: ["#DCE4CF", "#E8E6D2", "#EFE4CF", "#ECDCC6", "#F7F4EE"], contour: "#B07A4F", index: "#87573A",
  water: "#A8C7D4", shore: "#6F9BB0", label: "#3D3A35", accent: "#C2452D", tintMax: 0.62 };
const DARK = { tints: [] as string[], contour: "rgba(176,196,222,0.20)", index: "rgba(190,206,228,0.38)",
  water: "rgba(111,155,176,0.30)", shore: "rgba(150,190,210,0.55)", label: "rgba(220,228,238,0.70)", accent: "#E0785F", tintMax: 0 };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x: number) => -(Math.cos(Math.PI * clamp(x)) - 1) / 2;
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function mulberry32(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const LN = 64;
const LATTICE = (() => { const r = mulberry32(20261129); const l = new Float32Array(LN * LN); for (let i = 0; i < l.length; i++) l[i] = r() * 2 - 1; return l; })();
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const L = (a: number, b: number) => LATTICE[(((b % LN) + LN) % LN) * LN + (((a % LN) + LN) % LN)];
  return lerp(lerp(L(xi, yi), L(xi + 1, yi), u), lerp(L(xi, yi + 1), L(xi + 1, yi + 1), u), v);
}
function fbm(x: number, y: number) {
  let s = 0, amp = 1, f = 1, n = 0;
  for (let o = 0; o < 4; o++) { s += amp * vnoise(x * f + o * 17.3, y * f - o * 9.1); n += amp; amp *= 0.5; f *= 2.03; }
  return s / n;
}

type Pt = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
type Line = { p: number[]; closed: boolean; cum?: number[] };
type Layout = { W: number; H: number; text: Rect | null; card: Rect | null };
type Label = { text: string; x: number; y: number; a: number; w: number; order: number };

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const vx = bx - ax, vy = by - ay; const u = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy));
  return [Math.hypot(ax + u * vx - px, ay + u * vy - py), u];
}
const g2 = (x: number, y: number, c: Pt, sx: number, sy: number) => Math.exp(-0.5 * (((x - c.x) / sx) ** 2 + ((y - c.y) / sy) ** 2));
function ridge(x: number, y: number, a: Pt, b: Pt, amp: number, sig: number, taper: number) {
  const [d, u] = segDist(x, y, a.x, a.y, b.x, b.y); return amp * (1 - taper * u) * Math.exp(-0.5 * (d / sig) ** 2);
}
function chaikin(p: number[], closed: boolean): number[] {
  const n = p.length / 2; if (n < 3) return p;
  const out: number[] = []; if (!closed) out.push(p[0], p[1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1];
    out.push(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by, 0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by);
  }
  if (!closed) out.push(p[2 * (n - 1)], p[2 * (n - 1) + 1]);
  return out;
}
function inPoly(p: number[], x: number, y: number) {
  let inside = false; const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function cumOf(l: Line) {
  if (l.cum) return l.cum; const c = [0]; const p = l.p; const n = p.length / 2;
  for (let i = 1; i < n; i++) c.push(c[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]));
  if (l.closed && n > 1) c.push(c[n - 1] + Math.hypot(p[0] - p[2 * n - 2], p[1] - p[2 * n - 1]));
  l.cum = c; return c;
}
function pointAt(l: Line, s: number): Pt {
  const c = cumOf(l), p = l.p, n = p.length / 2; let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] < s) lo = mid; else hi = mid; }
  const i = lo, j = (lo + 1) % n, u = c[hi] > c[lo] ? (s - c[lo]) / (c[hi] - c[lo]) : 0;
  return { x: lerp(p[2 * i], p[2 * j], u), y: lerp(p[2 * i + 1], p[2 * j + 1], u) };
}
function strokePartial(ctx: CanvasRenderingContext2D, l: Line, frac: number) {
  const p = l.p, n = p.length / 2; if (n < 2 || frac <= 0) return;
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (frac >= 1) { for (let i = 1; i < n; i++) ctx.lineTo(p[2 * i], p[2 * i + 1]); if (l.closed) ctx.closePath(); ctx.stroke(); return; }
  const c = cumOf(l), target = frac * c[c.length - 1];
  for (let i = 1; i < c.length; i++) {
    const j = i % n;
    if (c[i] >= target) { const u = (target - c[i - 1]) / (c[i] - c[i - 1] || 1); ctx.lineTo(lerp(p[2 * (i - 1)], p[2 * j], u), lerp(p[2 * (i - 1) + 1], p[2 * j + 1], u)); break; }
    ctx.lineTo(p[2 * j], p[2 * j + 1]);
  }
  ctx.stroke();
}

/** A terrain sized to the hero: the grid, feature positions and caches all derive from the layout. */
function makeWorld(layout: Layout) {
  const { W, H } = layout;
  const GX = 240, GY = clamp(Math.round((240 * H) / W), 60, 200);
  const M = 90; const WR = { x: -M, y: -M, w: W + 2 * M, h: H + 2 * M };
  const DX = WR.w / (GX - 1), DY = WR.h / (GY - 1);
  const cardR = layout.card ? layout.card.x + layout.card.w : W * 0.8;
  // Rich mode (summit, tarn, trail, labels) needs the free strip right of the card; phones and narrow
  // windows have no free space, so they get the contours and tints only.
  const rich = W >= 900 && !!layout.card && W - cardR >= 130;
  // Features sit where the hero shows them: the summit and, below it, the tarn in the strip right of the
  // card, so the trail between them is never hidden; the second peak top-left, above the headline.
  const P1: Pt = rich ? { x: lerp(cardR, W, 0.52), y: H * 0.3 } : { x: W * 0.8, y: H * 0.16 };
  const P2: Pt = rich ? { x: W * 0.27, y: H * 0.17 } : { x: W * 0.18, y: H * 0.62 };
  const T: Pt = rich ? { x: lerp(cardR, W, 0.5), y: H * 0.8 } : { x: W * 0.5, y: H * 0.95 };
  const scale = Math.min(W / 1440, 1.25) * (rich ? 1 : 0.85);   // peak widths follow the hero's size
  const bs = rich ? 0.6 * scale : scale;                          // the tarn's basin fits the strip
  const NOISE = new Float32Array(GX * GY);
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) NOISE[j * GX + i] = fbm((WR.x + i * DX) / 260, (WR.y + j * DY) / 260);

  function raw(x: number, y: number, m: number) {
    let e = 1300 + 110 * (x / W) - 90 * (y / H);
    e += 1650 * g2(x, y, P1, 250 * scale, 215 * scale);
    e += lerp(380, 1150, m) * g2(x, y, P2, 190 * scale, 170 * scale);
    e += ridge(x, y, P1, T, 560, 110 * scale, 0.75);
    e += ridge(x, y, P2, T, 380, 100 * scale, 0.75);
    e += ridge(x, y, P1, { x: W + 120, y: H * 0.05 }, 360, 90 * scale, 0.9);
    const r = Math.hypot(x - T.x, (y - T.y) * 1.25);
    e += lerp(40, 260, m) * Math.exp(-(((r - 150 * bs) / (55 * bs)) ** 2));
    e -= lerp(30, 440, m) * Math.exp(-0.5 * (r / (95 * bs)) ** 2);
    return e;
  }

  const cache = new Map<number, ReturnType<typeof build>>();
  function build(m: number) {
    const E = new Float32Array(GX * GY); let mx = -1e9, mi = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const k = j * GX + i; const e = raw(WR.x + i * DX, WR.y + j * DY, m) + 80 * NOISE[k]; E[k] = e; if (e > mx) { mx = e; mi = k; }
    }
    const s = (EHI - ELO) / (mx - ELO); for (let k = 0; k < E.length; k++) E[k] = ELO + (E[k] - ELO) * s;   // the summit is exactly 3 140 m
    const toW = (k: number): Pt => ({ x: WR.x + (k % GX) * DX, y: WR.y + Math.floor(k / GX) * DY });
    const summit = toW(mi);
    let p2k = -1, p2v = -1e9; const r2 = 150 * scale;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = WR.x + i * DX, y = WR.y + j * DY; if (Math.hypot(x - P2.x, y - P2.y) > r2) continue;
      const k = j * GX + i; if (E[k] > p2v) { p2v = E[k]; p2k = k; }
    }
    const contours = traceLevels(E, LEVELS).map((lines, li) => ({ level: LEVELS[li], lines }));
    // The tarn: water rises in the closed basin, to 60% of its spill height, in the second half of the morph.
    let lake: number[] | null = null, waterLevel = 0;
    const wE = rich ? ease((m - 0.35) / 0.65) : 0;
    if (wE > 0) {
      let s0 = -1, m0 = 1e9; const rb = 130 * bs;
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
        const x = WR.x + i * DX, y = WR.y + j * DY; if (Math.hypot(x - T.x, y - T.y) > rb) continue;
        const k = j * GX + i; if (E[k] < m0) { m0 = E[k]; s0 = k; }
      }
      const spills = (L: number) => {
        const seen = new Uint8Array(GX * GY); const q = [s0]; seen[s0] = 1;
        while (q.length) {
          const k = q.pop()!; const i = k % GX, j = Math.floor(k / GX);
          if (i === 0 || j === 0 || i === GX - 1 || j === GY - 1) return true;
          const x = WR.x + i * DX, y = WR.y + j * DY; if (Math.hypot(x - T.x, y - T.y) > 320 * bs) return true;
          for (const n of [k - 1, k + 1, k - GX, k + GX]) if (!seen[n] && E[n] < L) { seen[n] = 1; q.push(n); }
        }
        return false;
      };
      let lo = m0, hi = m0 + 700;
      for (let it = 0; it < 10; it++) { const mid = (lo + hi) / 2; if (spills(mid)) hi = mid; else lo = mid; }
      waterLevel = m0 + 0.6 * (lo - m0) * wE;
      if (waterLevel - m0 > 3) {
        const sp = toW(s0);
        for (const l of traceLevels(E, [waterLevel])[0]) if (l.closed && inPoly(l.p, sp.x, sp.y)) { lake = l.p; break; }
      }
    }
    return { m, E, summit, p2: p2k >= 0 ? { ...toW(p2k), h: Math.round(p2v) } : null, contours, lake, tint: null as HTMLCanvasElement | null };
  }

  // Chaining scratch, reused across levels and frames (no per-frame maps): each grid edge is crossed by at
  // most two segments of one level; `stamp` says which level last wrote an edge, so nothing is cleared.
  const adj0 = new Int32Array(2 * GX * GY), adj1 = new Int32Array(2 * GX * GY), stamp = new Int32Array(2 * GX * GY);
  let stampId = 0;

  function traceLevels(E: Float32Array, levels: number[]): Line[][] {
    const segs: number[][] = levels.map(() => []);
    const step = levels.length > 1 ? levels[1] - levels[0] : 1;
    // Edge keys: even = the horizontal edge starting at node k, odd = the vertical edge starting at node k.
    for (let j = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) {
      const k = j * GX + i; const a = E[k], b = E[k + 1], c = E[k + GX + 1], d = E[k + GX];
      const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
      let li = levels.length > 1 ? Math.max(0, Math.floor((mn - levels[0]) / step)) : 0;
      for (; li < levels.length; li++) {
        const L = levels[li]; if (L > mx) break; if (L <= mn) continue;
        const idx = (a >= L ? 8 : 0) | (b >= L ? 4 : 0) | (c >= L ? 2 : 0) | (d >= L ? 1 : 0);
        const S = segs[li], e0 = k * 2, e1 = (k + 1) * 2 + 1, e2 = (k + GX) * 2, e3 = k * 2 + 1;
        const centre = (a + b + c + d) / 4 >= L;
        switch (idx) {
          case 1: case 14: S.push(e3, e2); break; case 2: case 13: S.push(e2, e1); break; case 3: case 12: S.push(e3, e1); break;
          case 4: case 11: S.push(e0, e1); break; case 6: case 9: S.push(e0, e2); break; case 7: case 8: S.push(e3, e0); break;
          case 5: if (centre) S.push(e0, e3, e1, e2); else S.push(e0, e1, e3, e2); break;
          case 10: if (centre) S.push(e0, e1, e3, e2); else S.push(e3, e0, e1, e2); break;
        }
      }
    }
    return segs.map((S, li) => {
      const L = levels[li], ns = S.length / 2, id = ++stampId;
      for (let q = 0; q < S.length; q++) {
        const key = S[q], sg = q >> 1;
        if (stamp[key] !== id) { stamp[key] = id; adj0[key] = sg; adj1[key] = -1; } else adj1[key] = sg;
      }
      const used = new Uint8Array(ns); const lines: Line[] = [];
      const walk = (s0: number, from: number) => {
        let p: number[] = []; let cur = from, sIdx = s0, count = 0;
        const push = (key: number) => {
          const k = key >> 1, i = k % GX, j = (k - i) / GX;
          if (key & 1) p.push(WR.x + i * DX, WR.y + (j + (L - E[k]) / (E[k + GX] - E[k])) * DY);
          else p.push(WR.x + (i + (L - E[k]) / (E[k + 1] - E[k])) * DX, WR.y + j * DY);
          count++;
        };
        push(cur);
        for (;;) {
          used[sIdx] = 1; cur = S[2 * sIdx] === cur ? S[2 * sIdx + 1] : S[2 * sIdx];
          const n0 = adj0[cur], n1 = adj1[cur], next = !used[n0] ? n0 : n1 >= 0 && !used[n1] ? n1 : -1;
          if (next < 0) { if (cur !== from) push(cur); break; }
          push(cur); sIdx = next;
        }
        const closed = count > 2 && cur === from;
        p = chaikin(chaikin(p, closed), closed);
        lines.push({ p, closed });
      };
      for (let q = 0; q < S.length; q++) { const key = S[q]; if (adj1[key] === -1 && !used[adj0[key]]) walk(adj0[key], key); }   // open lines first, from an end
      for (let sg = 0; sg < ns; sg++) if (!used[sg]) walk(sg, S[2 * sg]);
      return lines;
    });
  }

  function terrain(m: number) {
    const key = Math.round(m * 1000) / 1000;
    let t = cache.get(key);
    if (!t) { t = build(key); if (cache.size > 6) cache.delete(cache.keys().next().value!); cache.set(key, t); }
    return t;
  }

  /** Hypsometric tints stepped per 200 m band, with a 10% multiplied hillshade lit from the northwest. */
  function tintOf(tr: ReturnType<typeof build>, colors: string[]) {
    if (tr.tint || !colors.length) return tr.tint;
    const TW = GX, TH = GY; const cv = document.createElement("canvas"); cv.width = TW; cv.height = TH;
    const cx = cv.getContext("2d")!; const img = cx.createImageData(TW, TH);
    const stops = colors.map(hex);
    const band = Array.from({ length: 10 }, (_, b) => { const f = (b / 9) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(f)); const u = f - i;
      return stops[i].map((c, ch) => lerp(c, stops[i + 1][ch], u)); });
    const E = tr.E, mpp = 1000 / 220; const L = [-0.5, -0.5, 0.7071];
    for (let py = 0; py < TH; py++) for (let px = 0; px < TW; px++) {
      const gx = (px / (TW - 1)) * (GX - 1), gy = (py / (TH - 1)) * (GY - 1);
      const i = Math.min(GX - 2, Math.floor(gx)), j = Math.min(GY - 2, Math.floor(gy)), u = gx - i, v = gy - j, k = j * GX + i;
      const e = lerp(lerp(E[k], E[k + 1], u), lerp(E[k + GX], E[k + GX + 1], u), v);
      const dzdx = (E[k + 1] - E[k]) / (DX * mpp), dzdy = (E[k + GX] - E[k]) / (DY * mpp);
      const nl = Math.hypot(dzdx, dzdy, 1); const sh = clamp((-dzdx * L[0] - dzdy * L[1] + L[2]) / nl);
      const f = 1 - 0.1 * (1 - sh);
      const c = band[clamp(Math.floor((e - ELO) / 200), 0, 9)]; const o = (py * TW + px) * 4;
      img.data[o] = c[0] * f; img.data[o + 1] = c[1] * f; img.data[o + 2] = c[2] * f; img.data[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0); tr.tint = cv; return cv;
  }

  return { layout, WR, P1, P2, T, scale, bs, rich, terrain, tintOf };
}

type World = ReturnType<typeof makeWorld>;

function camera(t: number, W: number, H: number) {
  const p = ease(t / DUR); return { z: 1 + 0.06 * p, ox: 60 * p, oy: 26 * p, cx: W / 2, cy: H / 2 };
}
type Cam = ReturnType<typeof camera>;
const applyCam = (ctx: CanvasRenderingContext2D, c: Cam) => { ctx.translate(c.cx, c.cy); ctx.scale(c.z, c.z); ctx.translate(-c.cx - c.ox, -c.cy - c.oy); };
const toScreen = (p: Pt, c: Cam): Pt => ({ x: c.cx + c.z * (p.x - c.cx - c.ox), y: c.cy + c.z * (p.y - c.cy - c.oy) });

/** Final-state placement: trail, spot heights and index labels clear of the hero text, the card and each other. */
function place(w: World, ctx: CanvasRenderingContext2D, fontsReady: boolean) {
  const { W, H, text, card } = w.layout; const tr = w.terrain(1);
  const summit = tr.summit;
  // Trail: from the tarn shore nearest the summit, in gentle switchbacks, to the summit.
  let start: Pt = w.T;
  if (tr.lake) { let best = 1e9; for (let i = 0; i < tr.lake.length; i += 2) { const d = Math.hypot(tr.lake[i] - summit.x, tr.lake[i + 1] - summit.y); if (d < best) { best = d; start = { x: tr.lake[i], y: tr.lake[i + 1] }; } } }
  const dx = summit.x - start.x, dy = summit.y - start.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  start = { x: start.x + (dx / len) * 8, y: start.y + (dy / len) * 8 };
  const end = { x: summit.x - (dx / len) * 10, y: summit.y - (dy / len) * 10 };
  const sw = 22 * w.scale; const wp = [[0, 0], [0.2, sw], [0.4, -sw * 0.85], [0.6, sw * 0.75], [0.8, -sw * 0.5], [1, 0]];
  let trail: number[] = [];
  for (const [f, o] of wp) trail.push(lerp(start.x, end.x, f) + nx * o, lerp(start.y, end.y, f) + ny * o);
  trail = chaikin(chaikin(chaikin(trail, false), false), false);
  const trailLine: Line = { p: trail, closed: false };

  ctx.save(); ctx.font = `600 14px ${sans.style.fontFamily}`;
  const spots = [{ x: summit.x, y: summit.y, text: fmt(EHI), w: ctx.measureText(fmt(EHI)).width }];
  if (tr.p2) spots.push({ x: tr.p2.x, y: tr.p2.y, text: fmt(tr.p2.h), w: ctx.measureText(fmt(tr.p2.h)).width });
  ctx.font = `600 15px ${sans.style.fontFamily}`;

  // Keep-out areas in screen space at the final camera: the hero text and card, the edges.
  const camF = camera(DUR, W, H), camA = camera(6.5, W, H);
  const keepOut = [text, card].filter((r): r is Rect => !!r).map((r) => ({ x: r.x - 24, y: r.y - 24, w: r.w + 48, h: r.h + 48 }));
  const inRect = (p: Pt, r: Rect) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
  const visible = (p: Pt) => [camF, camA].every((c) => { const s = toScreen(p, c); return s.x > 40 && s.x < W - 40 && s.y > 40 && s.y < H - 40 && !keepOut.some((r) => inRect(s, r)); });
  const distTrail = (p: Pt) => { let d = 1e9; for (let i = 0; i < trail.length; i += 6) d = Math.min(d, Math.hypot(trail[i] - p.x, trail[i + 1] - p.y)); return d; };
  const gradAt = (p: Pt) => { const e = (x: number, y: number) => sampleE(w, tr.E, x, y); return { x: (e(p.x + 4, p.y) - e(p.x - 4, p.y)) / 8, y: (e(p.x, p.y + 4) - e(p.x, p.y - 4)) / 8 }; };
  const labels: Label[] = [];
  const index = tr.contours.filter((c) => c.level % 200 === 0);
  for (const pass of [2.4, 3.6]) {
    for (const c of index) {
      if (labels.filter((l) => l.text === String(c.level)).length >= 1) continue;
      const text = String(c.level), tw = ctx.measureText(text).width, half = tw / 2 + 8;
      let best: Label | null = null, bestScore = -1e9;
      for (const l of c.lines) {
        const cum = cumOf(l), total = cum[cum.length - 1]; if (total < 200) continue;
        for (let s = half + 20; s < total - half - 20; s += 30) {
          const p = pointAt(l, s), a0 = pointAt(l, s - half), b0 = pointAt(l, s + half);
          const cl = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1; let dev = 0;
          for (let q = -3; q <= 3; q++) { const r = pointAt(l, s + (q / 3) * half); dev = Math.max(dev, Math.abs(((r.x - a0.x) * (b0.y - a0.y) - (r.y - a0.y) * (b0.x - a0.x)) / cl)); }
          if (dev > 2.2 || !visible(p)) continue;
          const g = gradAt(p), gm = Math.hypot(g.x, g.y); if (gm > pass) continue;   // labels sit where lines are spaced apart
          if (Math.hypot(p.x - summit.x, p.y - summit.y) < 90 || (tr.p2 && Math.hypot(p.x - tr.p2.x, p.y - tr.p2.y) < 80)) continue;
          if (distTrail(p) < 36) continue;
          if (tr.lake && Math.hypot(p.x - w.T.x, p.y - w.T.y) < 150 * w.bs) continue;
          const near = labels.reduce((d, o) => Math.min(d, Math.hypot(o.x - p.x, o.y - p.y)), 1e9);
          if (near < 210) continue;
          let a = Math.atan2(b0.y - a0.y, b0.x - a0.x);
          if (Math.sin(a) * g.x - Math.cos(a) * g.y < 0) a += Math.PI;   // the tops of the numbers face uphill
          const score = Math.min(near, 500) - dev * 40 - gm * 30;
          if (score > bestScore) { bestScore = score; best = { text, x: p.x, y: p.y, a, w: tw, order: labels.length }; }
        }
      }
      if (best) labels.push(best);
    }
  }
  ctx.restore();
  return { trail: trailLine, spots, labels, fontsReady };
}

function sampleE(w: World, E: Float32Array, x: number, y: number) {
  const GX = 240, GY = E.length / GX; const { WR } = w;
  const gx = clamp(((x - WR.x) / WR.w) * (GX - 1), 0, GX - 1.001), gy = clamp(((y - WR.y) / WR.h) * (GY - 1), 0, GY - 1.001);
  const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, k = j * GX + i;
  return lerp(lerp(E[k], E[k + 1], u), lerp(E[k + GX], E[k + GX + 1], u), v);
}

function draw(ctx: CanvasRenderingContext2D, layer: CanvasRenderingContext2D, w: World, t: number, dpr: number,
  pal: typeof LIGHT, bg: string, placed: ReturnType<typeof place> | null) {
  const { W, H, text, card } = w.layout;
  const cam = camera(t, W, H), m = seg(t, 3.5, 6.5), tr = w.terrain(m);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  // Tints: up to 30% in the first second, full by 3.5 s.
  const ta = (t < 1 ? 0.3 * seg(t, 0, 1) : 0.3 + 0.7 * seg(t, 1, 3.5)) * pal.tintMax;
  ctx.save(); applyCam(ctx, cam);
  const tint = w.tintOf(tr, pal.tints);
  if (tint && ta > 0) { ctx.globalAlpha = ta; ctx.drawImage(tint, w.WR.x, w.WR.y, w.WR.w, w.WR.h); ctx.globalAlpha = 1; }
  if (tr.lake) { ctx.beginPath(); for (let i = 0; i < tr.lake.length; i += 2) ctx.lineTo(tr.lake[i], tr.lake[i + 1]); ctx.closePath(); ctx.fillStyle = pal.water; ctx.fill(); }
  ctx.restore();

  // Contours on their own layer, so labels and the tarn can knock the lines out cleanly.
  layer.setTransform(1, 0, 0, 1, 0, 0); layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  layer.setTransform(dpr, 0, 0, dpr, 0, 0); layer.save(); applyCam(layer, cam);
  layer.lineJoin = "round"; layer.lineCap = "round";
  tr.contours.forEach((c) => {
    const li = LEVELS.indexOf(c.level), start = 1 + li * 0.04, f = seg(t, start, start + 0.6);
    if (f <= 0) return;
    const idx = c.level % 200 === 0; layer.strokeStyle = idx ? pal.index : pal.contour; layer.lineWidth = idx ? 2.5 : 1.25;
    for (const l of c.lines) strokePartial(layer, l, f);
  });
  layer.globalCompositeOperation = "destination-out"; layer.fillStyle = "#000";
  if (tr.lake) { layer.beginPath(); for (let i = 0; i < tr.lake.length; i += 2) layer.lineTo(tr.lake[i], tr.lake[i + 1]); layer.closePath(); layer.fill(); }
  const labelA = (l: Label) => seg(t, 6.5 + l.order * 0.06, 7.7 + l.order * 0.06);
  if (placed && t >= 6.5) {
    for (const l of placed.labels) {
      const e = labelA(l); if (e <= 0) continue; const off = -8 * (1 - e);
      layer.save(); layer.translate(l.x + Math.cos(l.a) * off, l.y + Math.sin(l.a) * off); layer.rotate(l.a);
      layer.fillRect(-(l.w / 2 + 6) * e, -9 * e, (l.w + 12) * e, 18 * e); layer.restore();
    }
    const ns = seg(t, 6.9, 8.0);
    for (const s of placed.spots) if (ns > 0) layer.fillRect(s.x + 12, s.y - 9, (s.w + 12) * ns, 18);
  }
  layer.globalCompositeOperation = "source-over"; layer.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer.canvas, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.save(); applyCam(ctx, cam);
  if (tr.lake) { ctx.beginPath(); for (let i = 0; i < tr.lake.length; i += 2) ctx.lineTo(tr.lake[i], tr.lake[i + 1]); ctx.closePath(); ctx.strokeStyle = pal.shore; ctx.lineWidth = 1.4; ctx.stroke(); }
  if (placed && t >= 6.5) {
    ctx.font = `600 15px ${sans.style.fontFamily}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = pal.label;
    for (const l of placed.labels) {
      const e = labelA(l); if (e <= 0) continue; const off = -8 * (1 - e);
      ctx.save(); ctx.globalAlpha = e; ctx.translate(l.x + Math.cos(l.a) * off, l.y + Math.sin(l.a) * off); ctx.rotate(l.a); ctx.fillText(l.text, 0, 1); ctx.restore();
    }
    const ns = seg(t, 6.9, 8.0);
    if (ns > 0) {
      ctx.globalAlpha = ns; ctx.textAlign = "left"; ctx.font = `600 14px ${sans.style.fontFamily}`;
      for (const s of placed.spots) {
        ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y + 5); ctx.lineTo(s.x - 7, s.y + 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = pal.label; ctx.fillText(s.text, s.x + 18, s.y);
      }
      ctx.globalAlpha = 1;
    }
    // Trail: dashed accent line drawing from the tarn to the summit while a small dot walks it.
    const te = seg(t, 8.0, 9.0);
    if (te > 0) {
      ctx.save(); ctx.setLineDash([9, 7]); ctx.strokeStyle = pal.accent; ctx.lineWidth = 2; ctx.lineCap = "butt";
      strokePartial(ctx, placed.trail, te); ctx.restore();
      const c = cumOf(placed.trail); const head = pointAt(placed.trail, te * c[c.length - 1]);
      ctx.beginPath(); ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = pal.accent; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = bg; ctx.stroke();
    }
  }
  ctx.restore();
  // A soft veil behind the hero text keeps it readable over the map.
  // The card's hint lines sit on the map below it, so the card column gets the same veil.
  for (const r of [text, card]) if (r) { ctx.save(); ctx.filter = "blur(28px)"; ctx.globalAlpha = 0.74; ctx.fillStyle = bg; ctx.fillRect(r.x - 10, r.y - 10, r.w + 20, r.h + 20); ctx.restore(); }
}

export function HeroTerrain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, host = cv?.parentElement; if (!cv || !host) return;
    // CPU-backed: under an emulated GPU (CI's SwiftShader) a GPU-backed raster of this canvas stalls frames for ~1 s.
    const ctx = cv.getContext("2d", { willReadFrequently: true })!;
    const layerCv = document.createElement("canvas"); const layer = layerCv.getContext("2d", { willReadFrequently: true })!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const darkQ = matchMedia("(prefers-color-scheme: dark)");
    let world: World | null = null, placed: ReturnType<typeof place> | null = null, raf = 0, start = 0, lastT = reduce ? DUR : 0, dpr = 1;
    let fontsReady = false, size = "";
    const font = `600 15px ${sans.style.fontFamily}`;

    // A full frame is costly to rasterise where the GPU is emulated (CI's SwiftShader stalls frames for seconds),
    // so a still hero draws once, after its label font, and redraws only when its size or colour scheme changes.
    const measure = () => {
      const box = host.getBoundingClientRect(); const W = Math.round(box.width), H = Math.round(box.height); if (W < 10 || H < 10) return false;
      if (`${W}x${H}` === size) return false;
      size = `${W}x${H}`;
      const rel = (el: Element | null): Rect | null => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }; };
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [cv, layerCv]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      world = makeWorld({ W, H, text: rel(host.querySelector("[data-hero-text]")), card: rel(host.querySelector("[data-hero-card]")) });
      placed = null;
      cv.style.opacity = world.rich ? "0.82" : "0.5";   // a background: present on desktop, quiet behind a phone's text
      return true;
    };
    const frame = (t: number) => {
      if (!world) return;
      const dark = darkQ.matches; const pal = dark ? DARK : LIGHT;
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--pt-bg").trim() || "#F4F7F6";
      if (!placed && world.rich && t >= 6.4) placed = place(world, ctx, fontsReady);
      draw(ctx, layer, world, t, dpr, pal, bg, placed);
    };
    const tick = (now: number) => {
      if (!start) start = now; lastT = Math.min(DUR, (now - start) / 1000); frame(lastT);
      raf = lastT < DUR ? requestAnimationFrame(tick) : 0;   // plays once, then holds the last frame
    };
    measure();
    let alive = true;
    const fontLoaded = document.fonts.check(font) ? Promise.resolve() : document.fonts.load(font).then(() => {}, () => {});
    if (reduce) void fontLoaded.then(() => { if (!alive) return; fontsReady = true; frame(DUR); });
    else {
      raf = requestAnimationFrame(tick);
      // Labels are placed at 6.4 s; if they were placed before the font arrived, place them again with it.
      void fontLoaded.then(() => { if (!alive) return; fontsReady = true; if (placed) { placed = null; if (!raf) frame(lastT); } });
    }
    // For checks and screenshots: show the frame at t seconds (every visual derives from t alone).
    (window as unknown as { __heroTerrainSeek?: (t: number) => void }).__heroTerrainSeek = (t) => {
      cancelAnimationFrame(raf); raf = 0; lastT = clamp(t, 0, DUR); frame(lastT);
    };
    const ro = new ResizeObserver(() => { if (measure() && (!reduce || fontsReady)) frame(lastT); });
    ro.observe(host);
    const onScheme = () => { if (!reduce || fontsReady) frame(lastT); }; darkQ.addEventListener("change", onScheme);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); darkQ.removeEventListener("change", onScheme); };
  }, []);
  return (
    <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none"
      style={{ maskImage: "linear-gradient(180deg, #000 82%, transparent)", WebkitMaskImage: "linear-gradient(180deg, #000 82%, transparent)" }} />
  );
}
