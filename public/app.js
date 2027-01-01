import { feature, normalize, rank } from "./rank.mjs";
const $ = (q) => document.querySelector(q),
  main = $("main"),
  modal = $("dialog");
const icons = {
  feed: "M3 13h3l3-9 5 16 3-10 2 3h3",
  books: "M4 4v16M9 4v16M14 5l5 15",
  filter: "M3 7h5m4 0h9M3 17h10m4 0h4M8 5v4h4V5zM13 15v4h4v-4z",
  save: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  link: "M14 4h6v6m0-6L10 14m0-9H5q-1 0-1 1v13q0 1 1 1h13q1 0 1-1v-5",
  up: "m6 15 6-6 6 6",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12M6 18 18 6",
  music:
    "M9 17V6l11-3v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  match: "M11 3q0 8-8 9 8 1 8 9 1-8 8-9-7-1-8-9M19 2v5m-2.5-2.5h5",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  check: "m4 12 5 5L20 6",
  back: "M20 12H4m7-7-7 7 7 7",
  play: "M6 4v16l13-8z",
  pause: "M8 5v14m8-14v14",
};
const I = (k) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
document.querySelectorAll("i").forEach((e) => (e.outerHTML = I(e.dataset.i)));
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const time = (n) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
const art = (m, size = "cover@2x") =>
  "https://assets.ppy.sh/beatmaps/" + m.set + "/covers/" + size + ".jpg";
const url = (m) => "https://osu.ppy.sh/beatmapsets/" + m.set + "#osu/" + m.id;
const external = (m) =>
  `<a class="circle" aria-label="Открыть карту в osu!" title="Открыть карту в osu!" target="_blank" rel="noopener" href="${url(m)}">${I("link")}</a>`;
let timer;
function toast(s) {
  clearTimeout(timer);
  $("#toast").textContent = s;
  timer = setTimeout(() => ($("#toast").textContent = ""), 3800);
}
function show(title, html) {
  modal.innerHTML = `<div class="row"><h2>${title}</h2><button class="circle" id="close" aria-label="Закрыть">${I("close")}</button></div>${html}`;
  $("#close").onclick = () => modal.close();
  modal.showModal();
}
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    toast("Не удалось сохранить данные в браузере");
  }
};
let maps = [],
  account = {},
  top = [],
  saved = [],
  list = [],
  idx = 0,
  filters = {},
  key,
  source,
  detail = null;
const packs = new Map();
const library = () => location.hash === "#library";
function build() {
  top = normalize(account.scores || [], maps);
  source = "Топ " + account.username;
  key = "library-" + account.uid;
  saved = (read(key) || [])
    .map((id) => maps.find((m) => m.id === id))
    .filter(Boolean);
  $("#profile span").textContent = account.username || "Войти";
  refresh();
}
function filtered() {
  const { min = 0, max = 15, style = "", bpm = 0, to = 999, q = "" } = filters;
  return rank(
    maps.filter(
      (m) =>
        m.stars >= min &&
        m.stars <= max &&
        m.bpm >= bpm &&
        m.bpm <= to &&
        (!style || style === m.style) &&
        [m.artist, m.title, m.creator, m.version]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    ),
    top,
  );
}
function refresh() {
  list = filtered();
  idx = 0;
  detail = null;
  render();
}
function toggle(m) {
  const found = saved.some((x) => x.set === m.set);
  saved = found ? saved.filter((x) => x.set !== m.set) : [m, ...saved];
  write(
    key + "-extra",
    saved.map(({ nearest, loss, match, ...m }) => m),
  );
  write(
    key,
    saved.map((m) => m.id),
  );
  render();
  toast(found ? "Сет убран из библиотеки" : "Сет добавлен в библиотеку");
}
const current = () => detail || list[idx];
function render() {
  if (!account.uid) return;
  stop();
  document.body.classList.toggle("discover", !library());
  document.body.style.removeProperty("--ambience");
  $("#count").textContent = saved.length;
  for (const el of document.querySelectorAll("nav a"))
    el.classList.toggle("active", el.id === (library() ? "library" : "feed"));
  if (library() && !detail) return renderLibrary();
  if (!top.length && !detail) {
    main.innerHTML =
      '<section class="empty"><h1>Пока нет топ-скоров</h1><p>Сыграй ранкнутую карту в osu!standard. Затем войди снова, чтобы обновить результаты.</p><button id="emptyProfile">Открыть профиль</button></section>';
    $("#emptyProfile").onclick = profile;
    return;
  }
  const m = current();
  main.innerHTML = `<div class="row heading"><div><h1>${detail ? "Из библиотеки" : "Для тебя"}</h1><button class="source" id="source">${esc(source)} · ${top.length} ${top.length === 1 ? "скор" : "в топе"}</button></div>
 <button id="options">${detail ? I("back") + "К списку" : I("filter") + "Фильтры" + (Object.keys(filters).length ? " •" : "")}</button></div>`;
  if (detail) $("#source").style.display = "none";
  $("#options").onclick = detail
    ? () => {
        detail = null;
        render();
      }
    : options;
  $("#source").onclick = profile;
  if (!m) {
    main.insertAdjacentHTML(
      "beforeend",
      '<section class="empty"><h2>Нет подходящих карт</h2><button id="reset">Сбросить фильтры</button></section>',
    );
    $("#reset").onclick = reset;
    return;
  }
  const has = saved.some((x) => x.set === m.set),
    t = m.nearest;
  main.insertAdjacentHTML(
    "beforeend",
    `<article>
 <div class="cover">
 <img src="${art(m)}" width="1800" height="500" alt="" fetchpriority="high">
 <div class="row tools">${t ? `<button id="match">${I("match")}${m.match}% совпадения</button>` : "<span></span>"}
 <div class="actions"><button id="sound" class="circle" title="Превью из своего .osz" aria-label="Превью из своего .osz">${I(packs.has(m.set) ? "play" : "music")}</button>${external(m)}</div></div>
 <div class="caption"><div class="badges"><strong>★ ${m.stars.toFixed(2)}</strong><b>${esc(m.version)}</b><span>${m.style}</span></div>
 <h2>${esc(m.title)}</h2><div class="artist">${esc(m.artist)} <em>·</em> <small>маппер ${esc(m.creator)}</small></div></div>
 </div>
 <div class="bottom"><div class="stats">${[
   ["BPM", +m.bpm.toFixed(1)],
   ["Длина", time(m.len)],
   ["AR", m.ar],
   ["OD", m.od],
   ["CS", m.cs],
   ["HP", m.hp],
 ]
   .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
   .join("")}</div>
 <button id="save" class="${has ? "saved" : "primary"}">${I(has ? "check" : "save")}${has ? "В библиотеке" : "Сохранить"}</button></div></article>
 ${detail ? "" : "<aside></aside>"}`,
  );
  document.body.style.setProperty("--ambience", 'url("' + art(m) + '")');
  if (!detail) rail();
  $(".cover img").onerror = (e) => (e.target.hidden = true);
  $("#save").onclick = () => toggle(m);
  $("#sound").onclick = () => preview(m);
  $(".cover").onclick = (e) => {
    if (packs.has(m.set) && !e.target.closest("button,a")) preview(m);
  };
  if (t)
    $("#match").onclick = () =>
      show(
        "Почему эта карта?",
        `<p>Ближайший результат в топе</p><h3>${esc(t.artist)} — ${esc(t.title)} [${esc(t.version)}]</h3><p>${t.stars.toFixed(2)} ★ · ${t.bpm} BPM · ${time(t.len)} · ${t.style} · ${esc(t.mods.join("+") || "NM")}</p><p>Сравниваем базовую сложность, темп, длину, AR, OD, CS, плотность и долю кругов. Для обеих карт предполагаем одинаковые моды. Стиль определяем приблизительно.</p><p>Процент отражает сходство с картой из топа. Шанс получить PP может отличаться.</p>`,
      );
  if (!detail && list.length > 1) {
    const next = new Image();
    next.src = art(list[(idx + 1) % list.length]);
  }
}
function rail() {
  const panel = $("aside");
  if (!panel) return;
  const queue = Array.from(
    { length: Math.min(5, list.length - 1) },
    (_, i) => list[(idx + i + 1) % list.length],
  );
  panel.innerHTML = `<div class="row upcoming"><h2>Дальше</h2><div class="actions"><button id="prev" class="circle" aria-label="Предыдущая карта">${I("up")}</button><button id="next" class="circle" aria-label="Следующая карта">${I("down")}</button></div></div>
 <div class="queue">${queue.map((m, i) => `<button data-jump="${i + 1}"><img width="74" height="62" src="${art(m, "list@2x")}" alt=""><span><b>${esc(m.title)}</b><small>${esc(m.artist)}</small><span class="numbers"><strong>★ ${m.stars.toFixed(2)}</strong> · ${Math.round(m.bpm)} BPM</span></span></button>`).join("") || "<p>Попробуй расширить фильтры</p>"}</div>
 <div class="railfoot"><span>${idx + 1} <em>/</em> ${list.length}</span><span class="hint"><kbd>S</kbd> Сохранить</span></div>`;
  $("#prev").onclick = () => move(-1);
  $("#next").onclick = () => move(1);
  panel
    .querySelectorAll("[data-jump]")
    .forEach((b) => (b.onclick = () => move(+b.dataset.jump)));
}
function move(n) {
  if (library() || !list.length || modal.open) return;
  idx = (idx + n + list.length) % list.length;
  render();
  if (!filters.q && (idx % 10 === 8 || idx === list.length - 1 || n > 1))
    expand();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const dir = Math.sign(n);
    $("article").animate(
      [
        {
          opacity: 0.5,
          transform:
            "perspective(1100px) translateY(" +
            dir * 32 +
            "px) rotateX(" +
            dir * -7 +
            "deg) scale(.978)",
        },
        {
          opacity: 1,
          transform: "perspective(1100px) translateY(0) rotateX(0) scale(1)",
        },
      ],
      { duration: 390, easing: "cubic-bezier(.16,1,.3,1)" },
    );
    $(".caption").animate(
      [
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 360, easing: "ease-out" },
    );
  }
}
let last = 0,
  start;
main.addEventListener(
  "wheel",
  (e) => {
    if (
      (window.innerHeight <
        ($("article")?.getBoundingClientRect().bottom || 0) - 2 &&
        e.deltaY > 0) ||
      Math.abs(e.deltaY) < 9
    )
      return;
    const now = performance.now();
    if (now - last > 320) move(Math.sign(e.deltaY));
    last = now;
  },
  { passive: true },
);
main.ontouchstart = (e) => {
  start = e.target.closest("article") ? e.touches[0].clientY : NaN;
};
main.ontouchend = (e) => {
  const dy = start - e.changedTouches[0].clientY;
  if (Math.abs(dy) > 58) move(Math.sign(dy));
};
document.onkeydown = (e) => {
  if (modal.open || library() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (["ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    move(e.key === "ArrowDown" ? 1 : -1);
  }
  if (e.code === "KeyS" && !e.repeat && current()) toggle(current());
};
window.onhashchange = () => {
  detail = null;
  render();
};
function reset() {
  filters = {};
  modal.close();
  refresh();
}
function options() {
  show(
    "Фильтры",
    `<form><label>Поиск<input type="search" name="q" placeholder="Исполнитель, название, маппер…" value="${esc(filters.q)}"></label>
 <label>Стиль<select name="style"><option value="">Все стили</option>${["Aim", "Jumps", "Streams", "Speed", "Sliders"].map((s) => `<option ${filters.style === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
 ${[
   ["Сложность ★", "min", "max", 15],
   ["BPM", "bpm", "to", 999],
 ]
   .map(
     ([label, a, b, max]) =>
       `<div class="row"><label>${label} от<input type="number" step="any" min="0" max="${max}" name="${a}" value="${filters[a] ?? 0}"></label><label>до<input type="number" step="any" min="0" max="${max}" name="${b}" value="${filters[b] ?? max}"></label></div>`,
   )
   .join("")}
 <div class="row"><button type="button" id="reset">Сбросить</button><button class="primary">Применить</button></div></form>`,
  );
  $("#reset").onclick = reset;
  $("form").onsubmit = (e) => {
    e.preventDefault();
    filters = Object.fromEntries(new FormData(e.target));
    modal.close();
    refresh();
    if (filters.q) {
      toast("Ищем в каталоге…");
      expand(filters.q);
    } else expand();
  };
}
const folderButton = '<button id="folder">Папка Songs</button>';
function connect() {
  $("#folder").onclick = () => $("#songs").click();
  $("#attach").onclick = () => $("#files").click();
}
function profile() {
  show(
    "Профиль",
    `<p>${esc(source)} · ${top.length} результатов · osu!standard</p>
 <button id="logout">Выйти</button>
 <p>В каталоге сейчас ${maps.length.toLocaleString("ru")} сложностей. Библиотека хранится в этом браузере.</p><button id="attach">Подключить файлы .osz</button>${folderButton}`,
  );
  connect();
  if ($("#logout"))
    $("#logout").onclick = async () => {
      await fetch("/logout", { method: "POST" });
      location.reload();
    };
}
$("#profile").onclick = profile;
function renderLibrary() {
  main.innerHTML = `<div class="row heading"><h1>Библиотека</h1><div class="actions">${folderButton}<button id="attach">Добавить .osz</button><button class="primary" id="zip" ${saved.length ? "" : "disabled"}>${I("download")}Скачать ZIP</button></div></div>
 ${saved.length ? `<p>Файлы на устройстве · ${saved.filter((m) => packs.has(m.set)).length} из ${saved.length}. Для остальных карт в ZIP будут ссылки.</p>` : '<section class="empty"><h2>Пока нет сохранённых карт</h2><a href="#feed" class="btn primary">Перейти в ленту</a></section>'}
 ${saved.map((m, i) => `<section class="item"><button data-open="${i}"><img width="80" height="58" alt="" src="${art(m, "list")}" loading="lazy"><span>${esc(m.title)}<small>${esc(m.artist)} · ★ ${m.stars.toFixed(2)} · ${esc(m.version)} ${packs.has(m.set) ? " · .osz" : ""}</small></span></button>${external(m)}<button class="circle" data-remove="${i}" aria-label="Убрать из библиотеки">${I("close")}</button></section>`).join("")}`;
  connect();
  $("#zip").onclick = download;
  main.querySelectorAll("[data-open]").forEach(
    (b) =>
      (b.onclick = () => {
        detail = saved[b.dataset.open];
        render();
      }),
  );
  main.querySelectorAll("[data-remove]").forEach(
    (b) =>
      (b.onclick = () => {
        const m = saved[b.dataset.remove];
        show(
          "Убрать из библиотеки?",
          `<p>${esc(m.title)}</p><button id="remove">Убрать</button>`,
        );
        $("#remove").onclick = () => {
          modal.close();
          toggle(m);
        };
      }),
  );
}
async function download() {
  const btn = $("#zip");
  btn.disabled = true;
  btn.textContent = "Собираем…";
  try {
    const items = saved.slice(),
      files = {
        "maps.txt": fflate.strToU8(
          items
            .map(
              (m) =>
                m.artist + " — " + m.title + " [" + m.version + "]\n" + url(m),
            )
            .join("\n\n"),
        ),
      };
    let size = 0;
    for (const m of items)
      if (packs.has(m.set)) {
        const pack = packs.get(m.set);
        size += pack.size;
        if (size > 600e6)
          throw Error("Для ZIP больше 600 МБ выбери меньше файлов");
        files[m.set + ".osz"] = await packBytes(pack);
      }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([fflate.zipSync(files, { level: 0 })], {
        type: "application/zip",
      }),
    );
    a.download = "osu!step.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    toast(e.message);
  } finally {
    btn.textContent = "Скачать ZIP";
    btn.disabled = false;
  }
}
async function packBytes(pack) {
  if (pack.file) return new Uint8Array(await pack.file.arrayBuffer());
  const entries = Object.create(null);
  for (const [path, file] of pack.entries) {
    if (
      !path.split("/").some((s) => s.startsWith(".") || s === "__proto__") &&
      /\.(?:osu|osb|mp3|wav|ogg|jpg|jpeg|png|gif|mp4|avi|flv|webm|m4v|mov|bmp)$/i.test(
        path,
      )
    )
      entries[path] = new Uint8Array(await file.arrayBuffer());
  }
  return fflate.zipSync(entries, { level: 0 });
}
function metadata(txt) {
  const set = Number(txt.match(/^BeatmapSetID:[ \t]*(\d+)/im)?.[1]);
  const name = txt.match(/^AudioFilename:[ \t]*(.+)/im)?.[1].trim();
  const at =
    Math.max(0, +txt.match(/^PreviewTime:[ \t]*(-?\d+)/im)?.[1] || 0) / 1000;
  return { set, name, at };
}
$("#songs").onchange = async (e) => {
  const folders = new Map();
  for (const f of e.target.files) {
    const parts = f.webkitRelativePath.split("/");
    if (parts.length < 3) continue;
    const folder = parts[1];
    if (!folders.has(folder)) folders.set(folder, new Map());
    folders.get(folder).set(parts.slice(2).join("/"), f);
  }
  e.target.value = "";
  modal.close();
  toast("Читаем папку Songs…");
  let count = 0;
  const pending = [...folders.values()];
  async function scan() {
    while (pending.length) {
      const entries = pending.pop();
      const osu = [...entries.values()].find((f) => /\.osu$/i.test(f.name));
      if (!osu) continue;
      try {
        const { set, name, at } = metadata(await osu.slice(0, 32000).text());
        if (!set || !name) continue;
        const track = [...entries].find(
          ([path]) => path.toLowerCase() === name.toLowerCase(),
        )?.[1];
        if (!track) continue;
        const size = [...entries.values()].reduce((s, f) => s + f.size, 0);
        packs.set(set, { entries, track, name, at, size });
        count++;
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: 6 }, scan));
  render();
  toast("Подключено сетов · " + count);
};
let audio, audioTimer;
function stop() {
  clearTimeout(audioTimer);
  if (audio) {
    audio.pause();
    URL.revokeObjectURL(audio.src);
    audio = null;
    if ($("#sound")) $("#sound").innerHTML = I("play");
  }
}
async function preview(m) {
  if (audio) return stop();
  const p = packs.get(m.set);
  if (!p) {
    show(
      "Превью карты",
      `<p>Выбери свой файл .osz для «${esc(m.title)}». Музыка останется на устройстве. После закрытия вкладки файлы нужно подключить заново.</p><button class="primary" id="attach">Выбрать .osz</button>${folderButton}`,
    );
    connect();
    return;
  }
  try {
    const bytes =
      p.track ||
      fflate.unzipSync(await packBytes(p), {
        filter: (f) => f.name === p.name && f.originalSize < 60e6,
      })[p.name];
    if (!bytes) throw Error();
    if (m !== current() || audio) return;
    const a = (audio = new Audio(
      URL.createObjectURL(p.track || new Blob([bytes])),
    ));
    a.onloadedmetadata = () => {
      if (audio === a) a.currentTime = p.at < a.duration ? p.at : 0;
    };
    a.onended = stop;
    a.play()
      .then(() => {
        if (audio === a) {
          $("#sound").innerHTML = I("pause");
          audioTimer = setTimeout(stop, 12000);
        }
      })
      .catch(() => {
        if (audio === a) {
          stop();
          toast("Не удалось воспроизвести аудио");
        }
      });
  } catch {
    toast("Аудиофайл не найден");
  }
}
$("#files").onchange = async (e) => {
  let n = 0;
  for (const file of e.target.files)
    try {
      if (file.size > 150e6) continue;
      const bytes = new Uint8Array(await file.arrayBuffer());
      let name,
        at = 0,
        set,
        budget = 12e6;
      const files = fflate.unzipSync(bytes, {
        filter: (f) => /\.osu$/i.test(f.name) && (budget -= f.originalSize) > 0,
      });
      for (const data of Object.values(files)) {
        const txt = fflate.strFromU8(data);
        ({ set, name, at } = metadata(txt));
        if (set && name) break;
      }
      if (set && name) {
        packs.set(set, { file, size: file.size, name, at });
        n++;
      }
    } catch {}
  e.target.value = "";
  modal.close();
  render();
  toast("Подключено сетов · " + n);
};
let offset = 600,
  more = true,
  queue = Promise.resolve(),
  lastRequest = 0;
const unpack = (sets) =>
  sets.flatMap((s) => s.maps.map((b) => feature(b, s))).filter(Boolean);
function expand(q = "") {
  queue = queue.then(async () => {
    if (!q && !more) return;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, lastRequest + 1100 - Date.now())),
    );
    if (q && filters.q !== q) return;
    lastRequest = Date.now();
    try {
      const r = await fetch(
        "/catalog?" + new URLSearchParams({ offset: q ? 0 : offset, q }),
      );
      if (!r.ok) throw Error();
      const data = await r.json(),
        seen = new Set(maps.map((m) => m.id));
      maps.push(...unpack(data.sets).filter((m) => !seen.has(m.id)));
      if (!q) {
        offset += 100;
        more = data.more;
      }
      if (q && filters.q === q) {
        toast("Поиск завершён");
        if (!library()) refresh();
        else list = filtered();
        return;
      }
      const old = list.slice(0, idx + 1),
        sets = new Set(old.map((m) => m.set)),
        before = idx;
      if (!filters.q) {
        const fresh = filtered().filter((m) => !sets.has(m.set));
        list = old.concat(fresh);
        idx = before;
        if (!old.length && list.length && !library()) render();
        if (!library() && list.length) rail();
      }
    } catch {
      if (q) toast("Каталог недоступен. Поиск по загруженным картам");
    }
  });
}
async function init() {
  const p = await fetch("/profile").then((r) => r.json());
  account = p;
  if (!p.uid) {
    landing();
    return;
  }
  document.body.classList.remove("guest");
  const sets = await fetch("/maps.json").then((r) => r.json());
  maps = unpack(sets);
  for (const m of read("library-" + (p.uid || "local") + "-extra") || [])
    if (!maps.some((x) => x.id === m.id) && Number.isSafeInteger(m.set))
      maps.push(m);
  build();
  if (location.search.includes("error=auth")) {
    toast("Вход не удался. Проверь настройки osu!");
    history.replaceState(null, "", "/");
  }
  if (top.length) setTimeout(() => expand(), 1600);
}
init().catch(
  () => (main.textContent = "Не удалось загрузить каталог. Обнови страницу."),
);

function landing() {
  document.body.className = "guest";
  $(".brand").href = "/";
  main.innerHTML = `<canvas aria-hidden="true"></canvas>
  <div class="intro">
  <h1>Карты в твоём ритме</h1>
  <p>osu!step найдёт карты osu! по твоим лучшим скорам. <br>Учтём темп, сложность и стиль игры.</p>
  <div class="entry"><a class="signin" href="/login">Войти через osu! <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>
  <button id="about">Как это работает?</button></div></div>
  <button id="motion" class="circle" aria-label="Остановить анимацию"></button>`;
  $("#about").onclick = () =>
    show(
      "Как работает osu!step",
      `<p>После входа через osu! мы получаем до 100 твоих лучших результатов в osu!standard.</p><p>Сравниваем карты по звёздам, BPM, длине, плотности объектов, AR, OD и CS. Для каждой рекомендации можно посмотреть ближайшую карту из твоего топа.</p><p>Листай карты и сохраняй понравившиеся в библиотеку этого браузера.</p>`,
    );
  if (location.search.includes("error=")) {
    show(
      "Не удалось войти",
      location.search.includes("setup")
        ? "<p>Укажи Client ID и Client Secret приложения osu! в локальном файле .env, затем повтори вход.</p>"
        : "<p>Проверь, разрешён ли доступ на osu! и совпадает ли Callback URL с http://127.0.0.1:4173/callback. Затем повтори вход.</p>",
    );
    history.replaceState(null, "", "/");
  }
  ascii();
}

// Static glyphs are rasterized on resize. Only the moving trail is redrawn.
function ascii() {
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d"),
    base = document.createElement("canvas"),
    g = base.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let w,
    h,
    pixel,
    step,
    paused = reduce.matches,
    frame = 0,
    last,
    points = [];
  const hash = (x, y) => {
    const a = Math.sin(x * 12.98 + y * 78.23) * 43758;
    return a - Math.floor(a);
  };
  const chars = "..:;=+*x#%@";
  function resize() {
    w = innerWidth;
    h = innerHeight;
    pixel = Math.min(devicePixelRatio, 2);
    step = w < 650 ? 7 : 9;
    for (const c of [canvas, base]) {
      c.width = w * pixel;
      c.height = h * pixel;
    }
    g.scale(pixel, pixel);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold " + (step + 1) + "px monospace";
    const mobile = w < 680;
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const u = x / w,
          v = y / h,
          r = hash(x, y);
        const wave =
          0.82 +
          0.098 * Math.sin(u * 6.4 - 1.6) +
          0.05 * Math.sin(u * 11 + 1.5);
        const z = v - wave + 0.026 * Math.sin(16 * u + v * 15);
        const ridge = Math.sin(58 * z + 6 * Math.cos(6 * u + z * 4));
        const body = Math.exp(
          -Math.pow(z / (0.11 + 0.06 * Math.cos(10 * u)), 2),
        );
        const mist = 0.28 * Math.exp(-Math.pow((z - 0.13) / 0.24, 2));
        const d = (body * (0.59 + 0.24 * ridge) + mist) * (0.52 + 0.65 * r);
        if (d < 0.055 || v < 0.51) continue;
        g.fillStyle =
          u + 0.13 * ridge > 0.68
            ? "#9663fa"
            : u + 0.12 * ridge < 0.24
              ? "#fe7096"
              : "#fa3987";
        g.globalAlpha = Math.min(0.99, d * 1.3);
        g.fillText(chars[Math.min(chars.length - 1, Math.floor(d * 10))], x, y);
      }
    g.globalAlpha = 1;
    const rad = Math.min(mobile ? 24 : 44, w * 0.037 + 9, h * 0.054);
    function circle(x, y, n, color) {
      g.save();
      g.translate(w * x, h * y);
      for (const [size, alpha] of [
        [1.38, 0.45],
        [1, 1],
        [0.89, 1],
      ]) {
        g.beginPath();
        g.arc(0, 0, rad * size, 0, Math.PI * 2);
        g.globalAlpha = alpha;
        g.strokeStyle = color;
        g.lineWidth = size === 1 ? 2 : 1;
        g.stroke();
        if (size === 1) {
          g.fillStyle = "#fff";
          g.fill();
        }
        if (size === 0.89) {
          g.fillStyle = color;
          g.fill();
        }
      }
      g.fillStyle = "#fff";
      g.font = "500 " + rad + "px -apple-system, sans-serif";
      g.fillText(n, 0, 1);
      g.restore();
    }
    circle(0.13, 0.695, "1", "#ff639c");
    circle(0.43, 0.84, "2", "#ee519c");
    circle(0.82, 0.66, "3", "#a475f4");
    paint();
  }
  function paint() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
  }
  function tick(t) {
    frame = 0;
    paint();
    if (paused) return;
    ctx.scale(pixel, pixel);
    ctx.textAlign = "center";
    ctx.font = "bold " + (step + 3) + "px monospace";
    points = points.filter((p) => t - p.t < 770);
    for (const p of points) {
      const age = Math.max(0, (t - p.t) / 770);
      ctx.fillStyle = p.r > 0.68 ? "#8351f9" : "#ff247f";
      ctx.globalAlpha = (1 - age) ** 1.5;
      ctx.fillText(
        chars[Math.floor((1 - age) * 8 + p.r * 2)],
        p.x,
        p.y - age * age * 32,
      );
    }
    if (points.length) frame = requestAnimationFrame(tick);
  }
  function trail(e) {
    if (paused || modal.open) return;
    const x = e.clientX,
      y = e.clientY,
      t = performance.now();
    if (!last || t - last.t > 120) last = { x, y, t };
    const n = Math.max(
      1,
      Math.min(50, Math.ceil(Math.hypot(last.x - x, last.y - y) / step)),
    );
    for (let i = 1; i <= n; i++)
      for (let j = 0; j < 5; j++) {
        const snap = (v) =>
          step * Math.round((v + (Math.random() - 0.5) * step * 4) / step);
        points.push({
          x: snap(last.x + ((x - last.x) * i) / n),
          y: snap(last.y + ((y - last.y) * i) / n),
          t,
          r: Math.random(),
        });
      }
    points = points.slice(-650);
    last = { x, y, t };
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function motion() {
    const b = $("#motion");
    b.innerHTML = I(paused ? "play" : "pause");
    b.setAttribute(
      "aria-label",
      paused ? "Включить след курсора" : "Отключить след курсора",
    );
    points = [];
    paint();
  }
  $("#motion").onclick = () => {
    paused = !paused;
    motion();
  };
  reduce.onchange = () => {
    paused = reduce.matches;
    motion();
  };
  window.addEventListener("pointermove", trail, { passive: true });
  window.addEventListener("resize", resize);
  resize();
  motion();
}
