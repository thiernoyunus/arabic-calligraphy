import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const glyph = readFileSync(new URL("../glyph.js", import.meta.url), "utf8");
const context = {};
vm.runInNewContext(`${glyph}\nglobalThis.plan = planPenPath;`, context);

test("pen writes the body right → left, then the dot", () => {
  const w = 120, h = 60;
  const mask = new Uint8Array(w * h);
  const fill = (x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * w + x] = 1;
  };
  fill(10, 100, 30, 34); // a flat letter body
  fill(50, 54, 44, 48); // a dot under it
  const strokes = context.plan(mask, w, h, { fontPx: 60, lineYs: [36] });

  const body = strokes[0];
  assert.ok(body[0][0] > 95, "starts at the right end");
  assert.ok(body.at(-1)[0] < 15, "ends at the left end");
  const dot = strokes.at(-1);
  assert.ok(dot.every(([x, y]) => x >= 50 && x <= 54 && y >= 44), "dot comes last");
});


test("each letter's mark comes right after that letter", () => {
  const w = 160, h = 80;
  const mask = new Uint8Array(w * h);
  const fill = (x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * w + x] = 1;
  };
  fill(130, 134, 15, 50); // alif on the right
  fill(129, 135, 4, 9); // its hamza on top
  fill(20, 100, 46, 50); // a ba body to the left
  fill(58, 62, 58, 62); // its dot below
  const strokes = context.plan(mask, w, h, { fontPx: 60, lineYs: [50] });
  const box = (s) => [Math.min(...s.map((p) => p[0])), Math.min(...s.map((p) => p[1]))];
  assert.equal(strokes.length, 4);
  assert.ok(box(strokes[0])[0] >= 129 && box(strokes[0])[1] >= 14, "1: alif");
  assert.ok(box(strokes[1])[1] < 10, "2: hamza");
  assert.ok(box(strokes[2])[0] < 25, "3: ba body");
  assert.ok(box(strokes[3])[1] >= 57, "4: dot");
});
