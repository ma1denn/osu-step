import rosu from "./vendor/rosu/rosu_pp_js.js";
const cache = new Map();
let active = 0;
async function getMap(id) {
  if (cache.has(id)) return cache.get(id);
  if (active >= 5) throw Error("Busy");
  active++;
  const work = (async () => {
    for (const domain of ["osu.ppy.sh", "catboy.best"]) {
      try {
        const r = await fetch("https://" + domain + "/osu/" + id, {
          redirect: "error",
          signal: AbortSignal.timeout(6000),
          headers: { "User-Agent": "osu!step/1.0" },
        });
        if (!r.ok || Number(r.headers.get("content-length")) > 2500000)
          continue;
        const text = await r.text();
        if (
          text.length < 2500000 &&
          text.trimStart().startsWith("osu file format") &&
          Number(text.match(/^BeatmapID:\s*(\d+)/im)?.[1]) === id
        )
          return text;
      } catch {}
    }
    throw Error("Map unavailable");
  })();
  if (cache.size >= 36) cache.delete(cache.keys().next().value);
  cache.set(id, work);
  try {
    return await work;
  } catch (e) {
    cache.delete(id);
    throw e;
  } finally {
    active--;
  }
}
export async function estimate(params) {
  const id = Number(params.get("id")),
    mods = params.get("mods") || "";
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !/^(HD)?(HR|EZ)?(DT|NC|HT)?(FL)?$/.test(mods)
  )
    return null;
  const settings = { mods, lazer: params.get("client") === "lazer" };
  const map = new rosu.Beatmap(await getMap(id));
  let calc, d;
  try {
    if (map.mode !== 0 || !map.nObjects || map.isSuspicious()) return null;
    calc = new rosu.Difficulty(settings);
    d = calc.calculate(map);
    const { stars, maxCombo } = d;
    const misses = Number(params.get("misses") || 0),
      combo = Number(params.get("combo") || maxCombo),
      acc = Number(params.get("acc") ?? 99);
    if (
      !Number.isInteger(misses) ||
      misses < 0 ||
      misses >= map.nObjects ||
      !Number.isInteger(combo) ||
      combo < 1 ||
      combo > maxCombo - misses ||
      !Number.isFinite(acc) ||
      acc < 0 ||
      acc > 100 * (1 - misses / map.nObjects) + 1e-8
    )
      return null;
    function score(accuracy, combo, misses) {
      const perf = new rosu.Performance({
        ...settings,
        accuracy,
        combo,
        misses,
      });
      let result;
      try {
        result = perf.calculate(d);
        return Math.round(result.pp * 10) / 10;
      } finally {
        result?.free();
        perf.free();
      }
    }
    return {
      stars: +stars.toFixed(2),
      maxCombo,
      objects: map.nObjects,
      pp: score(acc, combo, misses),
      fc: [95, 98, 99, 100].map((a) => score(a, maxCombo, 0)),
    };
  } finally {
    d?.free();
    calc?.free();
    map.free();
  }
}
