// Netlify-функція: приймає заявку з форми сайту,
//   1) зберігає її у сховищі Netlify Blobs (звідти її забирає CRM),
//   2) надсилає повідомлення в Telegram.
// Токен і chat_id зберігаються у змінних оточення Netlify (не в коді сайту).
//
// Потрібні змінні оточення (Netlify → Site settings → Environment variables):
//   BOT_TOKEN        — токен бота від @BotFather
//   ADMIN_CHAT_ID    — ваш Telegram id (кому приходять заявки), напр. 507173671
//   CRM_KEY          — пароль, з яким CRM забирає заявки (див. crm-leads.mjs)

const { getStore, connectLambda } = require("@netlify/blobs");

const str = (v, n) => String(v ?? "").slice(0, n);

// Лишаємо лише відомі поля й обмежуємо довжину — це публічна форма.
function cleanLead(l) {
  if (!l || typeof l !== "object") return null;
  const a = l.attr && typeof l.attr === "object" ? l.attr : null;
  const attrKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "click", "ref", "landing", "ts"];
  const pick = (o) => {
    if (!o || typeof o !== "object") return null;
    const r = {};
    attrKeys.forEach((k) => { if (o[k]) r[k] = str(o[k], 120); });
    return Object.keys(r).length ? r : null;
  };
  const attr = pick(a);
  if (attr && a.first) attr.first = pick(a.first);
  const lead = {
    name: str(l.name, 100),
    contact: str(l.contact, 200),
    service: str(l.service, 100),
    request: str(l.request, 2000),
    days: str(l.days, 100),
    times: str(l.times, 200),
    attr,
  };
  return lead.name && lead.contact ? lead : null;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  let data;
  try {
    data = JSON.parse(event.body || "{}");
  } catch {
    data = {};
  }
  const text = String(data.text || "").slice(0, 4000);
  if (!text) {
    return { statusCode: 400, body: JSON.stringify({ ok: false, error: "empty" }) };
  }

  // 1) Зберегти заявку для CRM
  let stored = false;
  const lead = cleanLead(data.lead);
  if (lead) {
    try {
      connectLambda(event);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await getStore("leads").setJSON(id, { id, receivedAt: new Date().toISOString(), ...lead });
      stored = true;
    } catch (e) {
      console.error("blobs_store_failed", e && e.message);
    }
  }

  // 2) Надіслати в Telegram
  let telegram = false;
  const token = process.env.BOT_TOKEN;
  const chatId = process.env.ADMIN_CHAT_ID;
  if (token && chatId) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      const result = await resp.json();
      telegram = !!result.ok;
    } catch (e) {
      console.error("telegram_unreachable");
    }
  }

  // Заявка не загубилась, якщо дійшла хоча б кудись
  const ok = stored || telegram;
  return {
    statusCode: ok ? 200 : 502,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ok, stored, telegram }),
  };
};
