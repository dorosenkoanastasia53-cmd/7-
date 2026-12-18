// Netlify-функція для CRM: віддає нові заявки з сайту і видаляє вже забрані.
//
//   GET  /.netlify/functions/crm-leads              -> список заявок
//   POST /.netlify/functions/crm-leads {ack:[ids]}  -> видалити забрані заявки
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
    const ids = Array.isArray(body.ack) ? body.ack.filter((x) => typeof x === "string").slice(0, 500) : [];
    await Promise.all(ids.map((id) => store.delete(id)));
    return json(200, { ok: true, deleted: ids.length });
  }

  return json(405, { ok: false, error: "method" });
};
