/**
 * Glyph layer — ghost outline + Show me animation.
 *
 * Ghost and Show me share one rendered letter bitmap.
 * Show me moves a pen along each letter's centre line (right → left,
 * dots last) so the shape is written the way a hand would.
 *
 * Long words / multi-word phrases auto-fit to the paper width.
 * Optional userScale (text size) multiplies the base size.
 */

const PAPER_BASELINE = 0.62;
/** Keep ink inside the paper with a little margin */
const PAPER_TEXT_MAX_WIDTH = 0.86;
const MIN_FONT_RATIO = 0.12;
const MAX_FONT_RATIO = 0.62;

function getLetterLayout(text, paperSize, guide = {}) {
  const t = (text || "").trim().replace(/\s+/g, " ");
  if (!t) {
    return {
      text: "",
      lines: [],
      fontPx: 0,
      baselineY: paperSize * PAPER_BASELINE,
      centerX: paperSize / 2,
      lineHeight: 0,
      fontFamily: guide.fontFamily || '"Noto Naskh Arabic", "Amiri", serif',
      fontWeight: guide.fontWeight || "500",
      fontStyle: guide.fontStyle || "normal",
      letterSpacing: guide.letterSpacing || "0",
    };
  }

  const styleScale = guide.scale != null ? guide.scale : 0.55;
  // User text-size control (0.45–1.6 typical); 1 = default
  const userScale =
    guide.userScale != null
      ? Math.max(0.4, Math.min(1.8, guide.userScale))
      : 1;

  // Rough length from letters only (ignore tatweel / spaces for base guess)
  const TATWEEL = "\u0640";
  const lettersOnly = [...t].filter((ch) => ch !== TATWEEL && ch !== " ");
  const letterCount = Math.max(1, lettersOnly.length);
  const wordCount = t.split(" ").filter(Boolean).length;

  // Longer text → start smaller so fit is closer
  let lenFactor = 1;
  if (letterCount >= 12) lenFactor = 0.42;
  else if (letterCount >= 8) lenFactor = 0.5;
  else if (letterCount >= 5) lenFactor = 0.58;
  else if (letterCount >= 4) lenFactor = 0.66;
  else if (letterCount === 3) lenFactor = 0.78;
  else if (letterCount === 2) lenFactor = 0.9;

  if (wordCount >= 3) lenFactor *= 0.9;
  else if (wordCount === 2) lenFactor *= 0.95;

  let fontPx = paperSize * styleScale * lenFactor * userScale;
  const minPx = paperSize * MIN_FONT_RATIO * Math.min(1, userScale);
  const maxPx = paperSize * MAX_FONT_RATIO * userScale;
  fontPx = Math.max(minPx, Math.min(maxPx, fontPx));

  const fontFamily =
    guide.fontFamily || '"Noto Naskh Arabic", "Amiri", serif';
  const fontWeight = guide.fontWeight || "500";
  const fontStyle = guide.fontStyle || "normal";
  const letterSpacing = guide.letterSpacing || "0";

  const probe = document.createElement("canvas").getContext("2d");
  const applyFont = (px) => {
    probe.font = `${fontStyle} ${fontWeight} ${px}px ${fontFamily}`;
    try {
      if (letterSpacing && letterSpacing !== "0") {
        probe.letterSpacing = letterSpacing;
      }
    } catch (_) {
      /* ignore */
    }
  };

  const maxW = paperSize * PAPER_TEXT_MAX_WIDTH;
  applyFont(fontPx);
  let width = probe.measureText(t).width;

  // Shrink to fit one line when possible
  if (width > maxW && width > 0) {
    fontPx = Math.max(minPx, fontPx * (maxW / width));
    applyFont(fontPx);
    width = probe.measureText(t).width;
  }

  // Multi-word: if still too wide at minimum, wrap onto 2+ lines
  let lines = [t];
  if (width > maxW * 1.02 && wordCount >= 2) {
    lines = wrapArabicWords(t, probe, maxW, fontStyle, fontWeight, fontFamily, letterSpacing, minPx, fontPx);
    // After wrap, size may still need a slight shrink for the longest line
    applyFont(fontPx);
    let longest = 0;
    for (const line of lines) {
      longest = Math.max(longest, probe.measureText(line).width);
    }
    if (longest > maxW && longest > 0) {
      fontPx = Math.max(minPx * 0.85, fontPx * (maxW / longest));
    }
  }

  const lineHeight = fontPx * 1.35;
  // Stack multi-line blocks so the last line sits on the paper baseline
  const baselineY = paperSize * PAPER_BASELINE;
  const firstLineY = baselineY - (lines.length - 1) * lineHeight;

  return {
    text: t,
    lines,
    fontPx,
    baselineY,
    firstLineY,
    lineHeight,
    centerX: paperSize / 2,
    fontFamily,
    fontWeight,
    fontStyle,
    letterSpacing,
    rotateDeg: 0,
  };
}

/**
 * Greedy wrap by spaces (RTL text still wraps right-to-left visually via canvas direction).
 */
function wrapArabicWords(text, probe, maxW, fontStyle, fontWeight, fontFamily, letterSpacing, minPx, fontPx) {
  const words = text.split(" ").filter(Boolean);
  if (words.length < 2) return [text];

  probe.font = `${fontStyle} ${fontWeight} ${fontPx}px ${fontFamily}`;
  try {
    if (letterSpacing && letterSpacing !== "0") probe.letterSpacing = letterSpacing;
  } catch (_) {
    /* ignore */
  }

  const lines = [];
  let current = "";
  for (const word of words) {
    const trial = current ? current + " " + word : word;
    if (probe.measureText(trial).width <= maxW || !current) {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  // Prefer at most 3 lines for practice paper readability
  if (lines.length > 3) {
    // Join overflow into last lines by re-flowing with slightly smaller effective width handling
    const flat = words.join(" ");
    const third = Math.ceil(words.length / 3);
    return [
      words.slice(0, third).join(" "),
      words.slice(third, third * 2).join(" "),
      words.slice(third * 2).join(" "),
    ].filter(Boolean);
  }
  return lines;
}

function fontString(layout) {
  const family =
    layout.fontFamily || '"Noto Naskh Arabic", "Amiri", serif';
  return `${layout.fontStyle} ${layout.fontWeight} ${layout.fontPx}px ${family}`;
}

function drawLetterOnContext(ctx, layout) {
  if (!layout.text) return;
  ctx.save();
  ctx.fillStyle = "#14110e";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = fontString(layout);
  ctx.direction = "rtl";
  if (layout.letterSpacing && layout.letterSpacing !== "0") {
    try {
      ctx.letterSpacing = layout.letterSpacing;
    } catch (_) {
      /* ignore */
    }
  }

  const lines =
    layout.lines && layout.lines.length ? layout.lines : [layout.text];
  const lineHeight = layout.lineHeight || layout.fontPx * 1.35;
  let y =
    layout.firstLineY != null
      ? layout.firstLineY
      : layout.baselineY - (lines.length - 1) * lineHeight;

  for (const line of lines) {
    ctx.fillText(line, layout.centerX, y);
    y += lineHeight;
  }
  ctx.restore();
}

function renderGlyphLayer(text, paperSize, guide = {}, pixelRatio = 1) {
  const size = Math.round(paperSize);
  const layout = getLetterLayout(text, size, guide);
  if (!layout.text) return null;
  const dpr = Math.max(1, pixelRatio || 1);
  const off = document.createElement("canvas");
  off.width = Math.round(size * dpr);
  off.height = Math.round(size * dpr);
  const ctx = off.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  drawLetterOnContext(ctx, layout);
  return { layer: off, layout, size, pixelRatio: dpr };
}

let _glyphCache = null;

function getSharedGlyphLayer(
  text,
  paperSize,
  guide = {},
  styleId = "",
  pixelRatio = 1
) {
  const size = Math.round(paperSize);
  const dpr = Math.max(1, pixelRatio || 1);
  const userScale = guide.userScale != null ? guide.userScale : 1;
  const key = `${text}|${size}|${dpr}|${styleId}|${guide.scale}|${userScale}|${guide.fontFamily}|${guide.fontWeight}|${guide.fontStyle}|${guide.letterSpacing}`;
  if (_glyphCache && _glyphCache.key === key) return _glyphCache;
  const rendered = renderGlyphLayer(text, size, guide, dpr);
  if (!rendered) {
    _glyphCache = null;
    return null;
  }
  _glyphCache = { key, ...rendered };
  return _glyphCache;
}

function clearGlyphCache() {
  _glyphCache = null;
}



/**
 * Plan how a hand would write the ink in `mask` (Uint8Array, w*h, 1 = ink).
 * Each shape is thinned to its centre line and walked from its right/top
 * end; short side branches (teeth, kaf's top) are done first and the pen
 * comes back down them, then it carries on. Small marks (dots, hamza) come
 * after the letter bodies of their line, right → left.
 * Returns strokes: arrays of [x, y, inkRadius]; the pen lifts between them.
 */
function planPenPath(mask, w, h, opts = {}) {
  const fontPx = opts.fontPx || h * 0.3;
  const lineYs = opts.lineYs && opts.lineYs.length ? opts.lineYs : [h * PAPER_BASELINE];
  const N = w * h;
  const NB = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1]; // N NE E SE S SW W NW
  const inside = (p, k) => {
    const x = p % w;
    if ((k >= 1 && k <= 3 && x === w - 1) || (k >= 5 && x === 0)) return false;
    const q = p + NB[k];
    return q >= 0 && q < N;
  };

  // 1. Separate ink shapes (8-connected)
  const comp = new Int32Array(N).fill(-1);
  const comps = [];
  for (let i = 0; i < N; i++) {
    if (!mask[i] || comp[i] >= 0) continue;
    const c = { pixels: [], minX: w, maxX: 0, minY: h, maxY: 0, sumY: 0 };
    const todo = [i];
    comp[i] = comps.length;
    while (todo.length) {
      const p = todo.pop();
      c.pixels.push(p);
      const x = p % w, y = (p - x) / w;
      if (x < c.minX) c.minX = x;
      if (x > c.maxX) c.maxX = x;
      if (y < c.minY) c.minY = y;
      if (y > c.maxY) c.maxY = y;
      c.sumY += y;
      for (let k = 0; k < 8; k++) {
        if (!inside(p, k)) continue;
        const q = p + NB[k];
        if (mask[q] && comp[q] < 0) {
          comp[q] = comps.length;
          todo.push(q);
        }
      }
    }
    if (c.pixels.length >= 4) comps.push(c);
  }
  if (!comps.length) return [];

  // 2. Distance to the paper edge of the ink (3-4 chamfer) → how fat the pen is
  const dist = new Float32Array(N);
  for (let i = 0; i < N; i++) dist[i] = mask[i] ? 1e9 : 0;
  const relax = (p, k, cost) => {
    if (inside(p, k)) {
      const v = dist[p + NB[k]] + cost;
      if (v < dist[p]) dist[p] = v;
    }
  };
  for (let p = 0; p < N; p++) {
    if (!dist[p]) continue;
    relax(p, 6, 3); relax(p, 7, 4); relax(p, 0, 3); relax(p, 1, 4);
  }
  for (let p = N - 1; p >= 0; p--) {
    if (!dist[p]) continue;
    relax(p, 2, 3); relax(p, 3, 4); relax(p, 4, 3); relax(p, 5, 4);
  }

  // 3. Thin every shape to a 1-pixel centre line (Zhang–Suen)
  const sk = Uint8Array.from(mask);
  let live = [];
  for (const c of comps) live.push(...c.pixels);
  const on = (p, k) => (inside(p, k) && sk[p + NB[k]] ? 1 : 0);
  for (let changed = true; changed; ) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const kill = [];
      for (const p of live) {
        if (!sk[p]) continue;
        const v = [];
        for (let k = 0; k < 8; k++) v.push(on(p, k));
        const b = v.reduce((a, n) => a + n, 0);
        if (b < 2 || b > 6) continue;
        let a = 0;
        for (let k = 0; k < 8; k++) if (!v[k] && v[(k + 1) % 8]) a++;
        if (a !== 1) continue;
        if (pass === 0 ? v[0] * v[2] * v[4] || v[2] * v[4] * v[6] : v[0] * v[2] * v[6] || v[0] * v[4] * v[6]) continue;
        kill.push(p);
      }
      for (const p of kill) sk[p] = 0;
      if (kill.length) changed = true;
    }
    live = live.filter((p) => sk[p]);
  }

  // 4. Order shapes: per line, letter bodies then marks, each right → left
  const nearestLine = (y) => {
    let best = 0;
    for (let i = 1; i < lineYs.length; i++) {
      if (Math.abs(lineYs[i] - y) < Math.abs(lineYs[best] - y)) best = i;
    }
    return best;
  };
  for (const c of comps) {
    c.isMark = Math.max(c.maxX - c.minX, c.maxY - c.minY) < fontPx * 0.25;
    c.line = nearestLine(c.sumY / c.pixels.length + fontPx * 0.25);
  }
  // Each letter's marks right after it (alif, its hamza, then ba, its dot…)
  const bodies = comps
    .filter((c) => !c.isMark)
    .sort((a, b) => a.line - b.line || b.maxX - a.maxX);
  const marksOf = new Map(bodies.map((b) => [b, []]));
  const orphans = [];
  for (const m of comps.filter((c) => c.isMark)) {
    const cx = (m.minX + m.maxX) / 2;
    let best = null, bestGap = Infinity;
    for (const b of bodies) {
      if (b.line !== m.line) continue;
      const gap = Math.max(0, b.minX - cx, cx - b.maxX);
      if (gap < bestGap) [best, bestGap] = [b, gap];
    }
    (best ? marksOf.get(best) : orphans).push(m);
  }
  const ordered = [];
  for (const b of bodies) ordered.push(b, ...marksOf.get(b).sort((a, c) => c.maxX - a.maxX));
  ordered.push(...orphans.sort((a, c) => a.line - c.line || c.maxX - a.maxX));
  comps.splice(0, comps.length, ...ordered);

  // 5. Walk each centre line
  const visited = new Uint8Array(N);
  const skNbrs = (p) => {
    const out = [];
    for (let k = 0; k < 8; k++) if (inside(p, k) && sk[p + NB[k]]) out.push(p + NB[k]);
    return out;
  };
  const point = (p) => [p % w, Math.floor(p / w), dist[p] / 3 + 1.5];
  const branchSize = (from, blocked) => {
    const seen = new Set([...blocked, from]);
    const todo = [from];
    let n = 0;
    while (todo.length && n < 5000) {
      const p = todo.pop();
      n++;
      for (const q of skNbrs(p)) {
        if (!visited[q] && !seen.has(q)) {
          seen.add(q);
          todo.push(q);
        }
      }
    }
    return n;
  };
  const liftAfter = Math.max(6, fontPx * 0.35); // longer trips back = lift the pen

  const strokes = [];
  for (const c of comps) {
    let cands = c.pixels.filter((p) => sk[p]);
    if (!cands.length) {
      // Too small to thin: one dab at its fattest point
      const p = c.pixels.reduce((a, b) => (dist[b] > dist[a] ? b : a));
      strokes.push([point(p)]);
      continue;
    }
    const ends = cands.filter((p) => skNbrs(p).length === 1);
    if (ends.length) cands = ends;
    const rightX = Math.max(...cands.map((p) => p % w));
    let start = -1;
    for (const p of cands) {
      if (p % w >= rightX - fontPx * 0.08 && (start < 0 || p < start)) start = p; // topmost
    }

    let cur = [point(start)];
    let pending = [];
    visited[start] = 1;
    const frames = [{ p: start, kids: null, i: 0 }];
    // ponytail: one start per shape; a centre line with gaps would leave pieces unwalked
    while (frames.length) {
      const top = frames[frames.length - 1];
      if (!top.kids) {
        const nb = skNbrs(top.p).filter((q) => !visited[q]);
        const sizes = new Map(nb.map((q) => [q, nb.length > 1 ? branchSize(q, [top.p, ...nb.filter((o) => o !== q)]) : 0]));
        top.kids = nb.sort((a, b) => sizes.get(a) - sizes.get(b)); // short branches first
      }
      let next = -1;
      while (top.i < top.kids.length) {
        const q = top.kids[top.i++];
        if (!visited[q]) {
          next = q;
          break;
        }
      }
      if (next >= 0) {
        if (pending.length) {
          if (pending.length > liftAfter) {
            strokes.push(cur);
            cur = [point(top.p)];
          } else {
            cur.push(...pending.map(point));
          }
          pending = [];
        }
        visited[next] = 1;
        cur.push(point(next));
        frames.push({ p: next, kids: null, i: 0 });
      } else {
        frames.pop();
        if (frames.length) pending.push(frames[frames.length - 1].p);
      }
    }
    strokes.push(cur);
  }
  return strokes;
}

/** The pen path for a shared glyph layer, worked out once and kept on it. */
function penStrokesFor(shared, size) {
  if (shared.strokes && shared.strokesSize === size) return shared.strokes;
  const { layer, layout } = shared;
  const probe = document.createElement("canvas");
  probe.width = size;
  probe.height = size;
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  pctx.drawImage(layer, 0, 0, size, size);
  const { data } = pctx.getImageData(0, 0, size, size);
  const mask = new Uint8Array(size * size);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 40 ? 1 : 0;
  const lines = layout.lines && layout.lines.length ? layout.lines : [layout.text];
  const lineYs = lines.map((_, i) => layout.firstLineY + i * layout.lineHeight);
  shared.strokes = planPenPath(mask, size, size, { fontPx: layout.fontPx, lineYs });
  shared.strokesSize = size;
  return shared.strokes;
}

/**
 * Workbook-style hints: a thin dotted line along each stroke's centre,
 * an arrowhead showing which way the pen moves, and the stroke's number
 * at its start.
 */
function drawStrokeArrows(ctx, strokes, size, color = "#b4472b") {
  const lw = Math.max(1.5, size * 0.0045);
  const head = Math.max(6, size * 0.016);
  const badge = Math.max(9, size * 0.021);
  const step = Math.max(3, size * 0.008);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const ink = strokes.flatMap((s) => s.filter((_, i) => i % 3 === 0 || i === s.length - 1));
  const placed = [];
  strokes.forEach((s, si) => {
    // Thin the pixel walk to evenly spaced points
    const pts = [s[0]];
    let len = 0;
    for (let i = 1; i < s.length; i++) {
      const p = pts[pts.length - 1];
      const dd = Math.hypot(s[i][0] - p[0], s[i][1] - p[1]);
      if (dd >= step || i === s.length - 1) {
        pts.push(s[i]);
        len += dd;
      }
    }
    if (len > size * 0.04) {
      ctx.lineWidth = lw;
      ctx.setLineDash([lw * 0.1, lw * 2.4]);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Arrowhead at the end, pointing the way the pen was moving
      const end = pts[pts.length - 1];
      const back = pts[Math.max(0, pts.length - 4)];
      const a = Math.atan2(end[1] - back[1], end[0] - back[0]);
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(end[0] + Math.cos(a + 2.6) * head, end[1] + Math.sin(a + 2.6) * head);
      ctx.lineTo(end[0], end[1]);
      ctx.lineTo(end[0] + Math.cos(a - 2.6) * head, end[1] + Math.sin(a - 2.6) * head);
      ctx.stroke();
    }
    // Number beside the start, in the first nearby spot with no ink or other number
    const [sx, sy, sr] = s[0];
    let bx = sx + badge * 1.1, by = sy - badge * 1.1;
    search: for (const reach of [1.25, 1.9, 2.6]) {
      for (const deg of [-45, -90, 0, -135, 180, 45, 90, 135]) {
        const d = sr * 1.6 + badge * reach;
        const x = sx + Math.cos((deg * Math.PI) / 180) * d;
        const y = sy + Math.sin((deg * Math.PI) / 180) * d;
        if (x < badge || y < badge || x > size - badge || y > size - badge) continue;
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < badge * 2.2)) continue;
        if (ink.some(([px, py, pr]) => Math.hypot(px - x, py - y) < pr * 1.6 + badge + 2)) continue;
        bx = x;
        by = y;
        break search;
      }
    }
    placed.push([bx, by]);
    ctx.beginPath();
    ctx.arc(bx, by, badge, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `600 ${Math.round(badge * 1.2)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(si + 1), bx, by + badge * 0.06);
    ctx.fillStyle = color;
  });
  ctx.restore();
}

/**
 * Show me: a pen writes the word along its centre lines, revealing the
 * real letter shape underneath, lifting between strokes and for dots.
 */
async function animateShowMeGlyph(inkCanvas, text, paperSize, playSpeed, guide, styleId) {
  const size = Math.round(paperSize);
  if (!size || !inkCanvas) return;

  // Fresh glyph for this play (ignore cache if fonts just loaded)
  if (typeof clearGlyphCache === "function") clearGlyphCache();
  const dpr = Math.max(1, inkCanvas.width / size || 1);
  const shared = getSharedGlyphLayer(text, size, guide || {}, styleId || "", dpr);
  if (!shared?.layer) return;
  const { layer } = shared;
  const ctx = inkCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const stampAll = () => {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(layer, 0, 0, size, size);
  };

  const strokes = penStrokesFor(shared, size);
  if (!strokes.length) return stampAll();

  // Timeline: steady pen speed, short pause on each lift
  const speed = Math.max(0.25, Math.min(2.5, playSpeed || 1));
  let pxPerMs = (size * 0.2 * speed) / 1000;
  let liftMs = 450 / speed;
  let inkLen = 0;
  for (const s of strokes) {
    for (let i = 1; i < s.length; i++) inkLen += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  }
  const maxMs = 20000 / speed;
  const rawMs = inkLen / pxPerMs + liftMs * (strokes.length - 1);
  if (rawMs > maxMs) {
    pxPerMs *= rawMs / maxMs;
    liftMs *= maxMs / rawMs;
  }
  const timed = []; // [x, y, r, timeMs, startsStroke]
  let t = 0;
  strokes.forEach((s, si) => {
    if (si) t += liftMs;
    s.forEach((pt, i) => {
      if (i) t += Math.hypot(pt[0] - s[i - 1][0], pt[1] - s[i - 1][1]) / pxPerMs;
      timed.push([pt[0], pt[1], pt[2], t, i === 0]);
    });
  });
  const total = t;

  const reveal = document.createElement("canvas");
  reveal.width = inkCanvas.width;
  reveal.height = inkCanvas.height;
  const rctx = reveal.getContext("2d");
  rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rctx.fillStyle = "#000";
  const tipR = Math.max(3.5, size * 0.014);

  ctx.clearRect(0, 0, size, size);
  const t0 = performance.now();
  let next = 0;

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      stampAll();
      resolve();
    };
    // Safety: never leave Show me stuck on “…”
    const watchdog = setTimeout(finish, total + 2500);

    const step = (now) => {
      if (done) return;
      const elapsed = now - t0;
      while (next < timed.length && timed[next][3] <= elapsed) {
        const [x, y, r] = timed[next++];
        rctx.beginPath();
        rctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2);
        rctx.fill();
      }

      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(layer, 0, 0, size, size);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(reveal, 0, 0, size, size);
      ctx.globalCompositeOperation = "source-over";

      // Pen tip: on the ink while writing, gliding to the next start while lifted
      const last = timed[Math.max(0, next - 1)];
      let tx = last[0], ty = last[1];
      const upcoming = timed[next];
      if (upcoming && upcoming[4] && next > 0) {
        const k = Math.min(1, (elapsed - last[3]) / Math.max(1, upcoming[3] - last[3]));
        tx += (upcoming[0] - tx) * k;
        ty += (upcoming[1] - ty) * k;
      }
      ctx.fillStyle = "rgba(20, 16, 12, 0.5)";
      ctx.beginPath();
      ctx.arc(tx + 0.5, ty + 0.5, tipR, 0, Math.PI * 2);
      ctx.fill();

      if (next < timed.length) {
        requestAnimationFrame(step);
      } else {
        clearTimeout(watchdog);
        finish();
      }
    };
    requestAnimationFrame(step);
  });
}
