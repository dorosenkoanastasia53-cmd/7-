// Netlify-функція для CRM: віддає нові заявки з сайту і видаляє вже забрані.
//
//   GET  /.netlify/functions/crm-leads              -> список заявок
//   POST /.netlify/functions/crm-leads {ack:[ids]}  -> видалити забрані заявки
//   POST /.netlify/functions/crm-leads {add:{...}}  -> додати заявку/продаж (від Telegram-бота)
//
// Доступ лише з паролем: заголовок `x-crm-key` має збігатися зі змінною
// оточення CRM_KEY (Netlify → Site settings → Environment variables).
// Після того як CRM забрала заявки, вони видаляються з сервера —
// дані клієнтів далі зберігаються лише у вашій CRM.

import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-crm-key",
};
const str = (v, n) => String(v ?? "").slice(0, n);
const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "click", "ref", "landing", "ts", "via"];
function pickAttr(o) {
  if (!o || typeof o !== "object") return null;
  const r = {};
  ATTR_KEYS.forEach((k) => { if (o[k]) r[k] = str(o[k], 120); });
  return Object.keys(r).length ? r : null;
}
// Подія від бота: заявка (марафон, питання) або підтверджений продаж матеріалів.
function cleanBotEvent(l) {
  if (!l || typeof l !== "object") return null;
  const kind = l.kind === "sale" ? "sale" : "lead";
  const ev = {
    kind,
    channel: "bot",
    name: str(l.name, 100) || "Без імені",
    contact: str(l.contact, 200),
    tg: str(l.tg, 64),
    tgId: str(l.tgId, 20),
    service: str(l.service, 120),
    request: str(l.request, 2000),
    product: str(l.product, 160),
    price: Math.max(0, Math.min(1e6, Number(l.price) || 0)),
    attr: pickAttr(l.attr),
  };
  if (kind === "sale" && !ev.product) return null;
  return ev;
}

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function keyOk(given) {
  const expected = process.env.CRM_KEY || "";
  if (!expected || !given) return false;
  const a = Buffer.from(String(given)), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (!process.env.CRM_KEY) return json(500, { ok: false, error: "not_configured" });
  if (!keyOk(req.headers.get("x-crm-key"))) return json(401, { ok: false, error: "wrong_key" });

  const store = getStore("leads");

  if (req.method === "GET") {
    const { blobs } = await store.list();
    const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" }).catch(() => null)));
    return json(200, { ok: true, leads: items.filter(Boolean) });
  }

  if (req.method === "POST") {
    let body = {};
    try { body = await req.json(); } catch {}
    if (body.add) {
      const ev = cleanBotEvent(body.add);
      if (!ev) return json(400, { ok: false, error: "bad_event" });
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await store.setJSON(id, { id, receivedAt: new Date().toISOString(), ...ev });
      return json(200, { ok: true, id });
    }
    const ids = Array.isArray(body.ack) ? body.ack.filter((x) => typeof x === "string").slice(0, 500) : [];
    await Promise.all(ids.map((id) => store.delete(id)));
    return json(200, { ok: true, deleted: ids.length });
  }

  return json(405, { ok: false, error: "method" });
};
