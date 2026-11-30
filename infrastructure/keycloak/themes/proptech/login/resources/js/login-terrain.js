/*
 * Login background: the landing hero's topographic contour animation (apps/web/components/HeroTerrain.tsx,
 * WP-0060), ported to plain JS for the Keycloak theme and extended into the platform's story.
 *
 * It tells the platform's story in four acts, right of the card, over 14 s, then holds:
 *   1 Survey (0-4 s): tints fade up, contours draw lowest to highest, spot heights and index labels appear.
 *   2 Pointing (4-6.5 s): four survey pins drop on a parcel's corners and its boundary draws between them.
 *   3 Land split and management (6.5-9.5 s): an access road and six plots draw in, take numbers, and are
 *     recorded one by one (green wash and dot).
 *   4 Investment (9.5-13 s): one row becomes a construction project (blocks rise; the last is still a
 *     wireframe), the other row goes on sale (tags), and two plots sell (checks).
 * Each act lights its step in the journey list beside the card. The list is real HTML (read by screen
 * readers, shown at once) and marks the steps the platform does not offer yet as "Coming"; the canvas is
 * decoration (aria-hidden) and carries no words. Without room beside the card the list sits under it and the
 * page background keeps only contours and tints, while a small map at the top of the list plays the same four
 * acts (started when it scrolls into view) and lights the steps. Reduced motion shows the final frame.
 *
 * Keep the terrain code in step with HeroTerrain.tsx: it is a copy, not a shared module (the theme has no
 * build step).
 */
(function () {
  "use strict";

  // The journey list, one step per act. Copy comes from the reviewed strings in packages/i18n (svcMap,
  // svcRegister, landComingDev, svcValue, landComingMarket, landComingTitle/Badge) so the sign-in page says
  // no more than the Services and landing pages; `soon` marks what is not built yet. Keep in step by hand.
  var JOURNEY = {
    en: { title: "From land to completion", soon: "Coming", items: [
      ["Location", "Province, district and village lists, the map, GPS, a Google Maps link or coordinates.", false],
      ["Asset registration", "Who owns it, where it is and what the deed says, Sections 01 to 08.", false],
      ["Land subdivisions", "Housing estates and land subdivisions: every plot and house in a project, with its land record, from land to completion.", true],
      ["Indicative valuation", "A value range with its inputs, adjustments, confidence and limits; a professional valuer reviews it when needed.", false, "Find and list property that comes with a checked record."]] },
    lo: { title: "ແຕ່ທີ່ດິນຈົນສຳເລັດ", soon: "ໄວໆນີ້", items: [
      ["ທີ່ຕັ້ງ", "ລາຍການແຂວງ, ເມືອງ ແລະ ບ້ານ, ແຜນທີ່, GPS, ລິ້ງ Google Maps ຫຼື ພິກັດ.", false],
      ["ການລົງທະບຽນຊັບສິນ", "ໃຜເປັນເຈົ້າຂອງ, ຢູ່ໃສ ແລະ ໃບຕາດິນຂຽນຫຍັງ, ພາກທີ 01 ຫາ 08.", false],
      ["ດິນຈັດສັນ", "ໂຄງການເຮືອນຈັດສັນ ແລະ ດິນຈັດສັນ: ທຸກຕອນດິນ ແລະ ເຮືອນໃນໂຄງການ ພ້ອມບັນທຶກທີ່ດິນ, ແຕ່ທີ່ດິນຈົນສຳເລັດ.", true],
      ["ການປະເມີນມູນຄ່າແບບຊີ້ບອກ", "ຊ່ວງມູນຄ່າ ພ້ອມຂໍ້ມູນ, ການປັບ, ຄວາມໝັ້ນໃຈ ແລະ ຂໍ້ຈຳກັດ; ຜູ້ປະເມີນມືອາຊີບກວດເມື່ອຈຳເປັນ.", false, "ຊອກຫາ ແລະ ລົງປະກາດຊັບສິນ ທີ່ມີບັນທຶກກວດແລ້ວ."]] }
  };
  // When each act starts (s); its journey step lights then.
  var ACTS = [0.2, 4.0, 6.6, 9.6];
  var FONT = '"Montserrat", "Noto Sans Lao", sans-serif';

  var DUR = 14;
  var ELO = 1200, EHI = 3140, CI = 40;
  var LEVELS = []; for (var e0 = ELO + CI; e0 < EHI; e0 += CI) LEVELS.push(e0);
  var LIGHT = { tints: ["#DCE4CF", "#E8E6D2", "#EFE4CF", "#ECDCC6", "#F7F4EE"], contour: "#B07A4F", index: "#87573A",
    water: "#A8C7D4", shore: "#6F9BB0", label: "#3D3A35", accent: "#C2452D", tintMax: 0.62,
    brand: "#0B3D91", brandInk: "#FFFFFF", parcelFill: "rgba(11,61,145,0.07)", road: "rgba(255,255,255,0.8)", lot: "rgba(11,61,145,0.55)",
    managed: "rgba(27,143,90,0.16)", ok: "#1B8F5A", wall: "#F2F4F7", wallSide: "#C9D2DC", roof: "#FFFFFF", gold: "#D4AF37" };
  var DARK = { tints: [], contour: "rgba(176,196,222,0.20)", index: "rgba(190,206,228,0.38)",
    water: "rgba(111,155,176,0.30)", shore: "rgba(150,190,210,0.55)", label: "rgba(220,228,238,0.70)", accent: "#E0785F", tintMax: 0,
    brand: "#8EB1EE", brandInk: "#0A1730", parcelFill: "rgba(142,177,238,0.10)", road: "rgba(13,21,32,0.75)", lot: "rgba(142,177,238,0.6)",
    managed: "rgba(127,214,170,0.14)", ok: "#7FD6AA", wall: "#2A3B55", wallSide: "#1B283B", roof: "#33476A", gold: "#D4AF37" };

  function clamp(v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); }
  function ease(x) { return -(Math.cos(Math.PI * clamp(x)) - 1) / 2; }
  function seg(t, a, b) { return ease((t - a) / (b - a)); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }

  function mulberry32(seed) {
    var a = seed;
    return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var LN = 64;
  var LATTICE = (function () { var r = mulberry32(20261129); var l = new Float32Array(LN * LN); for (var i = 0; i < l.length; i++) l[i] = r() * 2 - 1; return l; })();
  function L_(a, b) { return LATTICE[(((b % LN) + LN) % LN) * LN + (((a % LN) + LN) % LN)]; }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(L_(xi, yi), L_(xi + 1, yi), u), lerp(L_(xi, yi + 1), L_(xi + 1, yi + 1), u), v);
  }
  function fbm(x, y) {
    var s = 0, amp = 1, f = 1, n = 0;
    for (var o = 0; o < 4; o++) { s += amp * vnoise(x * f + o * 17.3, y * f - o * 9.1); n += amp; amp *= 0.5; f *= 2.03; }
    return s / n;
  }

  function segDist(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay; var u = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy));
    return [Math.hypot(ax + u * vx - px, ay + u * vy - py), u];
  }
  function g2(x, y, c, sx, sy) { return Math.exp(-0.5 * (Math.pow((x - c.x) / sx, 2) + Math.pow((y - c.y) / sy, 2))); }
  function ridge(x, y, a, b, amp, sig, taper) {
    var r = segDist(x, y, a.x, a.y, b.x, b.y); return amp * (1 - taper * r[1]) * Math.exp(-0.5 * Math.pow(r[0] / sig, 2));
  }
  function chaikin(p, closed) {
    var n = p.length / 2; if (n < 3) return p;
    var out = []; if (!closed) out.push(p[0], p[1]);
    var last = closed ? n : n - 1;
    for (var i = 0; i < last; i++) {
      var j = (i + 1) % n, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1];
      out.push(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by, 0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by);
    }
    if (!closed) out.push(p[2 * (n - 1)], p[2 * (n - 1) + 1]);
    return out;
  }
  function inPoly(p, x, y) {
    var inside = false, n = p.length / 2;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function cumOf(l) {
    if (l.cum) return l.cum; var c = [0], p = l.p, n = p.length / 2;
    for (var i = 1; i < n; i++) c.push(c[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]));
    if (l.closed && n > 1) c.push(c[n - 1] + Math.hypot(p[0] - p[2 * n - 2], p[1] - p[2 * n - 1]));
    l.cum = c; return c;
  }
  function pointAt(l, s) {
    var c = cumOf(l), p = l.p, n = p.length / 2, lo = 0, hi = c.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (c[mid] < s) lo = mid; else hi = mid; }
    var i = lo, j = (lo + 1) % n, u = c[hi] > c[lo] ? (s - c[lo]) / (c[hi] - c[lo]) : 0;
    return { x: lerp(p[2 * i], p[2 * j], u), y: lerp(p[2 * i + 1], p[2 * j + 1], u) };
  }
  function strokePartial(ctx, l, frac) {
    var p = l.p, n = p.length / 2; if (n < 2 || frac <= 0) return;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    if (frac >= 1) { for (var i = 1; i < n; i++) ctx.lineTo(p[2 * i], p[2 * i + 1]); if (l.closed) ctx.closePath(); ctx.stroke(); return; }
    var c = cumOf(l), target = frac * c[c.length - 1];
    for (var k = 1; k < c.length; k++) {
      var jj = k % n;
      if (c[k] >= target) { var u = (target - c[k - 1]) / (c[k] - c[k - 1] || 1); ctx.lineTo(lerp(p[2 * (k - 1)], p[2 * jj], u), lerp(p[2 * (k - 1) + 1], p[2 * jj + 1], u)); break; }
      ctx.lineTo(p[2 * jj], p[2 * jj + 1]);
    }
    ctx.stroke();
  }

  /** A terrain sized to the page: the grid, feature positions and caches all derive from the layout. */
  function makeWorld(layout) {
    var W = layout.W, H = layout.H;
    var GX = 240, GY = clamp(Math.round((240 * H) / W), 60, 200);
    var M = 90, WR = { x: -M, y: -M, w: W + 2 * M, h: H + 2 * M };
    var DX = WR.w / (GX - 1), DY = WR.h / (GY - 1);
    // Story mode: the small map in the phone list; the whole canvas is free, so the parcel takes its width.
    var story = !!layout.story;
    var cardR = story ? 0 : layout.card ? layout.card.x + layout.card.w : W * 0.8;
    // Rich mode (the four acts, tarn, labels) needs a free strip right of the card wide enough for the parcel,
    // and the journey list beside the card as its legend; otherwise contours and tints only.
    var rich = story || (W >= 900 && !!layout.card && !!layout.text && W - cardR >= 300);
    // The summit sits top right and the tarn bottom right, so the parcel has the middle of the strip.
    var P1 = rich ? { x: lerp(cardR, W, 0.72), y: H * 0.13 } : { x: W * 0.8, y: H * 0.16 };
    var P2 = rich ? { x: W * 0.27, y: H * 0.17 } : { x: W * 0.18, y: H * 0.62 };
    var T = rich ? { x: lerp(cardR, W, 0.8), y: H * 0.9 } : { x: W * 0.5, y: H * 0.95 };
    var parcel = null;
    if (rich) {
      // A slightly irregular, slightly turned parcel; plots and buildings are laid out in its (u, v) space.
      // Story mode leaves headroom above the parcel for the pins and the rising blocks.
      var x0 = story ? 36 : cardR + 72, x1 = story ? W - 36 : W - 56, pcx = (x0 + x1) / 2, pcy = story ? H * 0.57 : H * 0.5;
      var pw = Math.min(x1 - x0 - 24, 440), ph = story ? Math.min(H * 0.5, pw * 0.6) : Math.min(H * 0.36, pw * 0.8), ang = -0.1;
      var rot = function (dx, dy) { return { x: pcx + dx * Math.cos(ang) - dy * Math.sin(ang), y: pcy + dx * Math.sin(ang) + dy * Math.cos(ang) }; };
      var A = rot(-pw / 2, -ph / 2 + ph * 0.05), B = rot(pw / 2, -ph / 2), C = rot(pw / 2 + pw * 0.03, ph / 2), D = rot(-pw / 2 + pw * 0.02, ph / 2);
      var q = function (u, v) { var tx = lerp(A.x, B.x, u), ty = lerp(A.y, B.y, u), bx = lerp(D.x, C.x, u), by = lerp(D.y, C.y, u); return { x: lerp(tx, bx, v), y: lerp(ty, by, v) }; };
      var quad = function (u0, u1, v0, v1) { return [q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v1)]; };
      var plots = [];
      for (var r = 0; r < 2; r++) for (var c = 0; c < 3; c++) {
        var u0 = 0.03 + (c * 0.94) / 3 + (c ? 0.012 : 0), u1 = 0.03 + ((c + 1) * 0.94) / 3 - (c < 2 ? 0.012 : 0);
        var v0 = r ? 0.56 : 0.05, v1 = r ? 0.95 : 0.44;
        plots.push({ u0: u0, u1: u1, v0: v0, v1: v1, pts: quad(u0, u1, v0, v1) });
      }
      var xs = [A.x, B.x, C.x, D.x], ys = [A.y, B.y, C.y, D.y];
      parcel = { corners: [A, B, C, D], q: q, quad: quad, plots: plots, road: quad(0, 1, 0.46, 0.54),
        box: { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys) - 50, w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) + 50 } };
    }
    var scale = Math.min(W / 1440, 1.25) * (rich ? 1 : 0.85);
    var bs = rich ? 0.6 * scale : scale;
    var NOISE = new Float32Array(GX * GY);
    for (var j = 0; j < GY; j++) for (var i = 0; i < GX; i++) NOISE[j * GX + i] = fbm((WR.x + i * DX) / 260, (WR.y + j * DY) / 260);

    function raw(x, y, m) {
      var e = 1300 + 110 * (x / W) - 90 * (y / H);
      e += 1650 * g2(x, y, P1, 250 * scale, 215 * scale);
      e += lerp(380, 1150, m) * g2(x, y, P2, 190 * scale, 170 * scale);
      e += ridge(x, y, P1, T, 560, 110 * scale, 0.75);
      e += ridge(x, y, P2, T, 380, 100 * scale, 0.75);
      e += ridge(x, y, P1, { x: W + 120, y: H * 0.05 }, 360, 90 * scale, 0.9);
      var r = Math.hypot(x - T.x, (y - T.y) * 1.25);
      e += lerp(40, 260, m) * Math.exp(-Math.pow((r - 150 * bs) / (55 * bs), 2));
      e -= lerp(30, 440, m) * Math.exp(-0.5 * Math.pow(r / (95 * bs), 2));
      return e;
    }

    var adj0 = new Int32Array(2 * GX * GY), adj1 = new Int32Array(2 * GX * GY), stamp = new Int32Array(2 * GX * GY);
    var stampId = 0;

    function traceLevels(E, levels) {
      var segs = levels.map(function () { return []; });
      var step = levels.length > 1 ? levels[1] - levels[0] : 1;
      for (var j = 0; j < GY - 1; j++) for (var i = 0; i < GX - 1; i++) {
        var k = j * GX + i, a = E[k], b = E[k + 1], c = E[k + GX + 1], d = E[k + GX];
        var mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d);
        var li = levels.length > 1 ? Math.max(0, Math.floor((mn - levels[0]) / step)) : 0;
        for (; li < levels.length; li++) {
          var L = levels[li]; if (L > mx) break; if (L <= mn) continue;
          var idx = (a >= L ? 8 : 0) | (b >= L ? 4 : 0) | (c >= L ? 2 : 0) | (d >= L ? 1 : 0);
          var S = segs[li], e0 = k * 2, e1 = (k + 1) * 2 + 1, e2 = (k + GX) * 2, e3 = k * 2 + 1;
          var centre = (a + b + c + d) / 4 >= L;
          switch (idx) {
            case 1: case 14: S.push(e3, e2); break; case 2: case 13: S.push(e2, e1); break; case 3: case 12: S.push(e3, e1); break;
            case 4: case 11: S.push(e0, e1); break; case 6: case 9: S.push(e0, e2); break; case 7: case 8: S.push(e3, e0); break;
            case 5: if (centre) S.push(e0, e3, e1, e2); else S.push(e0, e1, e3, e2); break;
            case 10: if (centre) S.push(e0, e1, e3, e2); else S.push(e3, e0, e1, e2); break;
          }
        }
      }
      return segs.map(function (S, li) {
        var L = levels[li], ns = S.length / 2, id = ++stampId;
        for (var q = 0; q < S.length; q++) {
          var key = S[q], sg = q >> 1;
          if (stamp[key] !== id) { stamp[key] = id; adj0[key] = sg; adj1[key] = -1; } else adj1[key] = sg;
        }
        var used = new Uint8Array(ns), lines = [];
        function walk(s0, from) {
          var p = [], cur = from, sIdx = s0, count = 0;
          function push(key) {
            var k = key >> 1, i = k % GX, j = (k - i) / GX;
            if (key & 1) p.push(WR.x + i * DX, WR.y + (j + (L - E[k]) / (E[k + GX] - E[k])) * DY);
            else p.push(WR.x + (i + (L - E[k]) / (E[k + 1] - E[k])) * DX, WR.y + j * DY);
            count++;
          }
          push(cur);
          for (;;) {
            used[sIdx] = 1; cur = S[2 * sIdx] === cur ? S[2 * sIdx + 1] : S[2 * sIdx];
            var n0 = adj0[cur], n1 = adj1[cur], next = !used[n0] ? n0 : n1 >= 0 && !used[n1] ? n1 : -1;
            if (next < 0) { if (cur !== from) push(cur); break; }
            push(cur); sIdx = next;
          }
          var closed = count > 2 && cur === from;
          p = chaikin(chaikin(p, closed), closed);
          lines.push({ p: p, closed: closed });
        }
        for (var q2 = 0; q2 < S.length; q2++) { var key2 = S[q2]; if (adj1[key2] === -1 && !used[adj0[key2]]) walk(adj0[key2], key2); }
        for (var sg2 = 0; sg2 < ns; sg2++) if (!used[sg2]) walk(sg2, S[2 * sg2]);
        return lines;
      });
    }

    function build(m) {
      var E = new Float32Array(GX * GY), mx = -1e9, mi = 0, i, j, k;
      for (j = 0; j < GY; j++) for (i = 0; i < GX; i++) {
        k = j * GX + i; var e = raw(WR.x + i * DX, WR.y + j * DY, m) + 80 * NOISE[k]; E[k] = e; if (e > mx) { mx = e; mi = k; }
      }
      var s = (EHI - ELO) / (mx - ELO); for (k = 0; k < E.length; k++) E[k] = ELO + (E[k] - ELO) * s;   // the summit is exactly 3 140 m
      function toW(k) { return { x: WR.x + (k % GX) * DX, y: WR.y + Math.floor(k / GX) * DY }; }
      var summit = toW(mi);
      var p2k = -1, p2v = -1e9, r2 = 150 * scale;
      for (j = 0; j < GY; j++) for (i = 0; i < GX; i++) {
        var x = WR.x + i * DX, y = WR.y + j * DY; if (Math.hypot(x - P2.x, y - P2.y) > r2) continue;
        k = j * GX + i; if (E[k] > p2v) { p2v = E[k]; p2k = k; }
      }
      var contours = traceLevels(E, LEVELS).map(function (lines, li) { return { level: LEVELS[li], lines: lines }; });
      // The tarn: water rises in the closed basin, to 60% of its spill height, in the second half of the morph.
      var lake = null, waterLevel = 0;
      var wE = rich ? ease((m - 0.35) / 0.65) : 0;
      if (wE > 0) {
        var s0 = -1, m0 = 1e9, rb = 130 * bs;
        for (j = 0; j < GY; j++) for (i = 0; i < GX; i++) {
          var x2 = WR.x + i * DX, y2 = WR.y + j * DY; if (Math.hypot(x2 - T.x, y2 - T.y) > rb) continue;
          k = j * GX + i; if (E[k] < m0) { m0 = E[k]; s0 = k; }
        }
        var spills = function (L) {
          var seen = new Uint8Array(GX * GY), q = [s0]; seen[s0] = 1;
          while (q.length) {
            var kk = q.pop(), ii = kk % GX, jj = Math.floor(kk / GX);
            if (ii === 0 || jj === 0 || ii === GX - 1 || jj === GY - 1) return true;
            if (Math.hypot(WR.x + ii * DX - T.x, WR.y + jj * DY - T.y) > 320 * bs) return true;
            var ns = [kk - 1, kk + 1, kk - GX, kk + GX];
            for (var z = 0; z < 4; z++) { var nb = ns[z]; if (!seen[nb] && E[nb] < L) { seen[nb] = 1; q.push(nb); } }
          }
          return false;
        };
        var lo = m0, hi = m0 + 700;
        for (var it = 0; it < 10; it++) { var mid = (lo + hi) / 2; if (spills(mid)) hi = mid; else lo = mid; }
        waterLevel = m0 + 0.6 * (lo - m0) * wE;
        if (waterLevel - m0 > 3) {
          var sp = toW(s0), ls = traceLevels(E, [waterLevel])[0];
          for (var a = 0; a < ls.length; a++) if (ls[a].closed && inPoly(ls[a].p, sp.x, sp.y)) { lake = ls[a].p; break; }
        }
      }
      var p2 = null; if (p2k >= 0) { p2 = toW(p2k); p2.h = Math.round(p2v); }
      return { m: m, E: E, summit: summit, p2: p2, contours: contours, lake: lake, tint: null };
    }

    var cache = new Map();
    function terrain(m) {
      var key = Math.round(m * 1000) / 1000, t = cache.get(key);
      if (!t) { t = build(key); if (cache.size > 6) cache.delete(cache.keys().next().value); cache.set(key, t); }
      return t;
    }

    /** Hypsometric tints stepped per 200 m band, with a 10% multiplied hillshade lit from the northwest. */
    function tintOf(tr, colors) {
      if (tr.tint || !colors.length) return tr.tint;
      var cv = document.createElement("canvas"); cv.width = GX; cv.height = GY;
      var cx = cv.getContext("2d"), img = cx.createImageData(GX, GY), stops = colors.map(hex);
      var band = []; for (var b = 0; b < 10; b++) { var f = (b / 9) * (stops.length - 1), i0 = Math.min(stops.length - 2, Math.floor(f)), u0 = f - i0;
        band.push(stops[i0].map(function (c, ch) { return lerp(c, stops[i0 + 1][ch], u0); })); }
      var E = tr.E, mpp = 1000 / 220, Lv = [-0.5, -0.5, 0.7071];
      for (var py = 0; py < GY; py++) for (var px = 0; px < GX; px++) {
        var i = Math.min(GX - 2, px), j = Math.min(GY - 2, py), k = j * GX + i, e = E[py * GX + px];
        var dzdx = (E[k + 1] - E[k]) / (DX * mpp), dzdy = (E[k + GX] - E[k]) / (DY * mpp);
        var nl = Math.hypot(dzdx, dzdy, 1), sh = clamp((-dzdx * Lv[0] - dzdy * Lv[1] + Lv[2]) / nl), ff = 1 - 0.1 * (1 - sh);
        var c = band[clamp(Math.floor((e - ELO) / 200), 0, 9)], o = (py * GX + px) * 4;
        img.data[o] = c[0] * ff; img.data[o + 1] = c[1] * ff; img.data[o + 2] = c[2] * ff; img.data[o + 3] = 255;
      }
      cx.putImageData(img, 0, 0); tr.tint = cv; return cv;
    }

    return { layout: layout, WR: WR, P1: P1, P2: P2, T: T, scale: scale, bs: bs, rich: rich, story: story, parcel: parcel, terrain: terrain, tintOf: tintOf };
  }

  // The drift pans in pixels sized for a desktop page; small canvases (the phone story map) pan in proportion.
  function camera(t, W, H) { var p = ease(t / DUR), k = Math.min(1, W / 1200); return { z: 1 + 0.06 * p, ox: 60 * p * k, oy: 26 * p * k, cx: W / 2, cy: H / 2 }; }
  function applyCam(ctx, c) { ctx.translate(c.cx, c.cy); ctx.scale(c.z, c.z); ctx.translate(-c.cx - c.ox, -c.cy - c.oy); }
  function toScreen(p, c) { return { x: c.cx + c.z * (p.x - c.cx - c.ox), y: c.cy + c.z * (p.y - c.cy - c.oy) }; }

  function sampleE(w, E, x, y) {
    var GX = 240, GY = E.length / GX, WR = w.WR;
    var gx = clamp(((x - WR.x) / WR.w) * (GX - 1), 0, GX - 1.001), gy = clamp(((y - WR.y) / WR.h) * (GY - 1), 0, GY - 1.001);
    var i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, k = j * GX + i;
    return lerp(lerp(E[k], E[k + 1], u), lerp(E[k + GX], E[k + GX + 1], u), v);
  }

  /** Final-state placement: spot heights and index labels clear of the list, the card, the parcel and each other. */
  function place(w, ctx) {
    var W = w.layout.W, H = w.layout.H, tr = w.terrain(1), summit = tr.summit;
    ctx.save(); ctx.font = "600 14px " + FONT;
    var spots = [{ x: summit.x, y: summit.y, text: fmt(EHI), w: ctx.measureText(fmt(EHI)).width }];
    if (tr.p2) spots.push({ x: tr.p2.x, y: tr.p2.y, text: fmt(tr.p2.h), w: ctx.measureText(fmt(tr.p2.h)).width });
    ctx.font = "600 15px " + FONT;

    var camF = camera(DUR, W, H), camA = camera(3.2, W, H);
    var keepOut = [w.layout.text, w.layout.card].filter(Boolean).map(function (r) { return { x: r.x - 24, y: r.y - 24, w: r.w + 48, h: r.h + 48 }; });
    // The parcel box is in map space; the camera moves it by at most a few percent, which the margin covers.
    if (w.parcel) { var pb = w.parcel.box; keepOut.push({ x: pb.x - 60, y: pb.y - 40, w: pb.w + 120, h: pb.h + 80 }); }
    function inRect(p, r) { return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h; }
    function visible(p) { return [camF, camA].every(function (c) { var s = toScreen(p, c); return s.x > 40 && s.x < W - 40 && s.y > 40 && s.y < H - 40 && !keepOut.some(function (r) { return inRect(s, r); }); }); }
    function gradAt(p) { function e(x, y) { return sampleE(w, tr.E, x, y); } return { x: (e(p.x + 4, p.y) - e(p.x - 4, p.y)) / 8, y: (e(p.x, p.y + 4) - e(p.x, p.y - 4)) / 8 }; }
    var labels = [], index = tr.contours.filter(function (c) { return c.level % 200 === 0; });
    [2.4, 3.6].forEach(function (pass) {
      index.forEach(function (c) {
        if (labels.some(function (l) { return l.text === String(c.level); })) return;
        var text = String(c.level), tw = ctx.measureText(text).width, half = tw / 2 + 8, best = null, bestScore = -1e9;
        c.lines.forEach(function (l) {
          var cum = cumOf(l), tot = cum[cum.length - 1]; if (tot < 200) return;
          for (var s = half + 20; s < tot - half - 20; s += 30) {
            var p = pointAt(l, s), a0 = pointAt(l, s - half), b0 = pointAt(l, s + half);
            var cl = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, dev = 0;
            for (var q = -3; q <= 3; q++) { var r = pointAt(l, s + (q / 3) * half); dev = Math.max(dev, Math.abs(((r.x - a0.x) * (b0.y - a0.y) - (r.y - a0.y) * (b0.x - a0.x)) / cl)); }
            if (dev > 2.2 || !visible(p)) continue;
            var g = gradAt(p), gm = Math.hypot(g.x, g.y); if (gm > pass) continue;
            if (Math.hypot(p.x - summit.x, p.y - summit.y) < 90 || (tr.p2 && Math.hypot(p.x - tr.p2.x, p.y - tr.p2.y) < 80)) continue;
            if (tr.lake && Math.hypot(p.x - w.T.x, p.y - w.T.y) < 150 * w.bs) continue;
            var near = labels.reduce(function (d, o) { return Math.min(d, Math.hypot(o.x - p.x, o.y - p.y)); }, 1e9);
            if (near < 210) continue;
            var ang = Math.atan2(b0.y - a0.y, b0.x - a0.x);
            if (Math.sin(ang) * g.x - Math.cos(ang) * g.y < 0) ang += Math.PI;   // the tops of the numbers face uphill
            var score = Math.min(near, 500) - dev * 40 - gm * 30;
            if (score > bestScore) { bestScore = score; best = { text: text, x: p.x, y: p.y, a: ang, w: tw, order: labels.length }; }
          }
        });
        if (best) labels.push(best);
      });
    });
    ctx.restore();
    return { spots: spots, labels: labels };
  }

  function path(ctx, pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); }
  function flat(pts) { var a = []; pts.forEach(function (p) { a.push(p.x, p.y); }); return a; }
  function centre(pts) { var x = 0, y = 0; pts.forEach(function (p) { x += p.x; y += p.y; }); return { x: x / pts.length, y: y / pts.length }; }

  /** Acts 2-4 on the parcel: pins, boundary, road and plots, records, then construction and sales. */
  function drawStory(ctx, w, t, pal, bg) {
    var P = w.parcel, s = Math.max(w.scale, 0.55), i;
    // Act 2, pointing: the boundary wash and line under the pins.
    var fill = seg(t, 6.0, 6.6);
    if (fill > 0) { ctx.globalAlpha = fill; path(ctx, P.corners); ctx.fillStyle = pal.parcelFill; ctx.fill(); ctx.globalAlpha = 1; }
    var bnd = seg(t, 5.5, 6.4);
    if (bnd > 0) { ctx.lineWidth = 2; ctx.strokeStyle = pal.brand; ctx.lineJoin = "round"; strokePartial(ctx, { p: flat(P.corners), closed: true }, bnd); }
    // Act 3, land split: the access road, then six plots drawn one after another.
    var road = seg(t, 6.6, 7.0);
    if (road > 0) { ctx.globalAlpha = road; path(ctx, P.road); ctx.fillStyle = pal.road; ctx.fill(); ctx.globalAlpha = 1; }
    P.plots.forEach(function (pl, k) {
      // Management: each plot is recorded in turn (green wash).
      var rec = seg(t, 8.2 + k * 0.18, 8.6 + k * 0.18);
      if (rec > 0) { ctx.globalAlpha = rec; path(ctx, pl.pts); ctx.fillStyle = pal.managed; ctx.fill(); ctx.globalAlpha = 1; }
      var f = seg(t, 6.8 + k * 0.12, 7.4 + k * 0.12);
      if (f > 0) { ctx.lineWidth = 1.25; ctx.strokeStyle = pal.lot; strokePartial(ctx, { p: flat(pl.pts), closed: true }, f); }
    });
    // Act 4, investment. Front row (k 0-2): a construction project, blocks rising; the last still a frame.
    var HMAX = [34, 46, 30];
    for (i = 0; i < 3; i++) {
      var pl = P.plots[i], e = seg(t, 9.6 + i * 0.3, 10.8 + i * 0.3); if (e <= 0) continue;
      var du = (pl.u1 - pl.u0) * 0.2, dv = (pl.v1 - pl.v0) * 0.24, foot = P.quad(pl.u0 + du, pl.u1 - du, pl.v0 + dv, pl.v1 - dv);
      var h = HMAX[i] * s * e, top = foot.map(function (p) { return { x: p.x, y: p.y - h }; });
      var walls = [0, 1, 2, 3].map(function (a) { var b = (a + 1) % 4; return [foot[a], foot[b], top[b], top[a]]; })
        .sort(function (m, n) { return (m[0].y + m[1].y) - (n[0].y + n[1].y); });
      if (i === 2) {   // under construction: a dashed frame
        ctx.save(); ctx.setLineDash([4, 3]); ctx.lineWidth = 1.25; ctx.strokeStyle = pal.brand;
        walls.forEach(function (wq) { path(ctx, wq); ctx.stroke(); }); path(ctx, top); ctx.stroke(); ctx.restore();
        continue;
      }
      walls.forEach(function (wq) { path(ctx, wq); ctx.fillStyle = pal.wallSide; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = pal.wall; ctx.stroke(); });
      path(ctx, top); ctx.fillStyle = pal.roof; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = pal.brand; ctx.stroke();
    }
    // Back row (k 3-5): plots go on sale (tags), then two sell (checks).
    for (i = 3; i < 6; i++) {
      var c = centre(P.plots[i].pts), tag = ease(clamp((t - (10.0 + (i - 3) * 0.25)) / 0.4));
      var sold = i === 4 ? 0 : ease(clamp((t - (11.8 + (i - 3) * 0.3)) / 0.4));
      if (tag > 0 && sold < 1) {
        var k1 = tag * (1 - sold);
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(-0.35); ctx.scale(k1, k1);
        ctx.beginPath(); ctx.moveTo(-15, -8); ctx.lineTo(8, -8); ctx.lineTo(16, 0); ctx.lineTo(8, 8); ctx.lineTo(-15, 8); ctx.closePath();
        ctx.fillStyle = pal.gold; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = bg; ctx.stroke();
        ctx.beginPath(); ctx.arc(7, 0, 2.4, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
        ctx.restore();
      }
      if (sold > 0) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.scale(sold, sold);
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fillStyle = pal.ok; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = bg; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-4.5, 0.5); ctx.lineTo(-1.2, 3.8); ctx.lineTo(4.8, -3.2); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = pal.brandInk; ctx.stroke();
        ctx.restore();
      }
    }
    // Plot numbers and record dots, above the blocks.
    ctx.font = "700 11px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    P.plots.forEach(function (pl, k) {
      var a = seg(t, 7.6 + k * 0.06, 8.0 + k * 0.06); if (a <= 0) return;
      var n = P.q(pl.u0 + 0.05, pl.v0 + (pl.v1 - pl.v0) * 0.16);
      ctx.globalAlpha = a; ctx.fillStyle = pal.label; ctx.fillText(String(k + 1), n.x + 4, n.y + 2);
      var rec = seg(t, 8.2 + k * 0.18, 8.6 + k * 0.18);
      if (rec > 0) { ctx.globalAlpha = rec; ctx.beginPath(); ctx.arc(n.x + 15, n.y + 2, 3, 0, Math.PI * 2); ctx.fillStyle = pal.ok; ctx.fill(); }
      ctx.globalAlpha = 1;
    });
    // Act 2 pins, on top: each drops onto its corner with a ground ring, A to D.
    P.corners.forEach(function (p, k) {
      var e = seg(t, 4.0 + k * 0.35, 4.45 + k * 0.35); if (e <= 0) return;
      var lift = 34 * (1 - e), ring = clamp((t - (4.45 + k * 0.35)) / 0.5);
      if (ring > 0 && ring < 1) { ctx.globalAlpha = 1 - ring; ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 + 14 * ring, (6 + 14 * ring) * 0.45, 0, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = pal.brand; ctx.stroke(); }
      ctx.globalAlpha = e;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 4, 1.8, 0, 0, Math.PI * 2); ctx.fillStyle = pal.brand; ctx.fill();
      var hx = p.x, hy = p.y - 16 - lift;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - lift); ctx.lineTo(hx - 6.5, hy + 3); ctx.arc(hx, hy, 7, Math.PI * 0.85, Math.PI * 0.15); ctx.closePath();
      ctx.fillStyle = pal.brand; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = bg; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  /** The terrain layer (tints, water, contours, labels, spot heights) at time t, drawn through xf into ctx. */
  function base(ctx, layer, w, t, pal, placed, xf, scale) {
    var m = seg(t, 1.5, 3.5), tr = w.terrain(Math.round(m * 30) / 30);   // the morph rebuilds in 30 steps, not every frame
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    var ta = (t < 1 ? 0.3 * seg(t, 0, 1) : 0.3 + 0.7 * seg(t, 1, 3.5)) * pal.tintMax;
    ctx.save(); xf(ctx);
    var tint = w.tintOf(tr, pal.tints);
    if (tint && ta > 0) { ctx.globalAlpha = ta; ctx.drawImage(tint, w.WR.x, w.WR.y, w.WR.w, w.WR.h); ctx.globalAlpha = 1; }
    function lakePath(c) { c.beginPath(); for (var i = 0; i < tr.lake.length; i += 2) c.lineTo(tr.lake[i], tr.lake[i + 1]); c.closePath(); }
    if (tr.lake) { lakePath(ctx); ctx.fillStyle = pal.water; ctx.fill(); }
    ctx.restore();

    layer.setTransform(1, 0, 0, 1, 0, 0); layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    layer.setTransform(scale, 0, 0, scale, 0, 0); layer.save(); xf(layer);
    layer.lineJoin = "round"; layer.lineCap = "round";
    tr.contours.forEach(function (c) {
      var li = LEVELS.indexOf(c.level), st = 0.5 + li * 0.04, f = seg(t, st, st + 0.6);
      if (f <= 0 || (w.story && c.level % 80)) return;
      var idx = c.level % 200 === 0; layer.strokeStyle = idx ? pal.index : pal.contour; layer.lineWidth = idx ? 2.5 : 1.25;
      c.lines.forEach(function (l) { strokePartial(layer, l, f); });
    });
    layer.globalCompositeOperation = "destination-out"; layer.fillStyle = "#000";
    if (tr.lake) { lakePath(layer); layer.fill(); }
    // Act 1 timing: labels from 3.2 s, spot heights from 3.4 s (the hero's 6.5 s, pulled forward for the story).
    function labelA(l) { return seg(t, 3.2 + l.order * 0.06, 4.2 + l.order * 0.06); }
    var ns = seg(t, 3.4, 4.2);
    if (placed) {
      placed.labels.forEach(function (l) {
        var e = labelA(l); if (e <= 0) return; var off = -8 * (1 - e);
        layer.save(); layer.translate(l.x + Math.cos(l.a) * off, l.y + Math.sin(l.a) * off); layer.rotate(l.a);
        layer.fillRect(-(l.w / 2 + 6) * e, -9 * e, (l.w + 12) * e, 18 * e); layer.restore();
      });
      placed.spots.forEach(function (s) { if (ns > 0) layer.fillRect(s.x + 12, s.y - 9, (s.w + 12) * ns, 18); });
    }
    // Once the boundary is set, the contours thin out inside the parcel: the land is being worked.
    var clear = w.parcel ? seg(t, 6.0, 7.0) : 0;
    if (clear > 0) { layer.globalAlpha = 0.8 * clear; path(layer, w.parcel.corners); layer.fill(); layer.globalAlpha = 1; }
    layer.globalCompositeOperation = "source-over"; layer.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer.canvas, 0, 0); ctx.setTransform(scale, 0, 0, scale, 0, 0);

    ctx.save(); xf(ctx);
    if (tr.lake) { lakePath(ctx); ctx.strokeStyle = pal.shore; ctx.lineWidth = 1.4; ctx.stroke(); }
    if (placed) {
      ctx.font = "600 15px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = pal.label;
      placed.labels.forEach(function (l) {
        var e = labelA(l); if (e <= 0) return; var off = -8 * (1 - e);
        ctx.save(); ctx.globalAlpha = e; ctx.translate(l.x + Math.cos(l.a) * off, l.y + Math.sin(l.a) * off); ctx.rotate(l.a); ctx.fillText(l.text, 0, 1); ctx.restore();
      });
      if (ns > 0) {
        ctx.globalAlpha = ns; ctx.textAlign = "left"; ctx.font = "600 14px " + FONT;
        placed.spots.forEach(function (s) {
          ctx.fillStyle = pal.accent; ctx.beginPath(); ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y + 5); ctx.lineTo(s.x - 7, s.y + 5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pal.label; ctx.fillText(s.text, s.x + 18, s.y);
        });
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  // From STATIC_T the terrain layer no longer changes (contours, morph, labels and spot heights are done), so it is
  // drawn once into a bitmap and only moved by the camera each frame; the parcel's contour clearing (6-7 s) is the
  // one change after that, so it is drawn live and cached again once complete.
  var STATIC_T = 5.2, PAD = 40;
  function draw(ctx, layer, w, t, dpr, pal, bg, placed) {
    var W = w.layout.W, H = w.layout.H, cam = camera(t, W, H);
    var clear = w.parcel ? seg(t, 6.0, 7.0) : 0;
    if (t >= STATIC_T && (clear === 0 || clear === 1) && (placed || !w.rich)) {
      var key = pal.contour + "|" + clear;
      // Re-placed labels (after the font loads) are a new object, so the cache compares the placement itself.
      if (!w.cache || w.cache.key !== key || w.cache.placed !== placed) {
        // The camera shows map space from 0 to about W + 64, H + 28; PAD covers that and the label overhang.
        var cw = W + 3 * PAD, ch = H + 3 * PAD, cv = w.cache ? w.cache.cv : document.createElement("canvas"), lc = w.cache ? w.cache.lc : document.createElement("canvas");
        [cv, lc].forEach(function (c) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); });
        base(cv.getContext("2d"), lc.getContext("2d"), w, clear === 1 ? DUR : STATIC_T, pal, placed, function (c) { c.translate(PAD, PAD); }, dpr);
        w.cache = { key: key, placed: placed, cv: cv, lc: lc, w: cw, h: ch };
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.save(); applyCam(ctx, cam); ctx.drawImage(w.cache.cv, -PAD, -PAD, w.cache.w, w.cache.h); ctx.restore();
    } else {
      base(ctx, layer, w, t, pal, placed, function (c) { applyCam(c, cam); }, dpr);
    }
    if (w.parcel) { ctx.save(); applyCam(ctx, cam); drawStory(ctx, w, t, pal, bg); ctx.restore(); }
    // A soft veil behind the list and the card keeps them readable over the map; the blur is computed once per layout.
    if (w.layout.text || w.layout.card) {
      if (!w.veil || w.veil.bg !== bg) {
        var vc = document.createElement("canvas"); vc.width = Math.round(W * dpr); vc.height = Math.round(H * dpr);
        var vx = vc.getContext("2d"); vx.setTransform(dpr, 0, 0, dpr, 0, 0); vx.filter = "blur(28px)"; vx.globalAlpha = 0.74; vx.fillStyle = bg;
        [w.layout.text, w.layout.card].forEach(function (r) { if (r) vx.fillRect(r.x - 10, r.y - 10, r.w + 20, r.h + 20); });
        w.veil = { bg: bg, cv: vc };
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(w.veil.cv, 0, 0);
    }
  }

  function journeyPanel() {
    var lang = (document.documentElement.lang || "en").slice(0, 2), copy = JOURNEY[lang] || JOURNEY.en;
    var aside = document.createElement("aside"); aside.className = "bp-svc"; aside.setAttribute("aria-labelledby", "bp-svc-title");
    var h = document.createElement("h2"); h.id = "bp-svc-title"; h.className = "bp-svc__title"; h.textContent = copy.title; aside.appendChild(h);
    var ol = document.createElement("ol"); ol.className = "bp-svc__list";
    function soon() { var s = document.createElement("span"); s.className = "bp-svc__soon"; s.textContent = copy.soon; return s; }
    copy.items.forEach(function (it, k) {
      var li = document.createElement("li"); li.className = "bp-svc__item";
      var n = document.createElement("span"); n.className = "bp-svc__num"; n.setAttribute("aria-hidden", "true"); n.textContent = String(k + 1);
      var b = document.createElement("div");
      var t = document.createElement("h3"); t.className = "bp-svc__name"; t.textContent = it[0]; if (it[2]) { t.appendChild(document.createTextNode(" ")); t.appendChild(soon()); }
      var p = document.createElement("p"); p.className = "bp-svc__body"; p.textContent = it[1];
      b.appendChild(t); b.appendChild(p);
      // A step can end with a part that is not built yet (plot sales on the valuation step).
      if (it[3]) { var p2 = document.createElement("p"); p2.className = "bp-svc__body"; p2.appendChild(soon()); p2.appendChild(document.createTextNode(" " + it[3])); b.appendChild(p2); }
      li.appendChild(n); li.appendChild(b); ol.appendChild(li);
    });
    aside.appendChild(ol);
    return aside;
  }

  // Automated browsers (navigator.webdriver: CI's E2E sign-ins) get the final frame too: the live acts starve
  // software rendering of the CPU the sign-in form needs.
  var reduce = navigator.webdriver || matchMedia("(prefers-reduced-motion: reduce)").matches, darkQ = matchMedia("(prefers-color-scheme: dark)");

  /** One canvas playing the timeline once: layoutFn sizes it and returns the world's layout (or null to stay blank). */
  function player(cv, layoutFn, onFrame) {
    var ctx = cv.getContext("2d"), layerCv = document.createElement("canvas"), layer = layerCv.getContext("2d");
    var world = null, placed = null, raf = 0, start = 0, lastT = reduce ? DUR : 0, dpr = 1, started = false;
    function measure() {
      var lay = layoutFn(); world = null; placed = null; if (!lay || lay.W < 10 || lay.H < 10) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      [cv, layerCv].forEach(function (c) { c.width = Math.round(lay.W * dpr); c.height = Math.round(lay.H * dpr); });
      world = makeWorld(lay);
    }
    function frame(t) {
      if (!world) return;
      var css = getComputedStyle(document.documentElement);
      function tok(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
      var base = darkQ.matches ? DARK : LIGHT, bg = tok("--bp-bg", "#F4F6F8");
      // Brand colours follow the theme's tokens; the map's own palette (tints, contours) stays as in the hero.
      var pal = Object.assign({}, base, { brand: tok("--bp-brand", base.brand), brandInk: tok("--bp-brand-ink", base.brandInk), gold: tok("--bp-gold", base.gold) });
      if (!placed && world.rich && !world.story && t >= 3.1) placed = place(world, ctx);
      draw(ctx, layer, world, t, dpr, pal, bg, placed);
      if (onFrame) onFrame(world, t);
    }
    var lastDraw = 0;
    function tick(now) {
      if (!start) start = now; lastT = Math.min(DUR, (now - start) / 1000);
      // At most 30 frames a second: the map is a background, and slow devices need the time for the form.
      if (now - lastDraw >= 32 || lastT >= DUR) { lastDraw = now; frame(lastT); }
      raf = lastT < DUR ? requestAnimationFrame(tick) : 0;   // plays once, then holds the last frame
    }
    return {
      measure: measure,
      redraw: function () { frame(lastT); },
      play: function () { if (started) return; started = true; if (reduce) frame(DUR); else raf = requestAnimationFrame(tick); },
      replace: function () { placed = null; if (!raf) frame(lastT); },
      // For checks and screenshots: show the frame at t seconds (every visual derives from t alone).
      seek: function (t) { started = true; cancelAnimationFrame(raf); raf = 0; lastT = clamp(t, 0, DUR); frame(lastT); },
      world: function () { return world; }
    };
  }

  function init() {
    var root = document.querySelector(".pf-v5-c-login"), box = root && root.querySelector(".pf-v5-c-login__container");
    var main = box && box.querySelector(".pf-v5-c-login__main"), header = box && box.querySelector(".pf-v5-c-login__header");
    if (!main) return;
    var aside = journeyPanel(); box.appendChild(aside);
    var items = aside.querySelectorAll(".bp-svc__item");
    function light(on) { for (var k = 0; k < items.length; k++) items[k].classList.toggle("is-reached", on(k)); }
    function isSide() { return getComputedStyle(aside).position === "absolute"; }
    function rel(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }

    // The page background: on wide screens the four acts right of the card; on narrow ones contours only.
    var cv = document.createElement("canvas"); cv.className = "bp-terrain"; cv.setAttribute("aria-hidden", "true");
    root.insertBefore(cv, root.firstChild);
    var bgPlayer = player(cv, function () {
      var side = isSide(); aside.style.top = side ? main.offsetTop + "px" : "";
      var m = rel(main), card = m;
      if (header) { var hd = rel(header), x = Math.min(m.x, hd.x), y = Math.min(m.y, hd.y); card = { x: x, y: y, w: Math.max(m.x + m.w, hd.x + hd.w) - x, h: Math.max(m.y + m.h, hd.y + hd.h) - y }; }
      return { W: window.innerWidth, H: window.innerHeight, text: side ? rel(aside) : null, card: card };
    }, function (world, t) {
      cv.style.opacity = world.rich ? "0.82" : "0.5";
      if (world.parcel) light(function (k) { return t >= ACTS[k]; });   // each step lights as its act starts
    });

    // Narrow screens: the story plays in a small map at the top of the list, once it scrolls into view.
    var mini = document.createElement("canvas"); mini.className = "bp-svc__map"; mini.setAttribute("aria-hidden", "true");
    aside.insertBefore(mini, aside.querySelector(".bp-svc__list"));
    var miniPlayer = player(mini, function () {
      if (isSide()) return null;
      var r = mini.getBoundingClientRect(); return { W: Math.round(r.width), H: Math.round(r.height), story: true };
    }, function (world, t) { if (!isSide()) light(function (k) { return t >= ACTS[k]; }); });

    function layoutAll() {
      bgPlayer.measure(); miniPlayer.measure();
      if (isSide()) light(function () { return false; });
      bgPlayer.redraw(); miniPlayer.redraw();
    }
    layoutAll();
    bgPlayer.play();
    if (!isSide()) light(function () { return false; });   // steps wait for the small map to play
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { miniPlayer.play(); io.disconnect(); }
    }, { threshold: 0.4 }) : null;
    if (io) io.observe(mini); else miniPlayer.play();

    // Labels are measured in Montserrat: re-place them once the font is in.
    if (document.fonts) document.fonts.load("600 15px " + FONT).then(function () { bgPlayer.replace(); miniPlayer.redraw(); });
    window.__loginTerrainSeek = function (t) { bgPlayer.seek(t); if (!isSide()) miniPlayer.seek(t); };
    var pending = 0;
    window.addEventListener("resize", function () { cancelAnimationFrame(pending); pending = requestAnimationFrame(layoutAll); });
    darkQ.addEventListener("change", function () { bgPlayer.redraw(); miniPlayer.redraw(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
