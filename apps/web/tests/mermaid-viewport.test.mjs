import test from "node:test";
import assert from "node:assert/strict";
import { fit, gesture, moveView } from "../src/markdown/mermaidViewport.ts";

test("zoom keeps the diagram point under the cursor, including after a drag", () => {
  const start = { x: -25, y: 15, scale: 1.5 };
  const anchor = { x: 95, y: 45 };
  const result = moveView(start, 2, anchor);
  assert.deepEqual(result, { x: -145, y: -15, scale: 3 });
  assert.deepEqual(moveView(result, .5, anchor), start);
});

test("pinch zoom follows the midpoint and clamps without drifting at the limit", () => {
  const start = gesture(new Map([[1, { x: 10, y: -10 }], [2, { x: 30, y: -10 }]]));
  const end = gesture(new Map([[1, { x: 15, y: 20 }], [2, { x: 55, y: 20 }]]));
  const from = start.middle, to = end.middle;
  assert.deepEqual(moveView(fit, 1, from, to), { x: 15, y: 30, scale: 1 });
  assert.deepEqual(moveView(fit, end.distance / start.distance, from, to), { x: -5, y: 40, scale: 2 });
  const maximum = moveView(fit, 100, from);
  assert.equal(maximum.scale, 8);
  assert.deepEqual(moveView(maximum, 3, from), maximum);
  assert.equal(moveView(fit, .001, from).scale, .1);
});
