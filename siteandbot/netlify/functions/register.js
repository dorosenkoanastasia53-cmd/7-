// Netlify-функція: швидка реєстрація на події «Метаморфози».
// Приймає заявку зі сторінок подій і надсилає її в Telegram-бот сайту «Метаморфоза».
//
// Змінні оточення (Netlify → Site configuration → Environment variables):
//   MORPHOSIS_BOT_TOKEN  — токен бота «Метаморфози» від @BotFather
//   MORPHOSIS_CHAT_ID    — куди слати заявки: id адміністратора або групи/каналу
//                          (бот має бути доданий у групу; id групи починається з -100…)
// Якщо їх не задано, функція використає BOT_TOKEN / ADMIN_CHAT_ID (бот із форми головної).

const esc = (s) => String(s || "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
const cut = (s, n) => String(s || "").trim().slice(0, n);
const json = (code, body) => ({ statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function contactLine(c) {
  const v = esc(c);
  const tg = c.match(/^@?([A-Za-z][A-Za-z0-9_]{4,31})$/) || c.match(/t\.me\/([A-Za-z0-9_]{5,32})/);
  if (tg) return `${v} → <a href="https://t.me/${tg[1]}">написати в Telegram</a>`;
  const ig = c.match(/instagram\.com\/([A-Za-z0-9_.]+)/);
  if (ig) return `${v} → <a href="https://instagram.com/${ig[1]}">Instagram</a>`;
  return v;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "method" });

  const token = process.env.MORPHOSIS_BOT_TOKEN || process.env.BOT_TOKEN;
  const chatId = process.env.MORPHOSIS_CHAT_ID || process.env.ADMIN_CHAT_ID;
  if (!token || !chatId) return json(500, { ok: false, error: "not_configured" });

  let d = {};
  try { d = JSON.parse(event.body || "{}"); } catch { return json(400, { ok: false, error: "bad_json" }); }

  // пастка для ботів: приховане поле має бути порожнім
  if (d.website) return json(200, { ok: true });

  const ev = cut(d.event, 80), date = cut(d.date, 60), name = cut(d.name, 80), contact = cut(d.contact, 120);
  if (!ev || !date || !name || !contact) return json(400, { ok: false, error: "required" });

  const lines = [
    "🆕 <b>Заявка на подію</b> · сайт «Метаморфози»",
    "",
    `🎟 <b>${esc(ev)}</b>${d.kind ? " — " + esc(cut(d.kind, 80)) : ""}`,
    `📅 ${esc(date)}`,
    d.price ? `💳 ${esc(cut(d.price, 40))}` : null,
    d.host ? `👩‍⚕️ Ведуча: ${esc(cut(d.host, 80))}` : null,
    "",
    `👤 ${esc(name)}`,
    `📱 ${contactLine(contact)}`,
    d.comment ? `💬 ${esc(cut(d.comment, 600))}` : null,
    "",
    d.page ? `🔗 ${esc(cut(d.page, 200))}` : null,
  ].filter((x) => x !== null);

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: lines.join("\n"), parse_mode: "HTML", disable_web_page_preview: true }),
    });
    const res = await r.json();
    return json(res.ok ? 200 : 502, { ok: !!res.ok });
  } catch {
    return json(502, { ok: false, error: "telegram_unreachable" });
  }
};
