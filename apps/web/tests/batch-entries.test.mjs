import assert from "node:assert/strict";
import test from "node:test";
import { roots, range, planBatch, snapshot } from "../src/batchEntries.ts";

test("mixed selection collapses descendants, ranges follow displayed order", () => {
  assert.deepEqual(roots(["A/note.md", "B.md", "A/", "A/sub/", "B.md"]), [
    "B.md",
    "A/",
  ]);
  assert.deepEqual(range(["z/", "a/", "二.md", "一.md"], "二.md", "z/"), [
    "z/",
    "a/",
    "二.md",
  ]);
});
test("batch reserves names across sources, normalizes case and keeps compound extensions", () => {
  const versions = {
    "a/图.mind.json": "1",
    "b/图.mind.json": "2",
    "d/图.MIND.JSON": "3",
  };
  const sources = snapshot(Object.keys(versions).slice(0, 2), versions);
  const plans = planBatch("move", sources, "d/", Object.keys(versions));
  assert.deepEqual(
    plans.map((p) => p.destination),
    ["d/图 (2).mind.json", "d/图 (3).mind.json"],
  );
  assert.ok(plans.every((p) => p.conflict));
  assert.deepEqual(sources[0].expected, { "a/图.mind.json": "1" });
});
test("same-parent moves skip, descendant targets fail, copy in place offers a new name", () => {
  const paths = ["A/inner/X.md"];
  const src = snapshot(["A/"], { [paths[0]]: "v" });
  assert.ok(planBatch("move", src, "", paths)[0].skip);
  assert.ok(planBatch("move", src, "A/inner/", paths)[0].invalid);
  assert.equal(planBatch("copy", src, "", paths)[0].destination, "A (2)/");
});
