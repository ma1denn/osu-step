import test from "node:test";
import assert from "node:assert/strict";
import sets from "./public/maps.json" with { type: "json" };
import { feature, normalize, rank } from "./public/rank.mjs";
const maps = sets
  .flatMap((s) => s.maps.map((b) => feature(b, s)))
  .filter(Boolean);
const top = normalize(
  [{ beatmap_id: 712376, mods: ["DT"], accuracy: 0.98 }],
  maps,
);
test("Top maps are excluded and each set appears once", () => {
  const list = rank(maps, top);
  assert.equal(new Set(list.map((m) => m.set)).size, list.length);
  assert.ok(list.every((m) => m.set !== top[0].set));
  assert.ok(list.length > 500);
  assert.equal(top[0].rate, 1.5);
  assert.ok(list.every((m, i) => !i || list[i - 1].loss <= m.loss));
});
test("A close match outranks a much harder map", () => {
  const best = { ...top[0], set: 101 };
  const harder = { ...best, set: 102, stars: best.stars + 1 };
  assert.equal(rank([harder, best], top)[0].set, 101);
});
test("Full API objects work outside the seed catalog", () => {
  const b = sets[0].maps[0];
  const t = normalize(
    [{ beatmap: b, beatmapset: sets[0], mods: [{ acronym: "NC" }] }],
    [],
  );
  assert.equal(t[0].set, sets[0].id);
  assert.equal(t[0].rate, 1.5);
});
test("Hidden choices preserve speed mods and exclude incidental mods", () => {
  const score = { ...top[0], mods: ["HD", "NC", "DT", "SD", "CL"] };
  const m = { ...top[0], set: 50 };
  assert.deepEqual(rank([m], [score], "off")[0].suggested, ["NC"]);
  assert.deepEqual(rank([m], [score], "both")[0].suggested, ["HD", "NC"]);
  assert.deepEqual(rank([m], top, "only")[0].suggested, ["HD", "DT"]);
  assert.deepEqual(
    rank([m], [{ ...score, mods: ["HD"] }], "off")[0].suggested,
    [],
  );
});
