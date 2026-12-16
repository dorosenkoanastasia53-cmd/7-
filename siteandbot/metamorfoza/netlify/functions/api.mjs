// API адмін-панелі «Метаморфози» (Netlify Function, сховище — Netlify Blobs).
//
// Змінні оточення в Netlify (Site settings → Environment variables):
//   ADMIN_LOGIN, ADMIN_PASSWORD — вхід супер-адміна (створює облікові записи фахівців)
//   AUTH_SECRET                 — довгий випадковий рядок для підпису сесій
//
// Хто що бачить:
//   усі (без входу)   — лише вільні вікна фахівців (для сайту)
//   фахівець          — свої вільні години, усі кабінети (зайнято: імʼя / «Орендар»),
//                       свої консультації, пакети, статистику
//   супер-адмін       — усе, плюс користувачі, кабінети, ціни, орендарі

import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

// ---------- сховище: Netlify Blobs на сайті, папка на диску — для локальної перевірки
const LOCAL_LOCKS = {};
async function openStore() {
  if (process.env.LOCAL_STORE_DIR) {
    const dir = process.env.LOCAL_STORE_DIR;
    await fs.mkdir(dir, { recursive: true });
    const file = (k) => path.join(dir, k.replace(/[^\w.-]/g, "_") + ".json");
    const get = async (k) => { try { return JSON.parse(await fs.readFile(file(k), "utf8")); } catch { return null; } };
    const set = async (k, v) => fs.writeFile(file(k), JSON.stringify(v));
    // атомарна зміна в межах процесу (для локальної перевірки)
    const update = (k, fn) => (LOCAL_LOCKS[k] = (LOCAL_LOCKS[k] || Promise.resolve()).catch(() => {}).then(async () => { const v = fn(await get(k)); if (v !== undefined) await set(k, v); }));
    return { get, set, update };
  }
  const { getStore } = await import("@netlify/blobs");
  const store = getStore({ name: "metamorfoza", consistency: "strong" });
  // атомарна зміна: читаємо з ETag і пишемо лише якщо ніхто не змінив запис між читанням і записом; інакше повторюємо.
  // fn(поточне значення) повертає нове значення або undefined (нічого не писати).
  async function update(k, fn) {
    for (let i = 0; i < 12; i++) {
      const cur = await store.getWithMetadata(k, { type: "json" });
      const v = fn(cur ? cur.data : null);
      if (v === undefined) return;
      // немає мітки версії (не повинно траплятися) — пишемо як раніше, щоб бронювання не зламалось
      if (cur && !cur.etag) { await store.setJSON(k, v); return; }
      const r = await store.setJSON(k, v, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
      if (r && r.modified !== false) return;
      await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 120));
    }
    throw new Error("Сховище зайняте, спробуйте ще раз");
  }
  return { get: (k) => store.get(k, { type: "json" }), set: (k, v) => store.setJSON(k, v), update };
}

// ---------- початкові дані (супер-адмін може змінити в розділі «Налаштування»)
const DEFAULT_CONFIG = {
  discount: 20, // % на першу (діагностичну) консультацію
  specialists: [
    { id: "anastasiia", name: "Анастасія Дорошенко", prices: { consult: 1300, pair: 1500, mak: 1200 } },
    { id: "olha", name: "Ольга Ситніченко", prices: { consult: 1800 } },
    { id: "anastasiia-k", name: "Анастасія Курило", prices: { consult: 1300 } },
    { id: "nataliia", name: "Наталія Горбулевич", prices: { consult: 1200 } },
    { id: "oleksandra", name: "Олександра Байлова", prices: { consult: 1000 } },
    { id: "yana", name: "Яна Турчанінова", prices: { consult: 1500 } },
    { id: "ivanna", name: "Іванна Ромашко", prices: { consult: 900 } },
    { id: "nataliia-s", name: "Наталія Сидоркіна", prices: { consult: 1100 } },
  ],
  rooms: [
    { id: "r1", name: "Кабінет з кріслами" },
    { id: "r2", name: "Кабінет з диваном" },
    { id: "r3", name: "Затишний кабінет" },
    { id: "hall", name: "Зала" },
  ],
};
// події, які сайт рахує (інші ігноруються); джерела перших відвідувань за день
const TRACK_EVENTS = ["page_view", "time", "booking_click", "choose_specialist", "first_session_click", "specialist_open", "slot_pick",
  "event_open", "event_register", "form_submit_psy", "form_submit_event", "pay_click", "telegram_click", "instagram_click", "map_click", "rent_click", "promo_click", "qr_zapys", "qr_podii", "qr_rivnovaha", "event_book", "event_book_click", "page_kino", "page_piznannia", "page_rivnovaha", "page_karta_bazhan", "page_pidsumky", "quiz_start", "quiz_done", "quiz_all", "quiz_admin", "qr_pidbir", "quiz_tg_fallback", "quiz_step", "quiz_answer", "quiz_exit", "quiz_exit_reason", "quiz_contact", "quiz_contact_err", "quiz_nophone", "quiz_book", "form_send_fail", "slot_mode"];
const TIME_BUCKETS = ["до 10 с", "10–30 с", "30 с – 1 хв", "1–3 хв", "3–10 хв", "понад 10 хв"];
const timeBucket = (s) => TIME_BUCKETS[s < 10 ? 0 : s < 30 ? 1 : s < 60 ? 2 : s < 180 ? 3 : s < 600 ? 4 : 5];
const SOURCES = ["Пряме", "Instagram", "Telegram", "Facebook", "Google", "QR-код", "Інше"];
// події із записом через сайт: slug → назва, кількість місць, ведуча (id фахівця)
// seats — кількість місць за замовчуванням на КОЖНУ дату; змінити можна в /admin → «Записи на події» (зберігається в "event-seats")
const EVENTS = {
  rivnovaha: { title: "Група психологічної підтримки «Точка рівноваги»", seats: 8, host: "ivanna", dates: ["2026-12-05", "2026-12-19"] },
  kino: { title: "Відкрита арттерапевтична група «Кіно про мене»", seats: 8, host: "oleksandra", dates: ["2026-12-12", "2026-12-26"] },
  piznannia: { title: "Арт-терапевтичні зустрічі «Пізнання себе»", seats: 8, host: "anastasiia-k", dates: ["2026-12-11", "2026-12-25"] },
  // «дата@час» — друга група того самого дня (окремі місця); записи без часу належать першій групі дня
  "karta-bazhan": { title: "Створення карти бажань на 2027 рік", seats: 6, host: "anastasiia", dates: ["2026-12-06", "2026-12-20", "2026-12-20@16:00", "2026-12-26", "2026-12-26@16:00"], // 26.12 (дві групи) — веде Яна, 900 грн
    closed: ["2026-12-20"] }, // 20.12 12:00 — повна: нових бронювань немає, доки в /admin не збільшать кількість місць
  "moi-opory": { title: "Ресурсна зустріч «Мої опори»", seats: 8, host: "yana", dates: ["2026-12-13"] },
  pidsumky: { title: "Підсумки року — івент з психологом", seats: 8, host: "", dates: ["2026-12-27"] },
};
const BOOKING_STATUSES = ["new", "confirmed", "cancelled"];
const active = (b) => b.status !== "cancelled";
const takenSeats = (list) => list.filter(active).reduce((t, b) => t + (b.people || 1), 0);
// ---------- місця по датах
const UA_MON = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const dayLabel = (d) => `${+d.slice(8, 10)} ${UA_MON[+d.slice(5, 7) - 1]}${d.includes("@") ? " о " + d.split("@")[1] : ""}`;
// дата запису: поле date, а для старих записів — з тексту «12 грудня (сб) …»
const bookingDate = (b, ev) => {
  if (b.date && ev.dates.includes(b.date)) return b.date;
  const opt = b.option || "";
  const sameDay = ev.dates.filter((d) => new RegExp(`(^|\\D)${dayLabel(d.split("@")[0])}`).test(opt));
  return sameDay.find((d) => d.includes("@") && opt.includes(d.split("@")[1])) || sameDay.find((d) => !d.includes("@")) || sameDay[0] || "";
};
const takenOn = (list, ev, date) => list.filter((b) => active(b) && bookingDate(b, ev) === date).reduce((t, b) => t + (b.people || 1), 0);
const seatsMap = async (db) => (await db.get("event-seats")) || {};
// «закрита» дата (closed): без значення в /admin місць = 0 нових; збільшили в /admin — запис відкривається
const capOf = (sm, slug, date) => { const o = sm[slug] || {}, ev = EVENTS[slug]; const v = o[date] ?? ((ev.closed || []).includes(date) ? 0 : o.all ?? ev.seats); return Math.max(0, Math.round(+v || 0)); };
const nextDate = (ev) => ev.dates.find((d) => d >= today()) || ev.dates[ev.dates.length - 1];
function seatsInfo(sm, slug, list) {
  const ev = EVENTS[slug], dates = {};
  ev.dates.forEach((d) => { const cap = capOf(sm, slug, d), taken = takenOn(list, ev, d); dates[d] = { seats: Math.max(cap, taken), taken, left: Math.max(0, cap - taken), past: d < today() }; });
  const n = nextDate(ev);
  return { seats: dates[n].seats, left: dates[n].left, next: n, dates, defaultSeats: capOf(sm, slug, "all") };
}

const SERVICES = { diag: "Діагностична сесія", consult: "Консультація", pair: "Парна / сімейна сесія", mak: "МАК-сесія", other: "Інше" };

// ---------- допоміжне
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (status, error) => json({ ok: false, error }, status);
const uid = () => crypto.randomBytes(8).toString("hex");
// формат вікна: "both" — офлайн у центрі або онлайн (клієнт обирає), "inperson" — лише офлайн, "online" — лише онлайн.
// Старі вікна з "offline" означали «офлайн або онлайн» → both; без mode — сайт визначає за форматом фахівця
const slotMode = (m) => (m === "online" || m === "inperson" ? m : m === "both" || m === "offline" ? "both" : "");
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const isTime = (s) => /^\d{2}:\d{2}$/.test(s || "");
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const today = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10); // Київ ≈ UTC+2

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString("hex") };
}
function checkPassword(password, user) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}
function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is not configured");
  return s;
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}
function verify(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const good = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

// ---------- обробник
// публічні дії, які може викликати окремий сайт подій з іншого домену
const CORS_ACTIONS = ["event-seats", "event-book", "track"];
export default async (req) => {
  const cors = CORS_ACTIONS.includes(new URL(req.url).searchParams.get("a") || "");
  if (cors && req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
  let res;
  try { res = await handle(req); }
  catch (e) {
    console.error(e);
    res = fail(500, e.message === "AUTH_SECRET is not configured" ? "Сервер не налаштований: додайте AUTH_SECRET у Netlify" : "Помилка сервера");
  }
  if (cors) res.headers.set("Access-Control-Allow-Origin", "*");
  return res;
};

// ---------- статистика окремого сайту подій «Метаморфози» (календар і сторінки подій на окремому Netlify-сайті)
// Зберігається окремо від статистики основного сайту; перегляд: /admin → «Відвідування сайту» → «Сайт подій».
const PODII_EVENTS = ["page_view", "time", "qr_podii", "event_open", "event_book_click", "event_register", "form_submit_event",
  "ev_ad", "ev_scroll", "instagram_click", "map_click", "pay_click"];
const PODII_SOURCES = ["Пряме", "Instagram", "Telegram", "Facebook", "Google", "QR-код", "Інше"];
function podiiApply(st, body, day) {
  const e = str(body.e, 40), label = str(body.label, 80) || "—";
  if (!PODII_EVENTS.includes(e)) return;
  const d = (st.days[day] ||= { views: 0, visitors: 0, seconds: 0, leads: 0 });
  if (e === "time") {
    const total = Math.min(3600, Math.max(0, Math.round(+body.total || 0))), prev = Math.min(total, Math.max(0, Math.round(+body.prev || 0)));
    d.seconds += total - prev;
    if (prev > 0) st.timeBuckets[timeBucket(prev)] = Math.max(0, (st.timeBuckets[timeBucket(prev)] || 0) - 1);
    if (total > 0) st.timeBuckets[timeBucket(total)] = (st.timeBuckets[timeBucket(total)] || 0) + 1;
  } else if (e === "page_view") {
    d.views++;
    if (body.newVisitor) { d.visitors++; const src = PODII_SOURCES.includes(body.src) ? body.src : "Інше"; st.sources[src] = (st.sources[src] || 0) + 1; }
  } else {
    if (e === "form_submit_event") d.leads++;
    const ev = (st.events[e] ||= {}); ev[label] = (ev[label] || 0) + 1;
  }
}
// приймає пачку подій { site: "podii", batch: [...] } — записується одним збереженням
async function podiiTrack(db, body) {
  const list = (Array.isArray(body.batch) ? body.batch : [body]).slice(0, 50);
  const day = today(), key = `podii-analytics-${day.slice(0, 7)}`;
  await db.update(key, (cur) => {
    const st = cur || { days: {}, events: {}, sources: {}, timeBuckets: {} };
    list.forEach((ev) => ev && typeof ev === "object" && podiiApply(st, ev, day));
    return st;
  }).catch(() => {});
}

async function handle(req) {
  const url = new URL(req.url);
  const a = url.searchParams.get("a") || "";
  const q = (k) => url.searchParams.get(k) || "";
  let body = {};
  if (req.method === "POST") { try { body = await req.json(); } catch { body = {}; } }

  const db = await openStore();
  const config = (await db.get("config")) || DEFAULT_CONFIG;
  // нові фахівці з DEFAULT_CONFIG зʼявляються в адмінці, навіть якщо налаштування вже зберігали раніше
  for (const sp of DEFAULT_CONFIG.specialists) if (!config.specialists.some((x) => x.id === sp.id)) config.specialists.push(sp);
  const specName = (id) => (config.specialists.find((s) => s.id === id) || {}).name || id;

  // ----- публічне: вільні вікна для сайту (без жодних даних клієнтів)
  if (a === "public") {
    const slots = ((await db.get("slots")) || []).filter((s) => s.status === "free" && s.date >= today());
    return json({ ok: true, slots: slots.map((s) => ({ name: specName(s.specialistId), specialistId: s.specialistId, date: s.date, time: s.time, mode: slotMode(s.mode) })) });
  }

  // ----- статистика відвідувань (анонімно: без IP, без ідентифікаторів — лише лічильники за днями)
  if (a === "track" && body.site === "podii") { await podiiTrack(db, body); return json({ ok: true }); }
  if (a === "track") {
    const e = str(body.e, 40), label = str(body.label, 60);
    if (!TRACK_EVENTS.includes(e)) return json({ ok: true });
    const day = today(), key = `analytics-${day.slice(0, 7)}`;
    // атомарно: інакше одночасні події (крок опитування + відповідь) перезаписують одна одну і губляться
    await db.update(key, (cur) => {
    const st = cur || { days: {}, events: {}, sources: {} };
    st.days ||= {}; st.events ||= {}; st.sources ||= {};
    const d = (st.days[day] ||= { views: 0, visitors: 0 });
    if (e === "time") {
      // час на сайті: total — скільки секунд вкладка була відкрита й видима за цей візит, prev — що вже надсилали раніше
      const total = Math.min(3600, Math.max(0, Math.round(+body.total || 0))), prev = Math.min(total, Math.max(0, Math.round(+body.prev || 0)));
      d.seconds = (d.seconds || 0) + (total - prev);
      const b = st.timeBuckets ||= {};
      if (prev > 0) b[timeBucket(prev)] = Math.max(0, (b[timeBucket(prev)] || 0) - 1);
      if (total > 0) b[timeBucket(total)] = (b[timeBucket(total)] || 0) + 1;
    } else if (e === "page_view") {
      d.views++;
      if (body.newVisitor) d.visitors++;
      const src = SOURCES.includes(body.src) ? body.src : "Інше";
      if (body.newVisitor) st.sources[src] = (st.sources[src] || 0) + 1;
    } else {
      const ev = (st.events[e] ||= {});
      ev[label || "—"] = (ev[label || "—"] || 0) + 1;
    }
    return st;
    }).catch(() => {});
    return json({ ok: true });
  }

  // ----- записи на події: публічно — лише кількість вільних місць і створення заявки
  // вільні місця: ?slug=<подія> або ?slug=all (усі події одним запитом); місця рахуються окремо на кожну дату
  if (a === "event-seats") {
    const sm = await seatsMap(db);
    if (q("slug") === "all") {
      const events = {};
      for (const slug of Object.keys(EVENTS)) events[slug] = seatsInfo(sm, slug, (await db.get(`bookings-event-${slug}`)) || []);
      return json({ ok: true, events });
    }
    if (!EVENTS[q("slug")]) return fail(404, "Подію не знайдено");
    return json({ ok: true, ...seatsInfo(sm, q("slug"), (await db.get(`bookings-event-${q("slug")}`)) || []) });
  }
  if (a === "event-book") {
    const slug = str(body.slug, 40), ev = EVENTS[slug];
    if (!ev) return fail(404, "Подію не знайдено");
    const name = str(body.name, 80), contact = str(body.contact, 80);
    if (!name || !contact) return fail(400, "Вкажіть імʼя та контакт");
    const date = ev.dates.includes(body.date) ? body.date : nextDate(ev);
    if (date < today()) return fail(400, "Ця дата вже минула");
    const key = `bookings-event-${slug}`, cap = capOf(await seatsMap(db), slug, date);
    const people = body.plus1 ? 2 : 1;
    // атомарно: перевірка місць і запис в одній операції — більше, ніж є, не продамо навіть при одночасних заявках
    let left = -1;
    const norm = (c) => String(c || "").toLowerCase().replace(/[^\p{L}\p{N}@]/gu, "");
    await db.update(key, (list) => {
      list = list || [];
      // повторна відправка тієї самої броні (подвійне натискання, повернення зі сторінки оплати) — не дублюємо
      const dup = list.find((b) => active(b) && bookingDate(b, ev) === date && norm(b.contact) === norm(contact) && Date.now() - Date.parse(b.created) < 30 * 60e3);
      if (dup) { left = Math.max(0, cap - takenOn(list, ev, date)); return undefined; }
      if (cap - takenOn(list, ev, date) < people) { left = -1; return undefined; }
      list.push({ id: uid(), date, name, contact, people, option: str(body.option, 120), comment: str(body.comment, 300), status: "new", source: "сайт", created: new Date().toISOString() });
      left = Math.max(0, cap - takenOn(list, ev, date));
      return list;
    });
    if (left < 0) return fail(409, "На цю дату місць уже немає. Оберіть іншу дату або запишіться в лист очікування.");
    return json({ ok: true, date, left });
  }

  // ----- вхід
  if (a === "login") {
    const login = str(body.login, 60).toLowerCase(), password = String(body.password || "");
    const attempts = (await db.get("attempts")) || {};
    const rec = attempts[login] || { n: 0, t: 0 };
    if (rec.n >= 5 && Date.now() - rec.t < 15 * 60e3) return fail(429, "Забагато спроб. Спробуйте за 15 хвилин.");
    let user = null;
    if (process.env.ADMIN_LOGIN && login === process.env.ADMIN_LOGIN.toLowerCase() && password === process.env.ADMIN_PASSWORD) {
      user = { id: "admin", login, name: "Супер-адмін", role: "admin" };
    } else {
      const u = ((await db.get("users")) || []).find((x) => x.login === login);
      if (u && checkPassword(password, u)) user = u;
    }
    if (!user) {
      attempts[login] = { n: rec.n + 1, t: Date.now() }; await db.set("attempts", attempts);
      return fail(401, "Невірний логін або пароль");
    }
    if (attempts[login]) { delete attempts[login]; await db.set("attempts", attempts); }
    const me = { id: user.id, name: user.name, role: user.role, specialistId: user.specialistId || null };
    return json({ ok: true, token: sign({ ...me, exp: Date.now() + 14 * 24 * 3600e3 }), user: me });
  }

  // ----- далі тільки для тих, хто увійшов
  const me = verify((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!me) return fail(401, "Потрібно увійти");
  const isAdmin = me.role === "admin";
  // за чиїм фахівцем працюємо: фахівець — лише за собою, адмін — за будь-ким
  const target = (wanted) => (isAdmin ? str(wanted || "", 40) || null : me.specialistId);
  const priceOf = (specId, service) => {
    const p = (config.specialists.find((s) => s.id === specId) || {}).prices || {};
    if (service === "diag") return p.consult ? Math.round(p.consult * (1 - config.discount / 100)) : null;
    return p[service] ?? null;
  };

  if (a === "me") return json({ ok: true, user: me, config: { ...config, services: SERVICES } });

  // ----- вільні вікна фахівців (те, що бачить сайт)
  if (a === "slots") {
    const spec = target(q("spec"));
    const all = (await db.get("slots")) || [];
    const list = all.filter((s) => (!spec || s.specialistId === spec) && (!q("from") || s.date >= q("from")) && (!q("to") || s.date <= q("to")));
    return json({ ok: true, slots: list.map((s) => ({ ...s, name: specName(s.specialistId) })) });
  }
  if (a === "slot-add") {
    const spec = target(body.specialistId);
    if (!spec) return fail(400, "Оберіть фахівця");
    const dates = [].concat(body.dates || body.date || []).filter(isDate);
    const times = [].concat(body.times || body.time || []).filter(isTime);
    if (!dates.length || !times.length) return fail(400, "Вкажіть дату і час");
    const all = (await db.get("slots")) || [];
    const mode = slotMode(body.mode) || "both";
    let added = 0;
    for (const date of dates) for (const time of times) {
      if (all.some((s) => s.specialistId === spec && s.date === date && s.time === time)) continue;
      all.push({ id: uid(), specialistId: spec, date, time, status: "free", mode }); added++;
    }
    await db.set("slots", all);
    return json({ ok: true, added });
  }
  if (a === "slot-update" || a === "slot-delete") {
    const all = (await db.get("slots")) || [];
    const i = all.findIndex((s) => s.id === body.id);
    if (i < 0) return fail(404, "Не знайдено");
    if (!isAdmin && all[i].specialistId !== me.specialistId) return fail(403, "Немає доступу");
    if (a === "slot-delete") all.splice(i, 1);
    else {
      if (body.status !== undefined) all[i].status = body.status === "booked" ? "booked" : "free";
      if (body.mode !== undefined) all[i].mode = slotMode(body.mode) || "both";
    }
    await db.set("slots", all);
    return json({ ok: true });
  }

  // ----- кабінети: усім видно, хто займає (імʼя фахівця або «Орендар»)
  if (a === "rooms") {
    const all = (await db.get("bookings")) || [];
    const list = all.filter((b) => (!q("from") || b.date >= q("from")) && (!q("to") || b.date <= q("to"))).map((b) => ({
      id: b.id, roomId: b.roomId, date: b.date, start: b.start, end: b.end, type: b.type,
      label: b.type === "tenant" ? (isAdmin ? `Орендар: ${b.tenantName}` : "Орендар") : specName(b.specialistId),
      note: isAdmin || b.specialistId === me.specialistId ? b.note || "" : "",
      canEdit: isAdmin || (b.type === "specialist" && b.specialistId === me.specialistId),
    }));
    return json({ ok: true, rooms: config.rooms, bookings: list });
  }
  if (a === "booking-add") {
    const type = body.type === "tenant" ? "tenant" : "specialist";
    if (type === "tenant" && !isAdmin) return fail(403, "Орендарів додає адміністратор");
    const spec = type === "specialist" ? target(body.specialistId) : null;
    if (type === "specialist" && !spec) return fail(400, "Оберіть фахівця");
    const b = { id: uid(), roomId: str(body.roomId, 40), date: body.date, start: body.start, end: body.end, type,
      specialistId: spec, tenantName: type === "tenant" ? str(body.tenantName, 80) || "Орендар" : null, note: str(body.note, 300), createdBy: me.id };
    if (!config.rooms.some((r) => r.id === b.roomId)) return fail(400, "Оберіть кабінет");
    if (!isDate(b.date) || !isTime(b.start) || !isTime(b.end) || b.start >= b.end) return fail(400, "Перевірте дату і час");
    const all = (await db.get("bookings")) || [];
    const clash = all.find((x) => x.roomId === b.roomId && x.date === b.date && x.start < b.end && b.start < x.end);
    if (clash) return fail(409, `Кабінет уже зайнятий ${clash.start}–${clash.end}`);
    all.push(b); await db.set("bookings", all);
    return json({ ok: true, id: b.id });
  }
  if (a === "booking-delete") {
    const all = (await db.get("bookings")) || [];
    const i = all.findIndex((x) => x.id === body.id);
    if (i < 0) return fail(404, "Не знайдено");
    if (!isAdmin && !(all[i].type === "specialist" && all[i].specialistId === me.specialistId)) return fail(403, "Немає доступу");
    all.splice(i, 1); await db.set("bookings", all);
    return json({ ok: true });
  }

  // ----- консультації (бачить лише сам фахівець і супер-адмін)
  const loadSessions = async (spec) => (await db.get(`sessions-${spec}`)) || [];
  const loadPackages = async (spec) => (await db.get(`packages-${spec}`)) || [];
  const specsFor = (spec) => (spec ? [spec] : isAdmin ? config.specialists.map((s) => s.id) : [me.specialistId]);
  const withPackageUse = (packages, sessions) => packages.map((p) => {
    const used = sessions.filter((s) => s.packageId === p.id).length;
    return { ...p, used, left: p.total - used };
  });

  if (a === "sessions") {
    const month = q("month");
    let out = [];
    for (const spec of specsFor(target(q("spec")))) {
      const list = (await loadSessions(spec)).filter((s) => !month || s.date.startsWith(month));
      out = out.concat(list.map((s) => ({ ...s, specialistName: specName(spec) })));
    }
    out.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
    return json({ ok: true, sessions: out });
  }
  if (a === "session-save") {
    const spec = target(body.specialistId);
    if (!spec) return fail(400, "Оберіть фахівця");
    if (!isDate(body.date)) return fail(400, "Вкажіть дату");
    const service = SERVICES[body.service] ? body.service : "consult";
    const sessions = await loadSessions(spec);
    const packages = await loadPackages(spec);
    const pkg = body.packageId ? packages.find((p) => p.id === body.packageId) : null;
    if (body.packageId && !pkg) return fail(400, "Пакет не знайдено");
    const old = body.id ? sessions.find((s) => s.id === body.id) : null;
    if (pkg && (!old || old.packageId !== pkg.id) && withPackageUse([pkg], sessions)[0].left <= 0) return fail(400, "У пакеті не залишилось оплачених сесій");
    const auto = pkg ? pkg.pricePerSession : priceOf(spec, service);
    const s = {
      id: old ? old.id : uid(), specialistId: spec, date: body.date, time: isTime(body.time) ? body.time : "",
      client: str(body.client, 80), contact: str(body.contact, 80), service,
      price: body.price !== "" && body.price != null && !isNaN(+body.price) ? Math.round(+body.price) : auto,
      paid: pkg ? true : !!body.paid, payMethod: pkg ? "пакет" : str(body.payMethod, 30),
      packageId: pkg ? pkg.id : null, note: str(body.note, 500),
      format: body.format === "online" ? "online" : "offline",
    };
    if (!s.client) return fail(400, "Вкажіть клієнта");
    if (old) Object.assign(old, s); else sessions.push(s);
    await db.set(`sessions-${spec}`, sessions);
    return json({ ok: true, id: s.id, price: s.price });
  }
  if (a === "session-delete") {
    const spec = target(body.specialistId);
    const sessions = await loadSessions(spec);
    const i = sessions.findIndex((s) => s.id === body.id);
    if (i < 0) return fail(404, "Не знайдено");
    sessions.splice(i, 1); await db.set(`sessions-${spec}`, sessions);
    return json({ ok: true });
  }

  // ----- пакети: «лишилось X з N»
  if (a === "packages") {
    let out = [];
    for (const spec of specsFor(target(q("spec")))) {
      out = out.concat(withPackageUse(await loadPackages(spec), await loadSessions(spec)).map((p) => ({ ...p, specialistName: specName(spec) })));
    }
    return json({ ok: true, packages: out });
  }
  if (a === "package-save") {
    const spec = target(body.specialistId);
    if (!spec) return fail(400, "Оберіть фахівця");
    const total = Math.round(+body.total);
    if (!str(body.client) || !(total > 0)) return fail(400, "Вкажіть клієнта і кількість сесій");
    const packages = await loadPackages(spec);
    const old = body.id ? packages.find((p) => p.id === body.id) : null;
    const p = { id: old ? old.id : uid(), specialistId: spec, client: str(body.client, 80), total,
      pricePerSession: Math.round(+body.pricePerSession) || priceOf(spec, "consult") || 0,
      paidAmount: Math.round(+body.paidAmount) || 0, date: isDate(body.date) ? body.date : today(), note: str(body.note, 300) };
    if (old) Object.assign(old, p); else packages.push(p);
    await db.set(`packages-${spec}`, packages);
    return json({ ok: true, id: p.id });
  }
  if (a === "package-delete") {
    const spec = target(body.specialistId);
    const packages = await loadPackages(spec);
    if ((await loadSessions(spec)).some((s) => s.packageId === body.id)) return fail(400, "До пакета вже привʼязані сесії");
    await db.set(`packages-${spec}`, packages.filter((p) => p.id !== body.id));
    return json({ ok: true });
  }

  // ----- статистика за місяць
  if (a === "stats") {
    const month = q("month") || today().slice(0, 7);
    const rows = [];
    for (const spec of specsFor(target(q("spec")))) {
      const all = await loadSessions(spec);
      const list = all.filter((s) => s.date.startsWith(month));
      const sum = (arr) => arr.reduce((t, s) => t + (s.price || 0), 0);
      rows.push({
        specialistId: spec, name: specName(spec), sessions: list.length,
        diag: list.filter((s) => s.service === "diag").length,
        clients: new Set(list.map((s) => s.client.toLowerCase())).size,
        total: sum(list), paid: sum(list.filter((s) => s.paid)), unpaid: sum(list.filter((s) => !s.paid)),
        unpaidCount: list.filter((s) => !s.paid).length,
      });
    }
    return json({ ok: true, month, rows });
  }

  // ----- записи на події: адміністратор і ведуча події
  if (a === "event-bookings" || a === "event-booking-save") {
    const slug = str(q("slug") || body.slug, 40), ev = EVENTS[slug];
    if (!ev) return fail(404, "Подію не знайдено");
    if (!isAdmin && me.specialistId !== ev.host) return fail(403, "Немає доступу");
    const key = `bookings-event-${slug}`, sm = await seatsMap(db);
    if (a === "event-booking-save") {
      let err = null;
      await db.update(key, (list) => {
        list = list || []; err = null;
        const old = body.id ? list.find((b) => b.id === body.id) : null;
        if (body.id && !old) { err = [404, "Запис не знайдено"]; return undefined; }
        const status = BOOKING_STATUSES.includes(body.status) ? body.status : old ? old.status : "confirmed";
        const people = body.people === 2 || body.people === "2" ? 2 : old ? old.people || 1 : 1;
        const date = ev.dates.includes(body.date) ? body.date : old ? bookingDate(old, ev) : nextDate(ev);
        const wasActiveHere = old && active(old) && bookingDate(old, ev) === date, willBeActive = status !== "cancelled";
        const need = (willBeActive ? people : 0) - (wasActiveHere ? old.people || 1 : 0);
        if (need > 0 && date && capOf(sm, slug, date) - takenOn(list, ev, date) < need) { err = [409, `На ${dayLabel(date)} немає вільних місць. Збільште кількість місць або оберіть іншу дату.`]; return undefined; }
        if (old) Object.assign(old, { status, people, date, ...(body.name != null ? { name: str(body.name, 80) } : {}), ...(body.contact != null ? { contact: str(body.contact, 80) } : {}),
          ...(body.option != null ? { option: str(body.option, 120) } : {}), ...(body.comment != null ? { comment: str(body.comment, 300) } : {}) });
        else {
          if (!str(body.name)) { err = [400, "Вкажіть імʼя"]; return undefined; }
          list.push({ id: uid(), date, name: str(body.name, 80), contact: str(body.contact, 80), people, option: str(body.option, 120), comment: str(body.comment, 300), status, source: "адміністратор", created: new Date().toISOString() });
        }
        return list;
      });
      if (err) return fail(err[0], err[1]);
    }
    const list = (await db.get(key)) || [];
    const info = seatsInfo(sm, slug, list);
    return json({ ok: true, title: ev.title, ...info, bookings: list.map((b) => ({ ...b, date: bookingDate(b, ev) })) });
  }
  // змінити кількість місць: date = конкретна дата або "all" (для всіх дат без окремого значення)
  if (a === "event-seats-save") {
    const slug = str(body.slug, 40), ev = EVENTS[slug];
    if (!ev) return fail(404, "Подію не знайдено");
    if (!isAdmin && me.specialistId !== ev.host) return fail(403, "Немає доступу");
    const date = body.date === "all" ? "all" : ev.dates.includes(body.date) ? body.date : null;
    if (!date) return fail(400, "Невідома дата");
    const n = Math.round(+body.seats);
    if (!Number.isFinite(n) || n < 0 || n > 500) return fail(400, "Кількість місць — число від 0 до 500");
    const sm = await seatsMap(db), list = (await db.get(`bookings-event-${slug}`)) || [];
    if (date !== "all" && n < takenOn(list, ev, date)) return fail(409, `На ${dayLabel(date)} уже зайнято ${takenOn(list, ev, date)} місць — менше поставити не можна. Спершу скасуйте зайві записи.`);
    (sm[slug] ||= {})[date] = n;
    await db.set("event-seats", sm);
    return json({ ok: true, ...seatsInfo(sm, slug, list) });
  }
  if (a === "event-list") return json({ ok: true, events: Object.entries(EVENTS).filter(([, e]) => isAdmin || e.host === me.specialistId).map(([slug, e]) => ({ slug, ...e })) });

  // ----- лише супер-адмін
  if (!isAdmin) return fail(403, "Лише для адміністратора");
  if (a === "analytics") {
    const month = /^\d{4}-\d{2}$/.test(q("month")) ? q("month") : today().slice(0, 7);
    const key = q("scope") === "podii" ? `podii-analytics-${month}` : `analytics-${month}`;   // scope=podii — лише окремий сайт подій
    return json({ ok: true, month, ...((await db.get(key)) || { days: {}, events: {}, sources: {} }) });
  }
  if (a === "users") {
    const users = (await db.get("users")) || [];
    return json({ ok: true, users: users.map(({ hash, salt, ...u }) => u) });
  }
  if (a === "user-save") {
    const users = (await db.get("users")) || [];
    const login = str(body.login, 60).toLowerCase();
    if (!/^[a-z0-9._-]{3,}$/.test(login)) return fail(400, "Логін: латиниця, цифри, крапка, дефіс (від 3 символів)");
    if (users.some((u) => u.login === login && u.id !== body.id) || login === (process.env.ADMIN_LOGIN || "").toLowerCase()) return fail(409, "Такий логін уже є");
    const old = body.id ? users.find((u) => u.id === body.id) : null;
    if (!old && String(body.password || "").length < 8) return fail(400, "Пароль — щонайменше 8 символів");
    const u = old || { id: uid() };
    Object.assign(u, { login, name: str(body.name, 80) || login, role: body.role === "admin" ? "admin" : "specialist", specialistId: str(body.specialistId, 40) || null });
    if (body.password) {
      if (String(body.password).length < 8) return fail(400, "Пароль — щонайменше 8 символів");
      Object.assign(u, hashPassword(body.password));
    }
    if (!old) users.push(u);
    await db.set("users", users);
    return json({ ok: true, id: u.id });
  }
  if (a === "user-delete") {
    await db.set("users", ((await db.get("users")) || []).filter((u) => u.id !== body.id));
    return json({ ok: true });
  }
  if (a === "config-save") {
    const c = body.config || {};
    const next = {
      discount: Math.min(90, Math.max(0, Math.round(+c.discount || 0))),
      specialists: (c.specialists || []).filter((s) => s.id && s.name).map((s) => ({ id: str(s.id, 40), name: str(s.name, 80),
        prices: Object.fromEntries(Object.entries(s.prices || {}).filter(([k, v]) => ["consult", "pair", "mak"].includes(k) && +v > 0).map(([k, v]) => [k, Math.round(+v)])) })),
      rooms: (c.rooms || []).filter((r) => r.name).map((r) => ({ id: str(r.id, 40) || uid(), name: str(r.name, 60) })),
    };
    if (!next.specialists.length || !next.rooms.length) return fail(400, "Потрібен хоча б один фахівець і один кабінет");
    await db.set("config", next);
    return json({ ok: true });
  }

  return fail(404, "Невідома дія");
}
