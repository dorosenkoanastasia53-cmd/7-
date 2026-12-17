/* Опитування «Підібрати фахівця». Підключається на головній (у модальному вікні) і на окремій сторінці /pidbir.
   Потрібні від сторінки: SPECIALISTS, $, esc, money, known, spText, slotsOf, SCHEDULE, photoHTML, track, SEND_URL. */
// ---------- Опитування «Підібрати фахівця»
const CONCERNS = [
  ["anx", "Тривога, панічні атаки", /тривог|панічн/], ["rel", "Стосунки, партнер, близькі", /стосун|сепарац|конфлікт/],
  ["self", "Самооцінка, невпевненість", /самооцін|самоцін|впевнен|перфекц|самокрит/], ["burn", "Вигорання, стрес, втома", /вигоран|стрес|виснаж|прокрастин/],
  ["trauma", "Травма, втрата, горе", /травм|птср|втрат|горе|горюв/], ["mood", "Пригнічений стан, апатія", /депрес|апат/],
  ["food", "Харчова поведінка", /харчов|рхп|переїдан/], ["find", "Не розумію, чого хочу; кризи, зміни", /пошук себе|самовизнач|криз|змін|адаптац|еміграц/],
  ["family", "Діти, батьківство, сімʼя", /батьків|сімей|сімʼ|сім'/], ["other", "Важко сформулювати", null] ];
const NEEDS = [
  ["talk", "Виговоритися й отримати підтримку", null], ["understand", "Розібратися в собі та своїх почуттях", null],
  ["tools", "Конкретні інструменти — що робити", /кпт|когнітивн|доказов|інструмент/], ["crisis", "Впоратися зі складною подією чи кризою", /криз|травм|втрат/],
  ["diag", "Зрозуміти свій стан, пройти діагностику", /діагност/], ["try", "Поки не знаю, хочу спробувати", null] ];
const BUDGETS = [["0-1000", "до 1 000 грн"], ["1000-1300", "1 000–1 300 грн"], ["1300-1500", "1 300–1 500 грн"], ["1500-2000", "1 500–2 000 грн"], ["any", "Ціна не важлива"]];
const QUIZ = [
  { id: "mode", q: "Як вам зручніше?", hint: "У будь-якому разі це займе близько хвилини", opts: [["self", "Хочу обрати спеціаліста сам(а) — покажіть, хто підходить"], ["pick", "Підберіть спеціаліста для мене"]] },
  { id: "need", q: "Що вам зараз потрібно?", hint: "Можна обрати кілька", multi: true, opts: NEEDS },
  { id: "concern", q: "Що вас зараз турбує?", hint: "Можна обрати кілька", multi: true, opts: CONCERNS },
  { id: "who", q: "Для кого шукаєте спеціаліста?", opts: [["me", "Для себе"], ["pair", "Для пари"], ["teen", "Для підлітка (14–17 років)"], ["family", "Для сімʼї"]] },
  { id: "age", q: "Скільки вам років?", hint: "Деякі спеціалісти працюють лише з дорослими", skip: (a) => a.who !== "me", opts: [["14", "14–18"], ["18", "18–25"], ["26", "26–34"], ["35", "35–45"], ["46", "45+"]] },
  { id: "format", q: "Як вам зручніше зустрічатися?", opts: [["offline", "Офлайн у центрі (м. Кловська)"], ["online", "Онлайн"], ["hybrid", "Гібрид — то офлайн, то онлайн"], ["any", "Не важливо"]] },
  { id: "budget", q: "Скільки вам комфортно платити за одну сесію?", hint: "Сесія триває 50 хвилин. Ми покажемо спеціалістів, які вкладаються у ваш бюджет.", opts: BUDGETS },
  { id: "time", q: "Коли вам зручно?", hint: "Можна обрати кілька", multi: true, opts: [["morning", "Будні, зранку"], ["day", "Будні, вдень"], ["evening", "Будні, ввечері"], ["weekend", "Вихідні"], ["anytime", "Будь-коли"]] },
  { id: "method", q: "Чи важливий для вас підхід?", hint: "Якщо не знаєте — це нормально, підберемо", opts: [["cbt", "Доказовий, КПТ — конкретні інструменти"], ["gestalt", "Гештальт — почуття й контакт"], ["art", "Творчі методи, арт-терапія, МАК"], ["any", "Не знаю / не важливо"]] },
  { id: "contact", q: "Куди надіслати результат?", hint: "Адміністратор напише вам, допоможе з вибором і часом. Це ні до чого не зобовʼязує.", contact: true },
];
const EXCLUSIVE = ["anytime", "other", "try"];
const quiz = { step: 0, a: {}, name: "", phone: "", run: null };
// ---- аналітика опитування: до якого кроку дійшли, що відповідали, де й чому зупинились (анонімно, без імені й телефону)
const qLabel = (st) => `${String(QUIZ.indexOf(st) + 1).padStart(2, "0")}. ${st.q}`.slice(0, 60);
const optText = (st, k) => ((st.opts || []).find((o) => o[0] === k) || [, k])[1];
function qTrackStep(st) {
  const r = quiz.run; if (!r || r.reached.has(st.id)) return;
  r.reached.add(st.id); r.last = st; track("quiz_step", qLabel(st));
}
function qTrackAnswer(st) {
  const r = quiz.run; if (!r || r.answered.has(st.id)) return;
  r.answered.add(st.id);
  [].concat(quiz.a[st.id] || []).forEach((k) => track("quiz_answer", `${st.id}: ${optText(st, k)}`.slice(0, 60)));
}
// людина пішла, не дійшовши до результату
function quizAbandon(how) {
  const r = quiz.run; if (!r || r.done || r.exited || !r.last) return;
  r.exited = true; track("quiz_exit", qLabel(r.last), { how });
}
window.addEventListener("pagehide", () => quizAbandon("пішли зі сторінки"));
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") quizAbandon("згорнули сторінку"); });
const EXIT_REASONS = ["Просто дивлюся, поки не готовий(а)", "Не готовий(а) ділитися контактом", "Забагато запитань", "Не знайшов(ла) свого варіанту відповіді", "Дорого", "Пройду пізніше"];
// замість миттєвого закриття — одне необовʼязкове питання «що завадило?»
function quizClose() {
  const r = quiz.run;
  if (!r || r.done || r.exited || !r.last || r.answered.size === 0) { quizAbandon("закрили"); return qh().close ? qh().close() : closeModal(); }
  qRoot().innerHTML = `<div class="qz"><div class="qz-step">Перш ніж піти</div><h3>Що завадило пройти до кінця?</h3>
    <div class="hint">Один клік — і ми зробимо опитування зручнішим</div>
    <div class="qz-opts">${EXIT_REASONS.map((t) => `<button class="qz-opt" data-reason="${esc(t)}"><span>${t}</span><i></i></button>`).join("")}</div>
    <div class="qz-nav"><button class="btn btn-main btn-sm" data-back="1">← Повернутися до опитування</button><button class="btn btn-out btn-sm" data-reason="">Просто закрити</button></div></div>`;
  qRoot().onclick = (e) => {
    const b = e.target.closest("[data-reason]"), back = e.target.closest("[data-back]");
    if (back) return renderQuiz();
    if (!b) return;
    if (b.dataset.reason) track("quiz_exit_reason", b.dataset.reason, { step: qLabel(r.last) });
    quizAbandon("закрили");
    qh().close ? qh().close() : closeModal();
  };
}
function quizSteps() { return QUIZ.filter((x) => !x.skip || !x.skip(quiz.a)); }
// сторінка, що підключає опитування, може задати QUIZ_HOOKS: root(), open(), close(), book(id), more(id), all(), inline
const qh = () => window.QUIZ_HOOKS || {};
const qRoot = () => (qh().root ? qh().root() : $("#modalBox"));
const qClose = () => (qh().inline ? "" : `<button class="modal-close" onclick="quizClose()" aria-label="Закрити">×</button>`);
function openQuiz() {
  quiz.step = 0; quiz.a = {}; quiz.noContact = false;
  quiz.run = { reached: new Set(), answered: new Set(), last: null, done: false, exited: false, contactErr: false };
  if (qh().open) qh().open();
  else { $("#modalBox").className = "modal-box quiz-modal"; $("#modal").classList.add("open"); document.body.style.overflow = "hidden"; }
  renderQuiz();
}
function renderQuiz() {
  const steps = quizSteps(), st = steps[quiz.step];
  if (!st) { if (quiz.run) quiz.run.done = true; return quizResult(); }
  qTrackStep(st);
  const val = quiz.a[st.id], on = (k) => (st.multi ? (val || []).includes(k) : val === k);
  const body = st.contact
    ? `<form class="qz-contact" novalidate>
        <label>Ваше імʼя<input name="name" value="${esc(quiz.name)}" autocomplete="name"></label>
        <label>Номер телефону *<input name="phone" type="tel" inputmode="tel" value="${esc(quiz.phone)}" placeholder="+380" autocomplete="tel"></label>
        <label class="check"><input type="checkbox" name="agree" checked> Погоджуюсь на обробку персональних даних. Інформація конфіденційна.</label>
        <div class="qz-err"></div>
        <div class="qz-nav"><button type="button" class="btn btn-out btn-sm" data-nav="back">← Назад</button><button class="btn btn-main btn-sm" type="submit">Показати результат</button><button type="button" class="btn btn-out btn-sm" data-nophone="1">Пропустити</button></div>
        <div class="qz-skip-note">Не готові ділитися контактом? Натисніть «Пропустити» — ми просто покажемо фахівців.</div></form>`
    : `<div class="qz-opts ${st.multi ? "multi" : ""}">${st.opts.map(([k, t]) => `<button class="qz-opt ${on(k) ? "on" : ""}" data-k="${k}"><span>${t}</span><i></i></button>`).join("")}</div>
      <div class="qz-nav">${quiz.step ? `<button class="btn btn-out btn-sm" data-nav="back">← Назад</button>` : "<span></span>"}
      ${st.multi ? `<button class="btn btn-main btn-sm" data-nav="next" ${val && val.length ? "" : "disabled style='opacity:.5'"}>Далі →</button>` : ""}</div>`;
  qRoot().innerHTML = `${qClose()}<div class="qz">
    <div class="qz-progress"><i style="width:${Math.round((quiz.step / steps.length) * 100)}%"></i></div>
    <div class="qz-step">Крок ${quiz.step + 1} з ${steps.length}</div>
    <h3>${st.q}</h3><div class="hint">${st.hint || "&nbsp;"}</div>${body}</div>`;
  const form = qRoot().querySelector(".qz-contact");
  if (form) form.onsubmit = (e) => {
    e.preventDefault();
    quiz.name = form.name.value.trim(); quiz.phone = form.phone.value.trim();
    const err = (t) => { form.querySelector(".qz-err").textContent = t; };
    const r = quiz.run, bad = (t, why) => { if (r && !r.contactErr) { r.contactErr = true; track("quiz_contact_err", why); } err(t); };
    if (quiz.phone.replace(/\D/g, "").length < 9) return bad("Будь ласка, вкажіть номер телефону.", quiz.phone ? "Неповний номер" : "Без номера");
    if (!form.agree.checked) return bad("Потрібна згода на обробку даних.", "Без згоди на обробку даних");
    track("quiz_contact", quiz.name ? "З імʼям" : "Без імені"); quiz.noContact = false;
    quiz.step++; renderQuiz();
  };
  qRoot().onclick = (e) => {
    if (e.target.closest("[data-nophone]")) {
      track("quiz_nophone", "Натиснули «Пропустити» (без контакту)");
      quiz.noContact = true; quiz.phone = ""; quiz.step++; return renderQuiz();
    }
    const o = e.target.closest(".qz-opt"), n = e.target.closest("[data-nav]");
    if (o) {
      const k = o.dataset.k;
      if (st.multi) {
        const arr = new Set(quiz.a[st.id] || []);
        if (arr.has(k)) arr.delete(k); else if (EXCLUSIVE.includes(k)) arr.clear(), arr.add(k); else EXCLUSIVE.forEach((x) => arr.delete(x)), arr.add(k);
        quiz.a[st.id] = [...arr]; renderQuiz();
      } else { quiz.a[st.id] = k; qTrackAnswer(st); quiz.step++; renderQuiz(); }
    }
    if (n) { if (form) { quiz.name = form.name.value.trim(); quiz.phone = form.phone.value.trim(); } if (n.dataset.nav === "next" && st.multi) qTrackAnswer(st); quiz.step += n.dataset.nav === "back" ? -1 : 1; renderQuiz(); }
  };
}
const slotKind = (x) => { const wd = (x.date.getDay() + 6) % 7, h = +x.time.slice(0, 2); return wd >= 5 ? "weekend" : h < 12 ? "morning" : h < 17 ? "day" : "evening"; };
function scoreSpecialist(s, a) {
  const text = spText(s) + " " + (s.approach || "").toLowerCase(), why = [], warn = [];
  let score = 0, max = 0;
  // що турбує
  (a.concern || []).filter((k) => k !== "other").forEach((k) => {
    const [, t, re] = CONCERNS.find((o) => o[0] === k); max += 3;
    if (re.test(text)) { score += 3; why.push(t.split(/[,;]/)[0].toLowerCase()); }
  });
  // що потрібно
  (a.need || []).forEach((k) => { const [, , re] = NEEDS.find((o) => o[0] === k); if (re) { max += 1; if (re.test(text + " " + s.prices.map((p) => p.service || "").join(" ").toLowerCase())) score += 1; } });
  // для кого / вік
  const cl = s.clients.join(" ").toLowerCase();
  if (a.who === "pair" && !/пар/.test(cl)) return null;
  if (a.who === "family" && !/сімʼ|сім'|сімей|батьк/.test(cl + " " + text)) return null;
  if ((a.who === "teen" || a.age === "14") && !/підліт|16\+/.test(cl)) return null;
  if (a.who === "pair" || a.who === "family" || a.who === "teen") score += 2, max += 2, why.push(a.who === "pair" ? "працює з парами" : a.who === "family" ? "працює з сімʼями" : "працює з підлітками");
  // формат
  const f = s.formats.join(" ").toLowerCase(), off = /офлайн/.test(f), onl = /онлайн/.test(f);
  if (a.format === "offline" && !off) return null;
  if (a.format === "online" && !onl) return null;
  if (a.format === "hybrid") { max += 2; if (off && onl) { score += 2; why.push("офлайн і онлайн"); } else warn.push(off ? "лише офлайн" : "лише онлайн"); }
  // бюджет (проміжок)
  // ціна сесії: індивідуальна консультація (перший пункт прайсу), для пари — парна сесія; МАК і діагностику не враховуємо
  const list = s.prices.filter((p) => !isDiag(p) && p.price != null);
  const pairP = list.find((p) => /парн/i.test(p.service));
  const price = (a.who === "pair" && pairP ? pairP : list[0] || { price: Math.min(...known(s)) }).price;
  if (a.budget && a.budget !== "any") {
    const [lo, hi] = a.budget.split("-").map(Number);
    if (price >= lo && price <= hi) why.push(`${money(price)} за сесію`);
    else warn.push(`${price > hi ? "трохи вище" : "нижче"} за ваш бюджет — ${money(price)}`);
  }
  // підхід
  const m = { cbt: /кпт|когнітивн|доказов/, gestalt: /гештальт/, art: /арт|мак|творч|позитивн/ }[a.method];
  if (m) { max += 2; if (m.test(text)) { score += 2; why.push({ cbt: "КПТ", gestalt: "гештальт", art: "творчі методи" }[a.method]); } }
  // вільний час
  if (s.status === "full") warn.push("зараз лист очікування");
  const times = (a.time || []).filter((t) => t !== "anytime");
  if (times.length && SCHEDULE && SCHEDULE.length) {
    max += 2; if (slotsOf(s).some((x) => x.free && times.includes(slotKind(x)) && (a.format !== "offline" || x.mode !== "online") && (a.format !== "online" || x.mode !== "inperson"))) { score += 2; why.push("є вільні вікна у зручний час"); }
  }
  if (s.status !== "full") score += 0.5;
  max += 0.5;
  return { s, price, pct: max > 1 ? Math.round((score / max) * 100) : null, why, warn };
}
// вибір фахівців з урахуванням бюджету: спершу ті, чия ціна в обраному діапазоні;
// якщо таких менше трьох — доповнюємо найближчими за ціною (а не найдорожчими чи найдешевшими)
function quizPick(a) {
  const all = SPECIALISTS.map((s) => scoreSpecialist(s, a)).filter(Boolean);
  const byPct = (x, y) => (y.pct || 0) - (x.pct || 0);
  if (!a.budget || a.budget === "any") return all.sort(byPct).slice(0, 3);
  const [lo, hi] = a.budget.split("-").map(Number);
  const dist = (r) => (r.price < lo ? lo - r.price : r.price > hi ? r.price - hi : 0);
  const inRange = all.filter((r) => !dist(r)).sort(byPct);
  const near = all.filter((r) => dist(r)).sort((x, y) => dist(x) - dist(y) || byPct(x, y));
  return inRange.concat(near).slice(0, 3);
}
function quizAnswers() {
  return quizSteps().filter((st) => !st.contact && st.id !== "mode").map((st) => {
    const v = [].concat(quiz.a[st.id] || []).map((k) => (st.opts.find((o) => o[0] === k) || [, k])[1]).join(", ");
    return v ? [st.q.replace("?", ""), v] : null;
  }).filter(Boolean);
}
function quizSummary() { return "Відповіді з опитування: " + quizAnswers().map(([q, v]) => `${q} — ${v}`).join("; "); }
async function quizSend(res, extra) {
  const text = extra ? [extra, `Імʼя: ${quiz.name || "—"}`, `Телефон: ${quiz.phone}`].join("\n") : [
    "🧭 Опитування «Підбір спеціаліста»",
    `Імʼя: ${quiz.name || "—"}`, quiz.noContact ? "⏭ Натиснули «Пропустити» — контакт не залишили" : `Телефон: ${quiz.phone}`,
    quiz.a.mode === "pick" ? "❗ Просить підібрати спеціаліста" : "Хоче обрати сам(а) — показали варіанти",
    "", ...quizAnswers().map(([q, v]) => `• ${q}: ${v}`), "",
    "Сайт порадив: " + (res.length ? res.map((r, i) => `${i + 1}) ${r.s.name}${r.pct == null ? "" : " — " + r.pct + "%"}`).join("; ") : "збігів немає"),
  ].join("\n");
  quiz.lastText = text;
  if (location.protocol === "file:") return true;
  try {
    const r = await fetch(SEND_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.ok !== false;
  } catch { return false; }
}
// якщо автоматично надіслати не вдалося: копіюємо відповіді й відкриваємо Telegram адміністратора
function quizFallback() {
  return `Відповіді не вдалося надіслати автоматично. <a href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener" onclick="quizCopy()"><b>Надішліть їх нам у Telegram</b></a> — ми скопіюємо текст, вам лишиться лише вставити.`;
}
function quizCopy() {
  track("quiz_tg_fallback", "Не надіслалось — Telegram");
  try { navigator.clipboard.writeText(quiz.lastText || quizSummary()); } catch {}
}
async function quizResult() {
  const a = quiz.a;
  const res = quizPick(a);
  track("quiz_done", res[0] ? res[0].s.name : "без збігів");
  qRoot().innerHTML = `${qClose()}<div class="qz"><div class="qz-progress"><i style="width:100%"></i></div><h3>Підбираємо…</h3></div>`;
  const nc = quiz.noContact;
  const sent = await quizSend(res);
  const pick = a.mode === "pick" && !nc;
  const tg = `<a href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener">Telegram</a>`;
  const head = nc
    ? `<h3>Вам можуть підійти</h3><div class="hint">Записатися можна самостійно — кнопкою під фахівцем. Якщо захочете порадитися, напишіть нам у ${tg}, коли будете готові.</div>`
    : pick
    ? `<h3>Дякуємо${quiz.name ? ", " + esc(quiz.name) : ""}!</h3><div class="hint">${sent ? "Ваші відповіді отримав адміністратор — він зателефонує або напише вам протягом дня й запропонує спеціаліста." : quizFallback()} Ось хто, найімовірніше, вам підійде:</div>`
    : `<h3>Вам можуть підійти</h3><div class="hint">${sent ? "Результат також отримав адміністратор — якщо захочете, він допоможе з вибором і часом. " : quizFallback() + " "}Перша зустріч — знайомство зі знижкою, вона ні до чого не зобовʼязує.</div>`;
  qRoot().innerHTML = `${qClose()}<div class="qz">
    <div class="qz-progress"><i style="width:100%"></i></div>
    <div class="qz-step">Результат</div>${head}
    ${res.length ? "" : `<div class="hint">Точного збігу немає — адміністратор підбере спеціаліста вручну.</div>`}
    <div class="qz-res">${res.map((r, i) => `<div class="qz-card ${i ? "" : "best"}">${photoHTML(r.s)}<div>
      <h4>${esc(r.s.name)}</h4>${r.pct == null || r.pct < 50 ? "" : `<span class="qz-match">${i ? "" : "Найкращий збіг · "}${r.pct}%</span>`}
      <div class="qz-why">${r.why.length ? "Підходить: <b>" + esc(r.why.join(", ")) + "</b>" : esc(r.s.subtitle || "")}${r.warn.length ? `<br><span style="color:var(--busy)">${esc(r.warn.join(" · "))}</span>` : ""}</div>
      <div class="row">${pick ? "" : `<button class="btn btn-main btn-sm" data-book="${r.s.id}">Записатися</button>`}<button class="btn btn-out btn-sm" data-more="${r.s.id}">Детальніше</button></div></div></div>`).join("")}</div>
    <div class="qz-alt">
      <div class="qz-alt-t">Не те, що шукали?</div>
      <div class="row"><button class="btn btn-out btn-sm" data-nav="all">Показати всіх фахівців</button>${pick ? "" : nc ? `<a class="btn btn-out btn-sm" href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener">Написати в Telegram</a>` : `<button class="btn btn-out btn-sm" data-nav="admin">Звʼязатися з адміністратором</button>`}</div>
      <div class="qz-alt-msg"></div>
    </div>
    <div class="qz-nav"><button class="btn btn-out btn-sm" data-nav="restart">Пройти ще раз</button>${pick ? `<button class="btn btn-main btn-sm" data-nav="done">Готово</button>` : ""}</div></div>`;
  qRoot().onclick = (e) => {
    const b = e.target.closest("[data-book]"), mo = e.target.closest("[data-more]"), n = e.target.closest("[data-nav]");
    if (b) track("quiz_book", (SPECIALISTS.find((x) => x.id === b.dataset.book) || {}).name || "");
    if (b) { if (qh().book) qh().book(b.dataset.book, b, res); else { qRoot().onclick = null; bookSpec(b.dataset.book); const f = $("#bookForm"); f.request.value = quizSummary(); if (quiz.name) f.name.value = quiz.name; f.contact.value = quiz.phone; } }
    if (mo) { if (qh().more) qh().more(mo.dataset.more); else { qRoot().onclick = null; openModal(mo.dataset.more); } }
    if (n && n.dataset.nav === "done") { if (qh().close) qh().close(); else closeModal(); }
    if (n && n.dataset.nav === "restart") openQuiz();
    if (n && n.dataset.nav === "all") { track("quiz_all", "Показати всіх"); if (qh().all) qh().all(); else { closeModal(); $("#specialists").scrollIntoView(); } }
    if (n && n.dataset.nav === "admin") {
      n.disabled = true; track("quiz_admin", "Звʼязатися з адміністратором");
      quizSend(res, "📞 Після опитування просить звʼязатися з адміністратором (запропоновані спеціалісти не підійшли)").then((ok) => {
        qRoot().querySelector(".qz-alt-msg").innerHTML = ok
          ? `Дякуємо! Адміністратор звʼяжеться з вами за номером ${esc(quiz.phone)} найближчим часом. Або напишіть нам у <a href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener">Telegram</a>.`
          : quizFallback();
        n.textContent = ok ? "Запит надіслано ✓" : "Звʼязатися з адміністратором"; n.disabled = ok;
      });
    }
  };
}

