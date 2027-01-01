const cache = new Map();
let last = 0;
export async function catalog(params) {
  const offset = Number(params.get("offset") || 0),
    query = (params.get("q") || "").trim().slice(0, 100);
  if (!Number.isSafeInteger(offset) || offset < 0) throw Error("offset");
  const key = JSON.stringify([offset, query]);
  if (cache.has(key)) return cache.get(key);
  if (Date.now() - last < 900) throw Error("rate");
  last = Date.now();
  const url = new URL("https://catboy.best/api/v2/search");
  url.search = new URLSearchParams({
    status: 1,
    mode: 0,
    sort: "played",
    limit: 100,
    offset,
    ...(query ? { query } : {}),
  });
  const r = await fetch(url, {
    headers: {
      "User-Agent": "osu!step/1.0 (local osu beatmap recommendations)",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error("catalog " + r.status);
  const data = await r.json();
  const page = {
    more: data.length === 100,
    sets: data
      .filter((s) => !s.nsfw && s.status === "ranked")
      .map(({ id, artist, title, creator, tags, beatmaps }) => ({
        id,
        artist,
        title,
        creator,
        tags,
        maps: beatmaps
          .filter(
            (b) => b.mode === "osu" && !b.convert && b.status === "ranked",
          )
          .map((b) =>
            Object.fromEntries(
              "id bpm version difficulty_rating ar cs accuracy drain total_length count_circles count_sliders hit_length"
                .split(" ")
                .map((k) => [k, b[k]]),
            ),
          ),
      })),
  };
  if (cache.size >= 80) cache.delete(cache.keys().next().value);
  cache.set(key, page);
  return page;
}
