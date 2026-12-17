// Спільна логіка сторінок подій «Метаморфози».
// Запис: 1) зберігаємо бронь у кабінеті (/admin → Записи на події) через функцію api,
//        2) надсилаємо заявку в Telegram через функцію send (BOT_TOKEN / ADMIN_CHAT_ID).
// Вільні місця підтягуються наживо з кабінету (api?a=event-seats).
(function () {
  var EV = window.EVENTS || {};
  // window.MF_CFG — для окремого сайту подій: заявки йдуть у функцію send основного сайту «Метаморфози»
  var CFG = window.MF_CFG || {};
  var API = CFG.api === undefined ? '/.netlify/functions/api' : CFG.api;      // null — без кабінету й лічильника
  var SEND = CFG.send || '/.netlify/functions/send';
  var TRACK = CFG.track === undefined ? API && API + '?a=track' : CFG.track;
  var REGISTER = CFG.noCors ? null : '/.netlify/functions/register';
  var IG = 'https://www.instagram.com/metamorphosis_space_kyiv/';
  var DOW = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var MON = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var LEFT = {}; // slug -> {seats, left, next, dates: {YYYY-MM-DD: {seats, left}}} — з кабінету, окремо на кожну дату

  function d(iso) { var p = iso.split('@')[0].split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dd2(iso) { var x = d(iso); return x.getDate() + '.' + ('0' + (x.getMonth() + 1)).slice(-2); }
  function isPast(iso) { return d(iso) < today; }
  function human(iso, time) { var x = d(iso); return x.getDate() + ' ' + MON[x.getMonth()] + ' (' + DOW[x.getDay()] + ')' + (time ? ', ' + time : ''); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }
  // статистика в /admin основного сайту: лише події, які він уже приймає; підпис «Події:» відрізняє цей сайт
  // CFG.site — окремий сайт подій: окрема статистика в /admin («Сайт подій»), події йдуть пачками
  var SITE = CFG.site || '', queue = [], qTimer = 0;
  function flushTrack() {
    clearTimeout(qTimer); qTimer = 0;
    if (!queue.length) return;
    var batch = queue.splice(0, 50);
    try { navigator.sendBeacon(TRACK, new Blob([JSON.stringify({ site: SITE, batch: batch })], { type: 'text/plain' })); } catch (x) {}
  }
  function track(e, label, extra) {
    if (!TRACK || location.protocol === 'file:') return;
    var body = { e: e, label: String(label || '').slice(0, 80) };
    for (var k in extra || {}) body[k] = extra[k];
    if (SITE) { queue.push(body); if (!qTimer) qTimer = setTimeout(flushTrack, 1500); return; }
    try { navigator.sendBeacon(TRACK, new Blob([JSON.stringify(body)], { type: 'text/plain' })); } catch (x) {}
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushTrack(); });
  addEventListener('pagehide', flushTrack);
  // простий запит (text/plain) з keepalive: не обривається, навіть якщо сторінка закриється (перехід на оплату)
  function postJSON(url, body) {
    return fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }

  // ---------- аналітика ----------
  // Google Analytics 4 (тег у <head>) + лічильники основного сайту (/admin) + джерело в кожній заявці в Telegram.
  function ga(name, params) { try { if (window.gtag) gtag('event', name, params || {}); } catch (x) {} }
  var qs = new URLSearchParams(location.search), ref = document.referrer;
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].map(function (k) { return qs.get(k); }).filter(Boolean).join(' / ');
  var us = (qs.get('utm_source') || '').toLowerCase();
  var SRC = /instagram/i.test(ref) || /^(ig|instagram)/.test(us) ? 'Instagram'
    : /facebook|fb\./i.test(ref) || /^(fb|facebook|meta)/.test(us) ? 'Facebook'
    : /t\.me|telegram/i.test(ref) || /^(tg|telegram)/.test(us) ? 'Telegram'
    : /^qr/.test(us) ? 'QR-код' : /google\./i.test(ref) ? 'Google'
    : ref && ref.indexOf(location.origin) !== 0 ? 'Інше (' + ref.replace(/^https?:\/\//, '').split('/')[0] + ')' : 'Пряме';
  // перше джерело зберігаємо на сесію: людина могла прийти з Instagram і перейти на іншу сторінку
  try {
    if (SRC.indexOf('Пряме') === 0 && !UTM && sessionStorage.getItem('mf_src')) { SRC = sessionStorage.getItem('mf_src'); UTM = sessionStorage.getItem('mf_utm') || ''; }
    else { sessionStorage.setItem('mf_src', SRC); sessionStorage.setItem('mf_utm', UTM); }
  } catch (x) {}
  var VISITS = 1; try { VISITS = +localStorage.getItem('mf_visits') + 1; localStorage.setItem('mf_visits', VISITS); } catch (x) {}
  var newToday = true; try { var dk = new Date().toISOString().slice(0, 10); newToday = localStorage.getItem('mf_seen_ev') !== dk; localStorage.setItem('mf_seen_ev', dk); } catch (x) {}
  var ADMIN_SRC = SRC.indexOf('Інше') === 0 ? 'Інше' : SRC; // назви джерел, які знає /admin
  if (SITE) track('page_view', '', { src: ADMIN_SRC, newVisitor: newToday });
  var ad = qs.get('utm_content') || qs.get('utm_campaign'); if (ad && SITE) track('ev_ad', ad);
  var PAGE_EV = EV[window.PAGE];
  if (PAGE_EV) {
    ga('view_item', { item_name: PAGE_EV.title, item_category: PAGE_EV.kind, source: SRC });
    track('event_open', PAGE_EV.title);
  } else {
    ga('view_item_list', { item_list_name: 'Календар подій', source: SRC });
    track('qr_podii', 'Календар подій');
  }
  // глибина прокрутки 25/50/75/100%
  var marks = [25, 50, 75, 100], seenM = {};
  addEventListener('scroll', function () {
    var h = document.documentElement, pct = ((h.scrollTop + innerHeight) / h.scrollHeight) * 100;
    marks.forEach(function (m) { if (pct >= m - 2 && !seenM[m]) { seenM[m] = 1; ga('scroll_depth', { percent: m, page: window.PAGE }); if (SITE) track('ev_scroll', m + '%'); } });
  }, { passive: true });
  // час на сторінці (лише поки вкладка видима)
  var since = document.visibilityState === 'visible' ? Date.now() : 0, total = 0, sentT = 0;
  function flushTime() {
    if (since) { total += (Date.now() - since) / 1000; since = 0; }
    var t = Math.round(total); if (t > sentT + 4) { ga('time_on_page', { seconds: t, page: window.PAGE }); if (SITE) track('time', '', { total: Math.min(t, 3600), prev: sentT }); sentT = t; }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushTime(); else since = Date.now(); });
  addEventListener('pagehide', flushTime);
  // кліки: Instagram, мапа, переходи з календаря на сторінки подій
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    var h = a.getAttribute('href') || '';
    setTimeout(flushTrack, 0); // перехід на іншу сторінку — надіслати накопичене одразу
    if (/instagram\.com/.test(h)) { ga('instagram_click', { page: window.PAGE }); track('instagram_click', (EV[window.PAGE] || {}).title || 'Календар'); }
    else if (/google\.com\/maps/.test(h)) { ga('map_click', { page: window.PAGE }); track('map_click', (EV[window.PAGE] || {}).title || 'Календар'); }
    else if (a.closest('.month,.list,.progs')) ga('select_item', { item_name: a.textContent.trim().slice(0, 60), item_list_name: 'Календар' });
  });

  // ---------- минулі дати, найближча подія ----------
  document.querySelectorAll('[data-date]').forEach(function (el) {
    if (el.classList.contains('row') || el.classList.contains('date') || el.classList.contains('slot')) { if (isPast(el.getAttribute('data-date'))) el.classList.add('past'); }
  });
  var rows = [].slice.call(document.querySelectorAll('.row[data-date]'));
  // найближча зустріч, на яку ще можна записатися (повні пропускаємо; оновлюється, коли прийдуть місця з кабінету)
  var next = rows.filter(function (r) { return !r.classList.contains('past'); })[0];
  if (next) next.classList.add('is-next');
  var nb = document.getElementById('next-box');
  if (nb && next) {
    nb.querySelector('b').textContent = next.querySelector('.d').textContent;
    nb.querySelector('strong').textContent = next.getAttribute('data-title');
    nb.querySelector('em').textContent = next.getAttribute('data-when');
    nb.querySelector('.btn').setAttribute('data-reg', next.getAttribute('data-slug'));
    nb.querySelector('.btn').setAttribute('data-date', next.getAttribute('data-date'));
    nb.hidden = false;
  }
  var td = document.querySelector('.month .c[data-day="' + today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2) + '"]');
  if (td) td.classList.add('today');

  // ---------- вільні місця наживо ----------
  // кількість вільних місць на сайті не показуємо — лише позначку, коли дата повна
  function seatsLabel(s) { return s && s.left <= 0 ? 'Місць немає · лист очікування' : null; }
  function allFull(slug) {
    var up = (EV[slug] ? EV[slug].dates : []).filter(function (x) { return !isPast(x.date); });
    return up.length > 0 && up.every(function (x) { return isFull(slug, x.date); });
  }
  // позначка «full» у даних сайту — запасна: діє, лише поки немає даних з кабінету.
  // Головне джерело — /admin: збільшили там місця, і запис на цю групу знову відкрито.
  function applyStatic(slug, j) {
    j = j || { dates: {} }; j.dates = j.dates || {};
    (EV[slug] ? EV[slug].dates : []).forEach(function (x) {
      if (x.full && !j.dates[x.date]) j.dates[x.date] = { seats: 0, left: 0 };
      if (x.last && !j.dates[x.date]) j.dates[x.date] = { seats: 0, left: 1 };
    });
    return j;
  }
  function dateSeats(slug, iso) { var s = LEFT[slug]; return s && s.dates && s.dates[iso] ? s.dates[iso] : null; }
  function paintSeats(slug) {
    var s = LEFT[slug]; if (!s) return;
    document.querySelectorAll('[data-seats="' + slug + '"]').forEach(function (el) {
      var iso = el.getAttribute('data-sdate'), full = iso ? !!seatsLabel(dateSeats(slug, iso)) : allFull(slug);
      if (!el.dataset.orig) el.dataset.orig = el.textContent;
      var alt = full && iso ? altFor(slug, iso) : null;
      var one = !full && iso && (dateSeats(slug, iso) || {}).left === 1;
      el.textContent = full ? (alt ? 'Місць немає · є група о ' + startOf(alt) : 'Місць немає · лист очікування') : one ? 'Останнє місце!' : el.dataset.orig;
      el.classList.toggle('last', !!one);
      el.classList.toggle('full', full);
    });
    if (cur && cur.slug === slug && modal && modal.classList.contains('open')) renderDates(slug, cur.date);
  }
  function setSeats(slug, j) { if (j && typeof j.left === 'number') { LEFT[slug] = applyStatic(slug, j); paintSeats(slug); pickNext(); } }
  function pickNext() {
    var nbx = document.getElementById('next-box'); if (!nbx) return;
    var rs = [].slice.call(document.querySelectorAll('.row[data-date]')).filter(function (r) { return !r.classList.contains('past'); });
    rs.forEach(function (r) { r.classList.remove('is-next'); });
    var n = rs.filter(function (r) { return !isFull(r.getAttribute('data-slug'), r.getAttribute('data-date')); })[0];
    if (!n) { nbx.hidden = true; return; }
    n.classList.add('is-next');
    nbx.querySelector('b').textContent = n.querySelector('.d').textContent;
    nbx.querySelector('strong').textContent = n.getAttribute('data-title');
    nbx.querySelector('em').textContent = n.getAttribute('data-when');
    nbx.querySelector('.btn').setAttribute('data-reg', n.getAttribute('data-slug'));
    nbx.querySelector('.btn').setAttribute('data-date', n.getAttribute('data-date'));
    nbx.hidden = false;
  }
  Object.keys(EV).forEach(function (k) { if (EV[k].dates.some(function (x) { return x.full || x.last; })) { LEFT[k] = applyStatic(k, null); paintSeats(k); } });
  pickNext();
  function loadSeats(only) {
    if (!API) return Promise.resolve();
    var slugs = {};
    document.querySelectorAll('[data-seats]').forEach(function (el) { slugs[el.getAttribute('data-seats')] = 1; });
    if (only) slugs = {}, slugs[only] = 1;
    var one = function (slug) {
      return fetch(API + '?a=event-seats&slug=' + encodeURIComponent(slug)).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok) setSeats(slug, j); }).catch(function () {});
    };
    if (only || Object.keys(slugs).length < 2) return Promise.all(Object.keys(slugs).map(one));
    return fetch(API + '?a=event-seats&slug=all').then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok || !j.events) throw 0; Object.keys(j.events).forEach(function (k) { setSeats(k, j.events[k]); }); })
      .catch(function () { return Promise.all(Object.keys(slugs).map(one)); });
  }
  var modal = document.getElementById('reg'), cur = { slug: null, date: null };
  loadSeats();

  // ---------- вікно запису ----------
  // «Забронювати місце» — звичайне посилання на сторінку оплати 50% (браузер відкриває його сам, однаково скрізь,
  // включно з Instagram і iPhone); бронь і заявка в Telegram відправляються паралельно й не обриваються.
  // Далі «Я оплатив(ла)» → «Щиро дякуємо, ваше місце заброньовано». «Спершу зв'яжіться зі мною» — без оплати.
  if (!modal) return;
  var form = modal.querySelector('form'), errBox = modal.querySelector('.msg-err');
  var stepPay = modal.querySelector('.step-pay'), stepDone = modal.querySelector('.step-done');
  var selEv = modal.querySelector('#reg-ev'), evWrap = modal.querySelector('.ev-wrap'), pick = modal.querySelector('.pick');
  var nameI = modal.querySelector('#reg-name'), contI = modal.querySelector('#reg-contact'), noteI = modal.querySelector('#reg-note');
  var payGo = modal.querySelector('.paygo'), callGo = modal.querySelector('.callgo'), callHint = modal.querySelector('.call-hint');
  var formStarted = false, busy = false;
  form.addEventListener('input', function () { if (formStarted) return; formStarted = true; ga('form_start', { item_name: EV[cur.slug].title }); track('event_register', EV[cur.slug].title); });
  var DOW_FULL = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота'];
  function halfOf(ev) { return Math.round((parseInt(ev.price, 10) || 0) / 2); }
  // подія з урахуванням конкретної зустрічі: у зустрічі може бути своя ціна, ведуча й посилання на оплату
  function sv(slug, key) {
    var e = EV[slug], x = key ? (e.dates.filter(function (y) { return y.date === key; })[0] || {}) : {};
    var o = {}; for (var k in e) o[k] = e[k];
    if (x.price) o.price = x.price; if (x.host) o.host = x.host; if (x.pay) o.pay = x.pay;
    o.tgPrice = x.tg_price || o.price; // ціна для Telegram (на сайті може бути прихована)
    return o;
  }
  function z(n) { return ('0' + n).slice(-2); }

  function renderDates(slug, wanted) {
    var e = EV[slug]; pick.innerHTML = ''; cur.slug = slug; cur.date = null;
    modal.querySelector('.ev').textContent = e.kind;
    modal.querySelector('#reg-h').textContent = e.title;
    var s = LEFT[slug];
    modal.querySelector('.meta').innerHTML = (e.price ? '<b>' + e.price + '</b> · ' : '') + e.seatsText;
    var first = null, firstFree = null;
    e.dates.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button';
      var dd = d(x.date), ds = dateSeats(slug, x.date);
      var seatTxt = ds && ds.left <= 0 ? '<i class="full">місць немає</i>' : ds && ds.left === 1 ? '<i class="newg">останнє місце</i>' : x.new ? '<i class="newg">нова група</i>' : '';
      if (x.host || x.price) seatTxt += '<i>' + [x.host ? x.host.split(' ')[0] : '', x.price || ''].filter(Boolean).join(' · ') + '</i>';
      b.innerHTML = '<b>' + dd.getDate() + '.' + z(dd.getMonth() + 1) + '</b><span>' + DOW[dd.getDay()] + ', ' + x.time + '</span>' + seatTxt;
      b.setAttribute('aria-pressed', 'false');
      if (isPast(x.date)) b.disabled = true;
      else { if (!first) first = x.date; if (!firstFree && !(ds && ds.left <= 0)) firstFree = x.date; }
      b.onclick = function () { choose(x.date); };
      b.dataset.v = x.date; pick.appendChild(b);
    });
    choose(wanted && !isPast(wanted) ? wanted : firstFree || first);
  }
  function isFull(slug, iso) { var ds = dateSeats(slug, iso); return !!(ds && ds.left <= 0); }
  function dateOf(slug, key) { return EV[slug].dates.filter(function (x) { return x.date === key; })[0]; }
  function startOf(x) { return (x.time.match(/\d{1,2}:\d{2}/) || [x.time])[0]; }
  // інша група з вільними місцями: спершу того самого дня
  function altFor(slug, key) {
    var day = key.split('@')[0], c = EV[slug].dates.filter(function (x) { return x.date !== key && !isPast(x.date) && !isFull(slug, x.date); });
    return c.filter(function (x) { return x.date.split('@')[0] === day; })[0] || null;
  }
  function choose(iso) {
    cur.date = iso;
    pick.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === iso ? 'true' : 'false'); });
    var e = sv(cur.slug, iso), full = iso && isFull(cur.slug, iso), alt = full ? altFor(cur.slug, iso) : null;
    var payE = alt ? sv(cur.slug, alt.date) : e, half = halfOf(payE);
    var payMode = (!full || alt) && !!payE.pay;
    modal.querySelector('.meta').innerHTML = (e.price ? '<b>' + e.price + '</b> · ' : '') + (e.host ? 'веде ' + e.host : e.seatsText);
    // головна кнопка — справжнє посилання на оплату цієї зустрічі
    payGo.href = payMode ? payE.pay : '#';
    if (payMode) { payGo.target = '_blank'; } else { payGo.removeAttribute('target'); }
    var note = modal.querySelector('.full-note'), x = dateOf(cur.slug, iso), dx = d(iso);
    if (full && alt) {
      // «на 12:00 місць немає, але відкрили ще одну групу на 16:00»
      note.innerHTML = '😔 На жаль, на <b>' + dx.getDate() + ' ' + MON[dx.getMonth()] + ' о ' + startOf(x) + '</b> місць уже немає, але ми відкрили ще одну групу на <b>' + startOf(alt) + '</b> 🌿';
      payGo.textContent = 'Забронювати на ' + startOf(alt);
      modal.querySelector('.pay-hint').textContent = 'Відкриється сторінка передоплати 50%' + (half ? ' · ' + half + ' грн' : '') + '. Решту оплачуєте на зустрічі.';
      callGo.textContent = 'Мені підходить лише ' + startOf(x);
      callHint.textContent = 'Ми зв\'яжемося з вами і запропонуємо місце, якщо воно звільниться';
      callGo.hidden = callHint.hidden = false;
    } else {
      note.textContent = 'На цю дату місць уже немає. Залиште заявку: ми напишемо, якщо місце звільниться.';
      payGo.textContent = full ? 'Записатися в лист очікування' : 'Забронювати місце';
      modal.querySelector('.pay-hint').textContent = payMode ? 'Відкриється сторінка передоплати 50%' + (half ? ' · ' + half + ' грн' : '') + '. Решту оплачуєте на зустрічі.' : '';
      callGo.textContent = 'Спершу зв\'яжіться зі мною (без оплати)';
      callHint.textContent = 'Адміністратор напише вам, відповість на питання й підтвердить запис';
      callGo.hidden = callHint.hidden = !payMode;
    }
    note.hidden = !full;
  }
  function show(step) { form.hidden = step !== 'form'; stepPay.hidden = step !== 'pay'; stepDone.hidden = step !== 'done'; modal.querySelector('.sheet').scrollTop = 0; }
  function open(slug, date) {
    show('form'); errBox.hidden = true;
    if (selEv) { evWrap.hidden = !!slug; if (!slug) slug = selEv.value; selEv.value = slug; }
    renderDates(slug, date);
    nameI.value = nameI.value || store('mf_name'); contI.value = contI.value || store('mf_contact');
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { (nameI.value ? (contI.value ? payGo : contI) : nameI).focus(); }, 60);
    track('event_book_click', EV[slug].title);
    ga('begin_checkout', { item_name: EV[slug].title, currency: 'UAH', value: parseInt(EV[slug].price, 10) || 0, source: SRC });
    formStarted = false;
  }
  function close() { modal.classList.remove('open'); document.body.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-reg]');
    if (t) { e.preventDefault(); open(t.getAttribute('data-reg') || null, t.getAttribute('data-date')); return; }
  });
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('.x,[data-close]')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  if (selEv) selEv.addEventListener('change', function () { renderDates(selEv.value); });
  if (/^#(book|zapys)$/.test(location.hash) && window.PAGE && EV[window.PAGE]) setTimeout(function () { open(window.PAGE); }, 300);

  function sendTG(text) {
    if (CFG.noCors) return fetch(SEND, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ text: text }) });
    return postJSON(SEND, { text: text }).then(function (r) { if (!r.ok) throw 0; });
  }
  function fillDone(ev, iso, mode) {
    var dt = ev.dates.filter(function (x) { return x.date === iso; })[0], x = d(iso);
    stepDone.querySelector('.done-h').textContent = mode === 'wait' ? 'Дякуємо, ви в листі очікування' : mode === 'only' ? 'Дякуємо, ми вас запамʼятали!' : mode === 'call' ? 'Дякуємо, заявку прийнято!' : 'Щиро дякуємо!';
    stepDone.querySelector('.done-sub').textContent = mode === 'pay' ? 'Ваше місце заброньовано' : mode === 'only' ? 'Ми звʼяжемося з вами і запропонуємо місце о ' + startOf(dt) + ', якщо воно звільниться' : mode === 'call' ? 'Адміністратор напише вам найближчим часом і підтвердить запис' : 'Ми напишемо, щойно звільниться місце';
    stepDone.querySelector('.t-ev').textContent = '«' + ev.title + '» · ' + ev.kind.toLowerCase();
    stepDone.querySelector('.t-when').textContent = DOW_FULL[x.getDay()] + ', ' + x.getDate() + ' ' + MON[x.getMonth()] + ' · ' + dt.time;
    stepDone.querySelector('.done-note').textContent = mode === 'pay' ? 'Адміністратор перевірить надходження і, якщо потрібно, напише вам. Решту суми оплатите на зустрічі.' : '';
    var tm = (dt.time.match(/(\d{1,2}):(\d{2})/) || [0, '12', '00']), end = dt.end ? dt.end.split(':') : [String(+tm[1] + 2), tm[2]];
    var ymd = x.getFullYear() + z(x.getMonth() + 1) + z(x.getDate());
    stepDone.querySelector('.gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title + ' · Метаморфоза') +
      '&dates=' + ymd + 'T' + z(tm[1]) + tm[2] + '00/' + ymd + 'T' + z(end[0]) + end[1] + '00&ctz=Europe/Kyiv&location=' + encodeURIComponent('Психологічний простір «Метаморфоза», вул. Первомайського, 5А, Київ');
  }

  // ---------- очікування оплати: переживає перехід на оплату в тому ж вікні (Instagram) і перезавантаження
  function savePending(o) { try { localStorage.setItem('mf_pending', JSON.stringify(o)); } catch (x) {} }
  function clearPending() { try { localStorage.removeItem('mf_pending'); } catch (x) {} }
  function readPending() { try { var o = JSON.parse(localStorage.getItem('mf_pending') || 'null'); return o && Date.now() - o.ts < 3 * 3600e3 && EV[o.slug] ? o : null; } catch (x) { return null; } }
  function enterPay(o) {
    var ev = sv(o.slug, o.date), dt = ev.dates.filter(function (x) { return x.date === o.date; })[0]; if (!dt) return;
    cur.slug = o.slug; cur.date = o.date;
    var when = human(o.date, dt.time), half = halfOf(ev);
    fillDone(ev, o.date, 'pay');
    stepPay.querySelector('.when').textContent = ev.title + ', ' + when;
    stepPay.querySelector('.pay-msg').textContent = 'Внесіть передоплату 50%' + (half ? ' (' + half + ' грн)' : '') + ' на сторінці оплати. Якщо вона не відкрилась, натисніть кнопку нижче. Після оплати натисніть «Я оплатив(ла)».';
    var pa = stepPay.querySelector('.paybtn'); pa.href = ev.pay;
    pa.textContent = 'Оплатити ' + (half ? half + ' грн ' : '') + '(50%)';
    var paid = stepPay.querySelector('.paidbtn');
    paid.disabled = false;
    paid.onclick = function () {
      paid.disabled = true; clearPending();
      sendTG(['✅ «Я оплатив(ла)» — «' + ev.title + '»', '📅 ' + when, '👤 ' + o.name + ' · ' + o.contact,
        '💸 Перевірте надходження передоплати' + (halfOf({ price: ev.tgPrice }) ? ' ' + halfOf({ price: ev.tgPrice }) + ' грн' : '') + ' і підтвердіть запис у кабінеті'].join('\n')).catch(function () {});
      track('event_register', 'Я оплатив(ла) · ' + ev.title); ga('purchase', { item_name: ev.title, currency: 'UAH', value: half }); flushTrack();
      show('done');
    };
    show('pay');
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
  }
  modal.querySelector('.x').addEventListener('click', function () { if (!stepPay.hidden) clearPending(); });
  stepDone.querySelector('[data-close]').addEventListener('click', clearPending);

  // бронь у кабінеті + заявка в Telegram; o = {slug, date, name, contact, comment, mode}
  function doBook(o) {
    var ev = sv(o.slug, o.date), dt = ev.dates.filter(function (x) { return x.date === o.date; })[0];
    var when = human(o.date, dt.time), page = location.href.split('#')[0], half = halfOf({ price: ev.tgPrice }), mode = o.mode;
    var book = mode === 'wait' || mode === 'only' || !API ? Promise.resolve({ ok: false }) :
      postJSON(API + '?a=event-book', { slug: o.slug, date: o.date, name: o.name, contact: o.contact, option: when + (ev.tgPrice ? ' — ' + ev.tgPrice : '') + (mode === 'pay' ? ' · передоплата 50%' : ' · просить звʼязатися'), comment: o.comment || '' })
        .catch(function () { return { ok: false }; });
    return book.then(function (b) {
      if (b._status === 409) { var e409 = new Error('full'); e409.full = b.error; throw e409; }
      var stored = !!b.ok;
      if (stored) loadSeats(o.slug);
      var text = [
        (mode === 'wait' ? '⏳ Лист очікування' : mode === 'only' ? '⏳ Хоче лише цей час (місць немає)' : '🎟 Бронювання') + ' — «' + ev.title + '»',
        '📅 ' + when,
        mode === 'only' ? '🙋 Запропонуйте місце, якщо звільниться (від групи о ' + startOf(altFor(o.slug, o.date) || dt) + ' відмовились)' : '',
        o.from ? '↪️ Обрали нову групу о ' + startOf(dt) + ', бо на ' + startOf(dateOf(o.slug, o.from)) + ' місць немає' : '',
        ev.tgPrice ? '💳 ' + ev.tgPrice : '',
        ev.host ? '👩‍⚕️ Ведуча: ' + ev.host : '',
        mode === 'pay' ? '💸 Перейшли до оплати 50%' + (half ? ' (' + half + ' грн)' : '') + ', чекаємо «Я оплатив(ла)»' : mode === 'call' ? '📞 Просить спершу звʼязатися (без передоплати)' : '',
        'Імʼя: ' + o.name,
        'Контакт: ' + o.contact,
        o.comment ? 'Коментар: ' + o.comment : '',
        stored ? '✅ Запис збережено в кабінеті (/admin → Записи на події)' : '',
        '📊 Джерело: ' + SRC + (UTM ? ' · ' + UTM : '') + (VISITS > 1 ? ' · візит №' + VISITS : ' · перший візит'),
        '🔗 ' + page
      ].filter(Boolean).join('\n');
      return sendTG(text).catch(function () {
        if (!REGISTER) { if (!stored) throw 0; return; }
        return postJSON(REGISTER, { event: ev.title, kind: ev.kind, host: ev.host, price: ev.tgPrice, date: when, name: o.name, contact: o.contact, comment: o.comment, page: page })
          .then(function (r) { if (!r.ok && !stored) throw 0; });
      });
    }).then(function () {
      store('mf_name', o.name); store('mf_contact', o.contact);
      track('form_submit_event', (mode === 'wait' || mode === 'only' ? 'Лист очікування · ' : '') + ev.title + ' · ' + dd2(o.date) + (o.date.indexOf('@') > 0 ? ' ' + startOf(dt) : ''));
      if (!CFG.noCors) track('event_book', (mode === 'wait' ? 'Лист очікування: ' : '') + ev.title + ' · ' + when);
      ga(mode === 'wait' ? 'join_waitlist' : 'generate_lead', { item_name: ev.title, event_date: o.date, currency: 'UAH', value: parseInt(ev.price, 10) || 0, source: SRC, utm: UTM, mode: mode });
      if (mode === 'pay') { track('pay_click', ev.title); ga('add_payment_info', { item_name: ev.title, currency: 'UAH', value: half }); }
      flushTrack();
    });
  }
  function bookError(er, paidMaybe) {
    if (er && er.full) {
      loadSeats(cur.slug).then(function () { renderDates(cur.slug, cur.date); });
      errBox.innerHTML = '😔 ' + er.full + (paidMaybe ? ' Якщо ви вже оплатили, напишіть нам у Telegram <a href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener">@dorosenkoanastasia50</a>: повернемо кошти або перенесемо на іншу дату.' : '');
    } else {
      errBox.innerHTML = 'Не вдалося надіслати заявку 😔 Напишіть нам у директ <a href="' + IG + '" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a> або в Telegram <a href="https://t.me/dorosenkoanastasia50" target="_blank" rel="noopener">@dorosenkoanastasia50</a>, і ми запишемо вас.';
    }
    show('form'); errBox.hidden = false;
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
  }
  function collect(mode) {
    var name = nameI.value.trim(), contact = contI.value.trim();
    nameI.classList.toggle('err', !name); contI.classList.toggle('err', !contact);
    errBox.hidden = true;
    if (!cur.date) { errBox.innerHTML = 'Оберіть, будь ласка, дату.'; errBox.hidden = false; return null; }
    if (!name || !contact) { (name ? contI : nameI).focus(); return null; }
    if (form.querySelector('.hp input').value) return null; // бот
    return { slug: cur.slug, date: cur.date, name: name, contact: contact, comment: noteI ? noteI.value.trim() : '', mode: mode, ts: Date.now(), booked: false };
  }

  // повернулись зі сторінки оплати (Instagram відкриває її в тому ж вікні) — показуємо «Я оплатив(ла)»
  var pend = readPending();
  if (pend && (window.PAGE === pend.slug || window.PAGE === 'podii')) {
    setTimeout(function () { enterPay(pend); }, 150);
    if (!pend.booked) doBook(pend).then(function () { pend.booked = true; savePending(pend); })
      .catch(function (er) { clearPending(); open(pend.slug, pend.date); bookError(er, true); });
  }

  // головна кнопка: браузер САМ відкриває посилання на оплату (без window.open), ми лише відправляємо бронь
  payGo.addEventListener('click', function (e) {
    if (busy) { e.preventDefault(); return; }
    var full = isFull(cur.slug, cur.date), alt = full ? altFor(cur.slug, cur.date) : null;
    var ev = sv(cur.slug, alt ? alt.date : cur.date);
    var mode = full && !alt ? 'wait' : ev.pay ? 'pay' : 'call';
    var from = null;
    if (full && alt) { from = cur.date; cur.date = alt.date; } // «Забронювати на 16:00»
    var o = collect(mode);
    if (!o) { if (from) cur.date = from; e.preventDefault(); return; }
    if (from) { o.from = from; choose(alt.date); payGo.href = ev.pay; }
    if (mode !== 'pay') { e.preventDefault(); runNoPay(o); return; }
    // НЕ preventDefault: посилання відкриється саме (нова вкладка або це ж вікно в Instagram)
    savePending(o);
    doBook(o).then(function () { o.booked = true; savePending(o); })
      .catch(function (er) { clearPending(); bookError(er, true); });
    setTimeout(function () { enterPay(o); }, 30);
  });
  callGo.addEventListener('click', function () {
    var full = isFull(cur.slug, cur.date), alt = full ? altFor(cur.slug, cur.date) : null;
    var o = collect(full && alt ? 'only' : 'call'); // «Мені підходить лише 12:00» або «спершу звʼяжіться»
    if (o) runNoPay(o);
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); payGo.click(); }); // Enter у полі
  function runNoPay(o) {
    busy = true; var b = o.mode === 'call' ? callGo : payGo, lbl = b.textContent; b.textContent = 'Надсилаємо…';
    doBook(o).then(function () { fillDone(EV[o.slug], o.date, o.mode); show('done'); })
      .catch(function (er) { bookError(er, false); })
      .then(function () { busy = false; b.textContent = lbl; });
  }
})();
