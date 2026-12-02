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

  function d(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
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
  function postJSON(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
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
    if (el.classList.contains('row') || el.classList.contains('date')) { if (isPast(el.getAttribute('data-date'))) el.classList.add('past'); }
  });
  var rows = [].slice.call(document.querySelectorAll('.row[data-date]'));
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
  function seatsLabel(s) {
    if (!s) return null;
    if (s.left <= 0) return 'Місць немає · лист очікування';
    if (s.left <= 3) return 'Лишилось лише ' + s.left + ' з ' + s.seats + ' місць';
    return 'Лишилось ' + s.left + ' з ' + s.seats + ' місць';
  }
  function dateSeats(slug, iso) { var s = LEFT[slug]; return s && s.dates && s.dates[iso] ? s.dates[iso] : null; }
  function paintSeats(slug) {
    var s = LEFT[slug]; if (!s) return;
    document.querySelectorAll('[data-seats="' + slug + '"]').forEach(function (el) {
      var iso = el.getAttribute('data-sdate'), t = iso ? seatsLabel(dateSeats(slug, iso)) : seatsLabel(s);
      if (t) { el.textContent = t; el.classList.toggle('full', (iso ? (dateSeats(slug, iso) || {}).left : s.left) <= 0); }
    });
    if (cur && cur.slug === slug && modal && modal.classList.contains('open')) renderDates(slug, cur.date);
  }
  function setSeats(slug, j) { if (j && typeof j.left === 'number') { LEFT[slug] = j; paintSeats(slug); } }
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
  if (!modal) return;
  var form = modal.querySelector('form'), okBox = modal.querySelector('.ok'), errBox = modal.querySelector('.msg-err');
  var selEv = modal.querySelector('#reg-ev'), evWrap = modal.querySelector('.ev-wrap'), pick = modal.querySelector('.pick');
  var nameI = modal.querySelector('#reg-name'), contI = modal.querySelector('#reg-contact'), noteI = modal.querySelector('#reg-note');
  var btn = form.querySelector('button[type=submit]');
  var formStarted = false;
  form.addEventListener('change', function (e) { if (e.target.name === 'how') { var hw = modal.querySelector('.how-wrap'); if (hw) hw.dataset.touched = '1'; submitLabel(); } });
  form.addEventListener('input', function () { if (formStarted) return; formStarted = true; ga('form_start', { item_name: EV[cur.slug].title }); track('event_register', EV[cur.slug].title); });

  function renderDates(slug, wanted) {
    var e = EV[slug]; pick.innerHTML = ''; cur.slug = slug; cur.date = null;
    modal.querySelector('.ev').textContent = e.kind;
    modal.querySelector('h3').textContent = e.title;
    var s = LEFT[slug];
    modal.querySelector('.meta').innerHTML = (e.price ? '<b>' + e.price + '</b> · ' : '') + (s ? 'місця рахуються окремо на кожну дату' : e.seatsText);
    var first = null, firstFree = null;
    e.dates.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button';
      var dd = d(x.date), ds = dateSeats(slug, x.date);
      var seatTxt = ds ? (ds.left <= 0 ? '<i class="full">місць немає</i>' : '<i>вільно ' + ds.left + '</i>') : '';
      b.innerHTML = '<b>' + dd.getDate() + '.' + ('0' + (dd.getMonth() + 1)).slice(-2) + '</b><span>' + DOW[dd.getDay()] + ', ' + x.time + '</span>' + seatTxt;
      b.setAttribute('aria-pressed', 'false');
      if (isPast(x.date)) b.disabled = true;
      else { if (!first) first = x.date; if (!firstFree && !(ds && ds.left <= 0)) firstFree = x.date; }
      b.onclick = function () { choose(x.date); };
      b.dataset.v = x.date; pick.appendChild(b);
    });
    choose(wanted && !isPast(wanted) ? wanted : firstFree || first);
  }
  function isFull(slug, iso) { var ds = dateSeats(slug, iso); return !!(ds && ds.left <= 0); }
  function choose(iso) {
    cur.date = iso;
    pick.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === iso ? 'true' : 'false'); });
    var e = EV[cur.slug], full = iso && isFull(cur.slug, iso);
    // передоплата 50% — лише коли на дату є місця
    var half = Math.round((parseInt(e.price, 10) || 0) / 2), hw = modal.querySelector('.how-wrap');
    if (hw) {
      var canPay = !!e.pay && !full, payI = hw.querySelector('input[value=pay]');
      payI.closest('label').hidden = !canPay;
      if (!canPay) hw.querySelector('input[value=call]').checked = true;
      else if (!hw.dataset.touched) payI.checked = true;
      hw.querySelector('.amt').textContent = half ? '· ' + half + ' грн' : '';
    }
    var note = modal.querySelector('.full-note');
    if (note) note.hidden = !full;
    submitLabel();
  }
  // підпис кнопки: людина одразу бачить, що після заявки відкриється оплата
  function submitLabel() {
    if (!cur.slug) return;
    var full = cur.date && isFull(cur.slug, cur.date), p = form.querySelector('input[name=how][value=pay]');
    var pay = p && p.checked && !p.closest('label').hidden && !!EV[cur.slug].pay;
    btn.textContent = full ? 'Записатися в лист очікування' : pay ? 'Забронювати й перейти до оплати' : 'Забронювати місце';
  }
  function open(slug, date) {
    form.hidden = false; okBox.hidden = true; errBox.hidden = true;
    var hw0 = modal.querySelector('.how-wrap'); if (hw0) delete hw0.dataset.touched;
    if (selEv) { evWrap.hidden = !!slug; if (!slug) slug = selEv.value; selEv.value = slug; }
    renderDates(slug, date);
    nameI.value = nameI.value || store('mf_name'); contI.value = contI.value || store('mf_contact');
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { (nameI.value ? (contI.value ? btn : contI) : nameI).focus(); }, 60);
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
  // посилання з головної сайту: /kino/#book, /rivnovaha/#book …
  if (/^#(book|zapys)$/.test(location.hash) && window.PAGE && EV[window.PAGE]) setTimeout(function () { open(window.PAGE); }, 300);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = nameI.value.trim(), contact = contI.value.trim(), comment = noteI ? noteI.value.trim() : '';
    nameI.classList.toggle('err', !name); contI.classList.toggle('err', !contact);
    errBox.hidden = true;
    if (!cur.date) { errBox.innerHTML = 'Оберіть, будь ласка, дату.'; errBox.hidden = false; return; }
    if (!name || !contact) { (name ? contI : nameI).focus(); return; }
    if (form.querySelector('.hp input').value) return; // бот
    var slug = cur.slug, ev = EV[slug], dt = ev.dates.filter(function (x) { return x.date === cur.date; })[0];
    var when = human(cur.date, dt.time), page = location.href.split('#')[0];
    var waitlist = isFull(slug, cur.date);
    var howI = form.querySelector('input[name=how]:checked'), how = howI ? howI.value : 'call';
    if (!ev.pay || waitlist) how = 'call';
    var half = Math.round((parseInt(ev.price, 10) || 0) / 2);
    btn.disabled = true; var lbl = btn.textContent; btn.textContent = 'Надсилаємо…';

    // 1) бронь у кабінеті «Метаморфози»
    var book = waitlist || !API ? Promise.resolve({ ok: false }) :
      postJSON(API + '?a=event-book', { slug: slug, date: cur.date, name: name, contact: contact, option: when + (ev.price ? ' — ' + ev.price : ''), comment: comment })
        .catch(function () { return { ok: false }; });

    book.then(function (b) {
      if (b._status === 409) { // місце щойно зайняли — не підтверджуємо, оновлюємо місця й просимо обрати інше
        var e409 = new Error('full'); e409.full = b.error; throw e409;
      }
      var stored = !!b.ok;
      if (stored) loadSeats(slug);
      // 2) заявка в Telegram
      var text = [
        (waitlist ? '⏳ Лист очікування' : '🎟 Бронювання') + ' — «' + ev.title + '»',
        '📅 ' + when,
        ev.price ? '💳 ' + ev.price : '',
        ev.host ? '👩‍⚕️ Ведуча: ' + ev.host : '',
        how === 'pay' ? '💸 Передоплата 50%' + (half ? ' (' + half + ' грн)' : '') + ': перейшли до оплати, перевірте надходження' : '📞 Просить спершу звʼязатися (без передоплати)',
        'Імʼя: ' + name,
        'Контакт: ' + contact,
        comment ? 'Коментар: ' + comment : '',
        stored ? '✅ Запис збережено в кабінеті (/admin → Записи на події)' : '',
        '📊 Джерело: ' + SRC + (UTM ? ' · ' + UTM : '') + (VISITS > 1 ? ' · візит №' + VISITS : ' · перший візит'),
        '🔗 ' + page
      ].filter(Boolean).join('\n');
      if (CFG.noCors) // інший домен: відповідь не прочитати, як на лендингу «Чорна пʼятниця»
        return fetch(SEND, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ text: text }) })
          .then(function () { return waitlist; });
      return postJSON(SEND, { text: text })
        .then(function (r) { if (!r.ok) throw 0; })
        .catch(function () { // запасний канал
          if (!REGISTER) throw 0;
          return postJSON(REGISTER, { event: ev.title, kind: ev.kind, host: ev.host, price: ev.price, date: when, name: name, contact: contact, comment: comment, page: page })
            .then(function (r) { if (!r.ok && !stored) throw 0; });
        })
        .then(function () { return waitlist; });
    }).then(function (wl) {
      store('mf_name', name); store('mf_contact', contact);
      form.hidden = true; okBox.hidden = false;
      var payNow = how === 'pay' && !wl;
      okBox.querySelector('h3').textContent = wl ? 'Ви в листі очікування' : payNow ? 'Залишився один крок' : 'Заявку прийнято!';
      okBox.querySelector('.ok-msg').textContent = payNow ? 'Заявку прийнято! Переходимо на сторінку оплати передоплати 50%' + (half ? ' (' + half + ' грн)' : '') + '… Решту оплатите на зустрічі.' : 'Ми напишемо вам найближчим часом, щоб підтвердити запис.';
      var pb = okBox.querySelector('.paybox'); pb.hidden = !payNow;
      if (payNow) {
        var a = pb.querySelector('.paybtn'); a.href = ev.pay; a.target = '_self';
        a.textContent = 'Оплатити ' + (half ? half + ' грн ' : '') + '(50%)';
        var paid = false, goPay = function (auto) {
          if (paid) return; paid = true;
          ga('add_payment_info', { item_name: ev.title, currency: 'UAH', value: half, auto: !!auto }); track('pay_click', ev.title); flushTrack();
        };
        a.onclick = function () { goPay(false); };
        pb.querySelector('.paynote').textContent = 'Якщо сторінка оплати не відкрилась сама, натисніть кнопку. Після оплати збережіть квитанцію: адміністратор підтвердить ваше місце.';
        // автоматичний перехід на оплату в цій же вкладці (не блокується браузером)
        setTimeout(function () { goPay(true); location.href = ev.pay; }, 1500);
      }
      okBox.querySelector('.when').textContent = ev.title + ', ' + when;
      var st = d(cur.date), tm = (dt.time.match(/(\d{1,2}):(\d{2})/) || [0, '12', '00']);
      var end = dt.end ? dt.end.split(':') : [String(+tm[1] + 2), tm[2]];
      function z(n) { return ('0' + n).slice(-2); }
      var ymd = st.getFullYear() + z(st.getMonth() + 1) + z(st.getDate());
      okBox.querySelector('.gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title + ' · Метаморфоза') +
        '&dates=' + ymd + 'T' + z(tm[1]) + tm[2] + '00/' + ymd + 'T' + z(end[0]) + end[1] + '00&ctz=Europe/Kyiv&location=' + encodeURIComponent('вул. Первомайського, 5А, Київ');
      track('form_submit_event', (wl ? 'Лист очікування · ' : '') + ev.title + ' · ' + dd2(cur.date));
      flushTrack();
      if (!CFG.noCors) track('event_book', (wl ? 'Лист очікування: ' : '') + ev.title + ' · ' + when);
      ga(wl ? 'join_waitlist' : 'generate_lead', { item_name: ev.title, event_date: cur.date, currency: 'UAH', value: parseInt(ev.price, 10) || 0, source: SRC, utm: UTM });
    }).catch(function (er) {
      if (er && er.full) {
        loadSeats(slug).then(function () { renderDates(slug, cur.date); });
        errBox.innerHTML = '😔 ' + er.full;
        errBox.hidden = false; return;
      }
      errBox.innerHTML = 'Не вдалося надіслати 😔 Напишіть нам у директ <a href="' + IG + '" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a>, і ми запишемо вас.';
      errBox.hidden = false;
    }).then(function () { btn.disabled = false; btn.textContent = lbl; });
  });
})();
