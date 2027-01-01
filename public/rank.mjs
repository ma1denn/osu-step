export function feature(b, s = {}) {
  const stars = +b.difficulty_rating,
    bpm = +b.bpm,
    len = +b.total_length,
    ar = +b.ar,
    od = +b.accuracy,
    cs = +b.cs;
  if (
    ![stars, bpm, len, ar, od, cs].every(Number.isFinite) ||
    !stars ||
    !bpm ||
    !len
  )
    return null;
  const circles = +b.count_circles || 0,
    sliders = +b.count_sliders || 0,
    n = circles + sliders;
  const density = n / (+b.hit_length || len),
    ratio = n ? circles / n : 0.63;
  const style =
    ratio > 0.76 && density > 5
      ? "Streams"
      : ratio < 0.51
        ? "Sliders"
        : density > 6
          ? "Speed"
          : bpm >= 175
            ? "Jumps"
            : "Aim";
  return {
    id: +b.id,
    set: +(b.beatmapset_id || s.id),
    stars,
    bpm,
    len,
    ar,
    od,
    cs,
    hp: +b.drain,
    style,
    density,
    ratio,
    title: s.title || b.version,
    artist: s.artist,
    tags: typeof s.tags === "string" ? s.tags : "",
    creator: s.creator,
    version: b.version,
  };
}
export function normalize(scores, maps) {
  const lookup = new Map(maps.map((m) => [m.id, m]));
  return scores.slice(0, 100).flatMap((s, i) => {
    const b = s.beatmap || s,
      m = lookup.get(+(b.id || s.beatmap_id)) || feature(b, s.beatmapset);
    if (!m) return [];
    const mods = (Array.isArray(s.mods) ? s.mods : []).map(
      (x) => x.acronym || x,
    );
    const rate = mods.some((x) => ["DT", "NC"].includes(x))
      ? 1.5
      : mods.includes("HT")
        ? 0.75
        : 1;
    const acc = Number(s.accuracy ?? 0.97);
    return [
      {
        ...m,
        rate,
        mods,
        weight: Math.pow(0.985, i) * Math.max(0.5, Math.min(1, acc)),
      },
    ];
  });
}
export function rank(maps, top, choice = "both") {
  const played = new Set(top.map((t) => t.set)),
    best = new Map();
  for (const m of maps) {
    if (played.has(m.set)) continue;
    let nearest,
      loss = Infinity;
    for (const t of top) {
      // Prefer scores already played with the selected visibility setting.
      const changeHD =
        choice !== "both" && (choice === "only") !== t.mods.includes("HD");
      const d =
        (changeHD ? 0.22 : 0) +
        Math.abs(m.stars - t.stars + 0.06) * 0.63 +
        (Math.abs(m.bpm - t.bpm) * t.rate) / 105 +
        Math.abs(Math.log(m.len / t.len)) * 0.25 +
        Math.abs(m.ar - t.ar) * 0.12 +
        Math.abs(m.od - t.od) * 0.08 +
        Math.abs(m.cs - t.cs) * 0.1 +
        Math.abs(m.ratio - t.ratio) * 0.65 +
        Math.abs(m.density - t.density) * 0.085 +
        (m.style === t.style ? 0 : 0.14) +
        (1 - t.weight) * 0.43;
      if (d < loss) {
        loss = d;
        nearest = t;
      }
    }
    if (nearest && (!best.has(m.set) || best.get(m.set).loss > loss))
      best.set(m.set, {
        ...m,
        loss,
        nearest,
        suggested: recommendMods(nearest, choice),
        match: Math.round(100 * Math.exp(-loss * 0.45)),
      });
  }
  return [...best.values()].sort((a, b) => a.loss - b.loss);
}

export function recommendMods(top, choice) {
  const supported = ["HD", "HR", "EZ", "DT", "NC", "HT", "FL"];
  const mods = supported.filter((mod) => top.mods.includes(mod));
  if (mods.includes("NC") && mods.includes("DT"))
    mods.splice(mods.indexOf("DT"), 1);
  if (choice === "off") return mods.filter((mod) => mod !== "HD");
  if (choice === "only" && !mods.includes("HD")) mods.unshift("HD");
  return mods;
}
