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
let hd = null;
const choices = { both: "С HD и без", off: "Только без HD", only: "Только HD" };
const names = {
  HD: "Hidden",
  DT: "Double Time",
  NC: "Nightcore",
  HR: "Hard Rock",
  EZ: "Easy",
  FL: "Flashlight",
  HT: "Half Time",
};
const modLabel = (m) => m.suggested?.join("+") || "NM";
function selectHD() {
  main.innerHTML = `<section class="choice"><h1>Играть с Hidden?</h1>
 <p>HD скрывает объекты перед нажатием. Выбор можно изменить в ленте.</p>
 <div>${Object.entries(choices)
   .map(
     ([k, label]) =>
       `<button data-mode="${k}"><strong>${label}</strong><span>${{ both: "Как в твоих топ-скорах", off: "Оставить объекты видимыми", only: "Добавлять HD к каждой карте" }[k]}</span></button>`,
   )
   .join("")}</div></section>`;
  main.querySelectorAll("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        hd = b.dataset.mode;
        refresh();
      }),
  );
}
function mapInfo(m) {
  const mods = m.suggested || [];
  const rate = mods.some((x) => x === "DT" || x === "NC")
    ? 1.5
    : mods.includes("HT")
      ? 0.75
      : 1;
  const tags = [
    ...new Set([
      m.style,
      m.len <= 100 ? "Короткая" : m.len >= 240 ? "Длинная" : "Средняя длина",
      Math.round(m.ratio * 100) + "% кругов",
      m.density.toFixed(1) + " об/с",
      ...String(m.tags || "")
        .split(/\s+/)
        .filter(
          (t) =>
            /^(anime|rock|electronic|j-pop|pop|j-rock|metal|instrumental|vocaloid|k-pop|hardcore|nightcore|speed|tech|streams|bursts|aim|jumps|dnb|drumstep|dance|trance|remix|piano|japanese|english|russian|korean|opening|ending|soundtrack|touhou|eurobeat|dubstep|edm)$/i.test(
              t,
            ) && t.toLowerCase() !== m.style.toLowerCase(),
        ),
    ]),
  ].slice(0, 8);
  return `<section class="mapinfo">
 <div class="recommend"><div><small>Рекомендуемые моды</small><div class="modline"><strong>${esc(modLabel(m))}</strong> <span>${mods.length ? mods.map((x) => esc(names[x])).join(" + ") : "Без модов"}</span></div></div>
 ${rate !== 1 ? `<div class="speed"><small>С модами</small><b>${+(m.bpm * rate).toFixed(1)} BPM · ${time(Math.round(m.len / rate))}</b></div>` : ""}</div>
 <div class="taglist">${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
 <div id="pp" aria-live="polite">Рассчитываем PP…</div>
 </section>`;
}
function build() {
  top = normalize(account.scores || [], maps);
  source = "Топ " + account.username;
  key = "library-" + account.uid;
  const stored = new Map(
    (read(key + "-extra") || []).map((m) => [m.id, m.suggested]),
  );
  saved = (read(key) || [])
    .map((id) => maps.find((m) => m.id === id))
    .filter(Boolean)
    .map((m) => ({ ...m, suggested: stored.get(m.id) || [] }));
  $("#profile span").textContent = account.username || "Войти";
  refresh();
}
function filtered() {
  if (!hd) return [];
  const { min = 0, max = 15, style = "", bpm = 0, to = 999, q = "" } = filters;
  return rank(
    maps.filter(
      (m) =>
        m.stars >= min &&
        m.stars <= max &&
        m.bpm >= bpm &&
        m.bpm <= to &&
        (!style || style === m.style) &&
        [m.artist, m.title, m.creator, m.version, m.tags]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    ),
    top,
    hd,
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
  clearTimeout(ppTimer);
  ppRequest?.abort();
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
  if (!hd && !detail) return selectHD();
  const m = current();
  main.innerHTML = `<div class="row heading"><div><h1>${detail ? "Из библиотеки" : "Для тебя"}</h1><button class="source" id="source">${esc(source)} · ${top.length} ${top.length === 1 ? "скор" : "в топе"}</button></div>
 <div class="actions">${detail ? "" : `<button id="hd">${choices[hd]}</button>`}<button id="options">${detail ? I("back") + "К списку" : I("filter") + "Фильтры" + (Object.keys(filters).length ? " •" : "")}</button></div></div>`;
  if ($("#hd"))
    $("#hd").onclick = () => {
      hd = null;
      refresh();
    };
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
 <div class="actions">${external(m)}</div></div>
 <div class="caption"><div class="badges"><strong>★ ${m.stars.toFixed(2)} NM</strong><b>${esc(m.version)}</b></div>
 <h2>${esc(m.title)}</h2><div class="artist">${esc(m.artist)} <em>·</em> <small>маппер ${esc(m.creator)}</small></div></div>
 </div>
 ${mapInfo(m)}<div class="baseinfo">Базовые параметры</div>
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
  loadPP(m);
  if (!detail) rail();
  $(".cover img").onerror = (e) => (e.target.hidden = true);
  $("#save").onclick = () => toggle(m);

  $(".cover").onclick = (e) => {
    if (packs.has(m.set) && !e.target.closest("button,a")) preview(m);
  };
  if (t)
    $("#match").onclick = () =>
      show(
        "Почему эта карта?",
        `<p>Ближайший результат в топе</p><h3>${esc(t.artist)} — ${esc(t.title)} [${esc(t.version)}]</h3><p>${t.stars.toFixed(2)} ★ · ${t.bpm} BPM · ${time(t.len)} · ${t.style} · ${esc(t.mods.join("+") || "NM")}</p><p>Сравниваем базовую сложность, темп, длину, AR, OD, CS, плотность и долю кругов. Рекомендуем ${esc(modLabel(m))} по ближайшему скору с учётом выбора HD. Звёзды указаны без модов. Стиль определяем приблизительно.</p><p>Процент отражает сходство с картой из топа. Шанс получить PP может отличаться.</p>`,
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
 <div class="queue">${queue.map((m, i) => `<button data-jump="${i + 1}"><img width="74" height="62" src="${art(m, "list@2x")}" alt=""><span><b>${esc(m.title)}</b><small>${esc(m.artist)}</small><span class="numbers"><strong>★ ${m.stars.toFixed(2)}</strong> · ${Math.round(m.bpm)} BPM · ${esc(modLabel(m))}</span></span></button>`).join("") || "<p>Попробуй расширить фильтры</p>"}</div>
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
 ${saved.map((m, i) => `<section class="item"><button data-open="${i}"><img width="80" height="58" alt="" src="${art(m, "list")}" loading="lazy"><span>${esc(m.title)}<small>${esc(m.artist)} · ★ ${m.stars.toFixed(2)} · ${esc(m.version)} · ${esc(modLabel(m))} ${packs.has(m.set) ? " · .osz" : ""}</small></span></button>${external(m)}<button class="circle" data-remove="${i}" aria-label="Убрать из библиотеки">${I("close")}</button></section>`).join("")}`;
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
      if (hd && !filters.q) {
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
  <h1>Усовершенствованный поиск карт</h1>
  <p>osu!step найдёт карты osu! по твоим лучшим скорам.</p>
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
        : `<p>Проверь, разрешён ли доступ на osu! и совпадает ли Callback URL с ${location.origin}/callback. Затем повтори вход.</p>`,
    );
    history.replaceState(null, "", "/");
  }
  atmosphere();
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let still = reduced.matches;
function atmosphere() {
  const c = $(".guest main canvas"),
    g = c.getContext("2d", { alpha: false });
  let w,
    h,
    frame,
    last = 0,
    phase = 0;
  function resize() {
    const scale = Math.min(devicePixelRatio, 1.5, 2200 / innerWidth);
    w = c.width = Math.round(innerWidth * scale);
    h = c.height = Math.round(innerHeight * scale);
    paint();
  }
  function paint() {
    const t = phase;
    const sky = g.createLinearGradient(w * 0.15, 0, w * 0.8, h);
    sky.addColorStop(0, "#94aec3");
    sky.addColorStop(0.48, "#bab9c9");
    sky.addColorStop(1, "#a09dbc");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    function bloom(x, y, rx, ry, rgb) {
      g.save();
      g.translate(w * x, h * y);
      g.scale(w * rx, h * ry);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, "rgba(" + rgb + ",.85)");
      grad.addColorStop(1, "rgba(" + rgb + ",0)");
      g.fillStyle = grad;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    bloom(0.8 + 0.15 * Math.sin(t * 0.6), 0.2, 0.6, 0.77, "217,175,185");
    bloom(0.26, 0.26 + 0.1 * Math.sin(t), 0.57, 0.58, "174,202,206");
    bloom(0.5, 0.4, 0.46, 0.49, "202,201,211");
    // Fine, drifting contour lines share a continuous curved envelope.
    function silk(layer) {
      const upper = layer === 2;
      const count = upper ? 54 : 100;
      for (let j = 0; j < count; j++) {
        const f = j / count,
          a = t * 0.66 + layer * 2.35;
        const left = upper
          ? -0.18 + f * 0.42
          : 0.48 + layer * 0.21 + f * 0.46 + 0.085 * Math.cos(a);
        const right = upper
          ? 0.2 - f * 0.38
          : 0.5 - layer * 0.17 + f * 0.61 + 0.09 * Math.sin(a);
        const mid = upper ? 0.05 : 1.04;
        g.beginPath();
        g.moveTo(-0.04 * w, left * h);
        g.bezierCurveTo(
          w * (0.27 + 0.14 * Math.sin(a)),
          h * (mid + 0.24 * Math.cos(f * 3 + a * 0.7)),
          w * (0.66 + 0.16 * Math.cos(a * 0.7)),
          h * (mid - 0.23 * Math.sin(a + f * 3)),
          w * 1.04,
          h * right,
        );
        const intensity = Math.pow(Math.sin(Math.PI * f), 1.2);
        g.lineWidth = Math.max(1, h / 900);
        g.strokeStyle =
          "rgba(236,238,251," + intensity * (upper ? 0.12 : 0.235) + ")";
        g.stroke();
      }
    }
    silk(2);
    bloom(0.26 + 0.17 * Math.sin(t * 0.59), 0.96, 0.6, 0.37, "121,140,175");
    bloom(0.72, 0.86 + 0.13 * Math.cos(t * 0.8), 0.42, 0.34, "205,160,184");
    silk(0);
    silk(1);
  }
  function loop(now) {
    if (now - last > 40) {
      phase += Math.min(60, now - last) * 0.00044;
      last = now;
      paint();
    }
    if (!still) frame = requestAnimationFrame(loop);
  }
  function sync() {
    cancelAnimationFrame(frame);
    const b = $("#motion");
    b.innerHTML = I(still ? "play" : "pause");
    b.setAttribute(
      "aria-label",
      still ? "Включить анимацию" : "Остановить анимацию",
    );
    if (!still) frame = requestAnimationFrame(loop);
  }
  $("#motion").onclick = () => {
    still = !still;
    sync();
  };
  reduced.addEventListener("change", () => {
    still = reduced.matches;
    sync();
  });
  window.addEventListener("resize", resize);
  resize();
  sync();
}
function setupCursor() {
  const pointer = document.createElement("div");
  pointer.className = "pointer";
  pointer.setAttribute("aria-hidden", "true");
  const dots = Array.from({ length: 36 }, () =>
    pointer.appendChild(document.createElement("i")),
  );
  const head = pointer.appendChild(document.createElement("b"));
  document.body.append(pointer);
  let positions = [],
    frame = 0,
    last;
  function hide() {
    pointer.hidden = true;
    positions = [];
    last = null;
    document.documentElement.classList.remove("aim");
    head.classList.remove("pressed");
  }
  function draw(now) {
    frame = 0;
    positions = positions.filter((p) => now - p.t < 145);
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i],
        p = positions[positions.length - i - 1];
      if (!p) {
        d.style.opacity = 0;
        continue;
      }
      const strength =
        Math.max(0, Math.min(1, 1 - (now - p.t) / 145)) * (1 - i / dots.length);
      d.style.transform =
        "translate3d(" +
        p.x +
        "px," +
        p.y +
        "px,0) scale(" +
        (0.45 + strength * 0.6) +
        ")";
      d.style.opacity = strength * 0.64;
    }
    if (positions.length) frame = requestAnimationFrame(draw);
  }
  function update(e) {
    if (
      e.pointerType !== "mouse" ||
      e.target.closest?.("input,select,textarea") ||
      e.clientX >= document.documentElement.clientWidth
    )
      return hide();
    if (pointer.parentNode !== (modal.open ? modal : document.body))
      (modal.open ? modal : document.body).append(pointer);
    const x = e.clientX,
      y = e.clientY,
      t = performance.now();
    pointer.hidden = false;
    document.documentElement.classList.add("aim");
    head.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    if (last && !still && t - last.t < 95) {
      const dist = Math.hypot(x - last.x, y - last.y),
        n = Math.min(dots.length, Math.ceil(dist / 4));
      for (let i = 0; i < n; i++)
        positions.push({
          x: last.x + ((x - last.x) * i) / n,
          y: last.y + ((y - last.y) * i) / n,
          t: last.t + ((t - last.t) * i) / n,
        });
      positions = positions.slice(-dots.length);
      if (!frame) frame = requestAnimationFrame(draw);
    }
    last = { x, y, t };
  }
  hide();
  window.addEventListener("pointermove", update, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    update(e);
    head.classList.add("pressed");
  });
  window.addEventListener("pointerup", () => head.classList.remove("pressed"));
  window.addEventListener("blur", hide);
  document.documentElement.addEventListener("pointerleave", hide);
  modal.addEventListener("close", hide);
}
setupCursor();

let ppTimer, ppRequest;
async function getPP(m, custom = {}, signal) {
  const r = await fetch(
    "/pp?" +
      new URLSearchParams({
        id: m.id,
        mods: (m.suggested || []).join(""),
        ...custom,
      }),
    { signal },
  );
  if (!r.ok)
    throw Error(
      r.status === 422
        ? "Проверь точность, комбо и промахи."
        : "Расчёт недоступен. Повтори позже.",
    );
  return r.json();
}
function loadPP(m) {
  const box = $("#pp");
  ppRequest = new AbortController();
  const signal = ppRequest.signal;
  ppTimer = setTimeout(async () => {
    try {
      const info = await getPP(m, {}, signal);
      if (!box.isConnected) return;
      box.innerHTML = `<div class="row"><b>FC · ${info.maxCombo}× · ★ ${info.stars.toFixed(2)} ${esc(modLabel(m))}</b><button id="calc">Калькулятор</button></div><div class="ppgrid">${info.fc.map((pp, i) => `<div><small>${[95, 98, 99, 100][i]}%</small><strong>${Math.round(pp)} pp</strong></div>`).join("")}</div>`;
      $("#calc").onclick = () => calculator(m, info);
    } catch (e) {
      if (signal.aborted || !box.isConnected) return;
      box.innerHTML =
        '<div class="row">Не удалось рассчитать PP<button id="retry">Повторить</button></div>';
      $("#retry").onclick = () => {
        box.textContent = "Рассчитываем PP…";
        loadPP(m);
      };
    }
  }, 220);
}
function calculator(m, info) {
  show(
    "Калькулятор PP",
    `<p>${esc(m.title)} · ${esc(modLabel(m))} · ★ ${info.stars.toFixed(2)}</p>
 <form id="simulation">
 <label>Точность, %<input type="number" step="0.01" required min="0" max="100" name="acc" value="99"></label>
 <div class="row"><label>Комбо из ${info.maxCombo}<input type="number" min="1" max="${info.maxCombo}" step="1" name="combo" required value="${info.maxCombo}"></label>
 <label>Промахи<input type="number" min="0" step="1" max="${info.objects - 1}" name="misses" required value="0"></label></div>
 <label>Клиент<select name="client"><option value="stable">osu!stable</option><option value="lazer">osu!lazer</option></select></label>
 <div class="row"><output aria-live="polite">≈ ${info.pp} pp</output><button class="primary">Рассчитать</button></div></form>
 <p>Оценка за один скор по rosu-pp. Итог зависит от распределения попаданий и ошибок на слайдерах.</p>`,
  );
  const form = $("#simulation"),
    out = $("output");
  form.oninput = () => {
    out.textContent = "—";
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const misses = Number(values.misses);
    if (+values.combo > info.maxCombo - misses) {
      out.textContent = "Уменьши комбо при промахах";
      return;
    }
    if (+values.acc > 100 * (1 - misses / info.objects) + 1e-8) {
      out.textContent = "Точность слишком высока для такого числа промахов";
      return;
    }
    out.textContent = "Считаем…";
    try {
      const result = await getPP(m, values);
      if (out.textContent === "Считаем…")
        out.textContent = "≈ " + result.pp + " pp";
    } catch (err) {
      out.textContent = err.message;
    }
  };
}
