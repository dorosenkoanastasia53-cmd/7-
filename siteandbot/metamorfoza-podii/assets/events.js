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
  var LEFT = {}; // slug -> {left, seats}

  function d(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function isPast(iso) { return d(iso) < today; }
  function human(iso, time) { var x = d(iso); return x.getDate() + ' ' + MON[x.getMonth()] + ' (' + DOW[x.getDay()] + ')' + (time ? ', ' + time : ''); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }
  function track(e, label) { if (!TRACK) return; try { navigator.sendBeacon(TRACK, new Blob([JSON.stringify({ e: e, label: label || '' })], { type: 'application/json' })); } catch (x) {} }
  function postJSON(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }

  // ---------- статистика ----------
  if (window.PAGE === 'podii') track('qr_podii', 'Календар подій');
  else if (window.PAGE) track('page_' + window.PAGE.replace(/-/g, '_'), 'Сторінка «' + (EV[window.PAGE] || {}).title + '»');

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
  function paintSeats(slug) {
    var t = seatsLabel(LEFT[slug]); if (!t) return;
    document.querySelectorAll('[data-seats="' + slug + '"]').forEach(function (el) { el.textContent = t; });
  }
  var slugs = {};
  document.querySelectorAll('[data-seats]').forEach(function (el) { slugs[el.getAttribute('data-seats')] = 1; });
  if (API) Object.keys(slugs).forEach(function (slug) {
    fetch(API + '?a=event-seats&slug=' + encodeURIComponent(slug)).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok && typeof j.left === 'number') { LEFT[slug] = { left: j.left, seats: j.seats }; paintSeats(slug); } })
      .catch(function () {});
  });

  // ---------- вікно запису ----------
  var modal = document.getElementById('reg');
  if (!modal) return;
  var form = modal.querySelector('form'), okBox = modal.querySelector('.ok'), errBox = modal.querySelector('.msg-err');
  var selEv = modal.querySelector('#reg-ev'), evWrap = modal.querySelector('.ev-wrap'), pick = modal.querySelector('.pick');
  var nameI = modal.querySelector('#reg-name'), contI = modal.querySelector('#reg-contact'), noteI = modal.querySelector('#reg-note');
  var btn = form.querySelector('button[type=submit]');
  var cur = { slug: null, date: null };

  function renderDates(slug, wanted) {
    var e = EV[slug]; pick.innerHTML = ''; cur.slug = slug; cur.date = null;
    modal.querySelector('.ev').textContent = e.kind;
    modal.querySelector('h3').textContent = e.title;
    var s = LEFT[slug];
    modal.querySelector('.meta').innerHTML = (e.price ? '<b>' + e.price + '</b> · ' : '') + (seatsLabel(s) || e.seatsText);
    btn.textContent = s && s.left <= 0 ? 'Записатися в лист очікування' : 'Забронювати місце';
    var first = null;
    e.dates.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button';
      var dd = d(x.date);
      b.innerHTML = '<b>' + dd.getDate() + '.' + ('0' + (dd.getMonth() + 1)).slice(-2) + '</b><span>' + DOW[dd.getDay()] + ', ' + x.time + '</span>';
      b.setAttribute('aria-pressed', 'false');
      if (isPast(x.date)) b.disabled = true; else if (!first) first = x.date;
      b.onclick = function () { choose(x.date); };
      b.dataset.v = x.date; pick.appendChild(b);
    });
    choose(wanted && !isPast(wanted) ? wanted : first);
  }
  function choose(iso) {
    cur.date = iso;
    pick.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === iso ? 'true' : 'false'); });
  }
  function open(slug, date) {
    form.hidden = false; okBox.hidden = true; errBox.hidden = true;
    if (selEv) { evWrap.hidden = !!slug; if (!slug) slug = selEv.value; selEv.value = slug; }
    renderDates(slug, date);
    nameI.value = nameI.value || store('mf_name'); contI.value = contI.value || store('mf_contact');
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { (nameI.value ? (contI.value ? btn : contI) : nameI).focus(); }, 60);
    track('event_book_click', EV[slug].title);
  }
  function close() { modal.classList.remove('open'); document.body.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-reg]');
    if (t) { e.preventDefault(); open(t.getAttribute('data-reg') || null, t.getAttribute('data-date')); return; }
    var a = e.target.closest('a[href*="instagram.com"]'); if (a) track('instagram_click', 'Сторінки подій');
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
    var waitlist = LEFT[slug] && LEFT[slug].left <= 0;
    btn.disabled = true; var lbl = btn.textContent; btn.textContent = 'Надсилаємо…';

    // 1) бронь у кабінеті «Метаморфози»
    var book = waitlist || !API ? Promise.resolve({ ok: false }) :
      postJSON(API + '?a=event-book', { slug: slug, name: name, contact: contact, option: when + (ev.price ? ' — ' + ev.price : ''), comment: comment })
        .catch(function () { return { ok: false }; });

    book.then(function (b) {
      if (b._status === 409) { LEFT[slug] = { left: 0, seats: (LEFT[slug] || {}).seats || 0 }; paintSeats(slug); waitlist = true; }
      var stored = !!b.ok;
      if (stored && typeof b.left === 'number') { LEFT[slug] = { left: b.left, seats: (LEFT[slug] || {}).seats || b.left + 1 }; paintSeats(slug); }
      // 2) заявка в Telegram
      var text = [
        (waitlist ? '⏳ Лист очікування' : '🎟 Бронювання') + ' — «' + ev.title + '»',
        '📅 ' + when,
        ev.price ? '💳 ' + ev.price : '',
        ev.host ? '👩‍⚕️ Ведуча: ' + ev.host : '',
        'Імʼя: ' + name,
        'Контакт: ' + contact,
        comment ? 'Коментар: ' + comment : '',
        stored ? '✅ Запис збережено в кабінеті (/admin → Записи на події)' : '',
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
      okBox.querySelector('h3').textContent = wl ? 'Ви в листі очікування' : 'Заявку прийнято!';
      okBox.querySelector('.when').textContent = ev.title + ', ' + when;
      var st = d(cur.date), tm = (dt.time.match(/(\d{1,2}):(\d{2})/) || [0, '12', '00']);
      var end = dt.end ? dt.end.split(':') : [String(+tm[1] + 2), tm[2]];
      function z(n) { return ('0' + n).slice(-2); }
      var ymd = st.getFullYear() + z(st.getMonth() + 1) + z(st.getDate());
      okBox.querySelector('.gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title + ' · Метаморфоза') +
        '&dates=' + ymd + 'T' + z(tm[1]) + tm[2] + '00/' + ymd + 'T' + z(end[0]) + end[1] + '00&ctz=Europe/Kyiv&location=' + encodeURIComponent('вул. Первомайського, 5А, Київ');
      track('event_book', (wl ? 'Лист очікування: ' : '') + ev.title + ' · ' + when);
    }).catch(function () {
      errBox.innerHTML = 'Не вдалося надіслати 😔 Напишіть нам у директ <a href="' + IG + '" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a>, і ми запишемо вас.';
      errBox.hidden = false;
    }).then(function () { btn.disabled = false; btn.textContent = lbl; });
  });
})();
