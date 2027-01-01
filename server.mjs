import { estimate } from "./performance.mjs";
import { catalog } from "./catalog.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
const PORT = process.env.PORT || 4173;
async function credentials() {
  let env = {};
  try {
    env = parseEnv(await readFile(new URL(".env", import.meta.url), "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const client_id = env.OSU_CLIENT_ID || process.env.OSU_CLIENT_ID;
  const client_secret = env.OSU_CLIENT_SECRET || process.env.OSU_CLIENT_SECRET;
  return { client_id, client_secret, enabled: !!(client_id && client_secret) };
}
const hosted = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const origin = hosted ? new URL(hosted).origin : "http://127.0.0.1:" + PORT,
  redirect_uri = origin + "/callback";
if (hosted && !origin.startsWith("https://")) throw Error("HTTPS required");
const sessions = new Map();
const id = () => randomBytes(32).toString("hex");
setInterval(() => {
  for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k);
}, 60000).unref();
async function api(path, token) {
  const r = await fetch("https://osu.ppy.sh/" + path, {
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: "application/json",
      "User-Agent": "osu!step/1.0",
      Authorization: "Bearer " + token,
    },
  });
  if (!r.ok) throw Error("osu API " + r.status);
  return r.json();
}
export const server = http.createServer(async (req, res) => {
  if (req.url === "/healthz") return res.end("ok");
  let url;
  try {
    url = new URL(req.url, origin);
  } catch {
    return res.writeHead(400).end();
  }
  const path = url.pathname;
  if (req.headers.host !== new URL(origin).host || url.origin !== origin)
    return res.writeHead(403).end();
  const sid = req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1],
    session = sessions.get(sid);
  const cookie = (v) =>
    res.setHeader(
      "Set-Cookie",
      "sid=" +
        v +
        "; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800" +
        (hosted ? "; Secure" : ""),
    );
  const go = (to) => res.writeHead(302, { Location: to }).end();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://assets.ppy.sh; media-src blob:; frame-ancestors 'none'; base-uri 'none'",
  );
  try {
    const { enabled, client_id, client_secret } = [
      "/login",
      "/callback",
      "/profile",
    ].includes(path)
      ? await credentials()
      : {};
    if (path === "/login" && !enabled) return go("/?error=setup");
    if (path === "/login" && enabled) {
      const k = id(),
        state = id();
      sessions.set(k, { state, until: Date.now() + 600000 });
      cookie(k);
      return go(
        "https://osu.ppy.sh/oauth/authorize?" +
          new URLSearchParams({
            client_id,
            redirect_uri,
            response_type: "code",
            scope: "identify public",
            state,
          }),
      );
    }
    if (path === "/callback" && enabled) {
      if (
        !session?.state ||
        session.until < Date.now() ||
        session.state !== url.searchParams.get("state") ||
        !url.searchParams.has("code")
      )
        return go("/?error=auth");
      sessions.delete(sid);
      const r = await fetch("https://osu.ppy.sh/oauth/token", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new URLSearchParams({
          client_id,
          client_secret,
          redirect_uri,
          grant_type: "authorization_code",
          code: url.searchParams.get("code"),
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw Error("token " + r.status);
      const { access_token: t } = await r.json(),
        { username, id: uid } = await api("api/v2/me/osu", t);
      const scores = await api(
        "api/v2/users/" + uid + "/scores/best?mode=osu&limit=100",
        t,
      );
      const k = id();
      sessions.set(k, { username, uid, scores, until: Date.now() + 28800000 });
      cookie(k);
      return go("/");
    }
    if (
      path === "/logout" &&
      req.method === "POST" &&
      req.headers.origin === origin
    ) {
      sessions.delete(sid);
      cookie("");
      return res.end();
    }
    if (
      hosted &&
      ["/catalog", "/pp"].includes(path) &&
      (!session?.uid || session.until <= Date.now())
    )
      return res.writeHead(401).end();
    if (path === "/pp") {
      try {
        const data = await estimate(url.searchParams);
        return res
          .writeHead(data ? 200 : 422, { "Content-Type": "application/json" })
          .end(JSON.stringify(data));
      } catch {
        return res.writeHead(503).end();
      }
    }
    if (path === "/catalog") {
      try {
        const data = await catalog(url.searchParams);
        return res
          .writeHead(200, { "Content-Type": "application/json" })
          .end(JSON.stringify(data));
      } catch {
        return res.writeHead(503).end();
      }
    }
    if (path === "/profile")
      return res.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          enabled,
          ...(session?.uid && session.until > Date.now() ? session : {}),
        }),
      );
    const file = path === "/" ? "index.html" : path.slice(1);
    if (
      ![
        "index.html",
        "app.js",
        "style.css",
        "maps.json",
        "fflate.js",
        "rank.mjs",
      ].includes(file)
    )
      return res.writeHead(404).end();
    const data = await readFile(new URL("./public/" + file, import.meta.url));
    res.setHeader(
      "Content-Type",
      ({ html: "text/html", css: "text/css", json: "application/json" }[
        file.split(".").pop()
      ] || "text/javascript") + "; charset=utf-8",
    );
    res.end(data);
  } catch (e) {
    console.error(e.message);
    if (path === "/callback") return go("/?error=auth");
    res.writeHead(500).end();
  }
});
server.listen(+PORT, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log(origin),
);
