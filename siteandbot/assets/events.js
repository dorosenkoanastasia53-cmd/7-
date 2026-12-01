// Спільна логіка сторінок подій «Метаморфози»: швидка реєстрація у вікні,
// відправка заявки в Telegram-бот через Netlify-функцію /.netlify/functions/register.
(function () {
  var EV = window.EVENTS || {};
  var DOW = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var MON = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
  var today = new Date(); today.setHours(0, 0, 0, 0);

  function d(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function isPast(iso) { return d(iso) < today; }
  function human(iso, time) { var x = d(iso); return x.getDate() + ' ' + MON[x.getMonth()] + ' (' + DOW[x.getDay()] + ')' + (time ? ', ' + time : ''); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }

  // минулі дати
  document.querySelectorAll('[data-date]').forEach(function (el) {
    if (isPast(el.getAttribute('data-date'))) el.classList.add('past');
  });
  // найближча подія (календар)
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
  var td = document.querySelector('.month .c[data-day="' + today.toISOString().slice(0, 10) + '"]');
  if (td) td.classList.add('today');

  // ---------- модальне вікно ----------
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
    modal.querySelector('.meta').innerHTML = (e.price ? '<b>' + e.price + '</b> · ' : '') + (e.seatsText || '') ;
    var first = null;
    e.dates.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button';
      var dd = d(x.date);
      b.innerHTML = '<b>' + dd.getDate() + '.' + (dd.getMonth() + 1) + '</b><span>' + DOW[dd.getDay()] + ', ' + x.time + '</span>';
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
    if (selEv) { evWrap.hidden = !!slug && !modal.hasAttribute('data-multi'); if (!slug) slug = selEv.value; selEv.value = slug; }
    renderDates(slug, date);
    nameI.value = nameI.value || store('mf_name'); contI.value = contI.value || store('mf_contact');
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { (nameI.value ? contI.value ? btn : contI : nameI).focus(); }, 60);
    if (window.gtag) gtag('event', 'reg_open', { event_name: slug });
  }
  function close() { modal.classList.remove('open'); document.body.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-reg]');
    if (t) { e.preventDefault(); open(t.getAttribute('data-reg') || null, t.getAttribute('data-date')); }
  });
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('.x,[data-close]')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  if (selEv) selEv.addEventListener('change', function () { renderDates(selEv.value); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = nameI.value.trim(), contact = contI.value.trim();
    nameI.classList.toggle('err', !name); contI.classList.toggle('err', !contact);
    errBox.hidden = true;
    if (!cur.date) { errBox.innerHTML = 'Оберіть, будь ласка, дату.'; errBox.hidden = false; return; }
    if (!name || !contact) { (name ? contI : nameI).focus(); return; }
    var e2 = EV[cur.slug], dt = e2.dates.filter(function (x) { return x.date === cur.date; })[0];
    var payload = {
      event: e2.title, kind: e2.kind, host: e2.host || '', price: e2.price || '',
      date: human(cur.date, dt.time), name: name, contact: contact,
      comment: noteI ? noteI.value.trim() : '', page: location.href.split('#')[0],
      website: form.querySelector('.hp input').value
    };
    btn.disabled = true; var lbl = btn.textContent; btn.textContent = 'Надсилаємо…';
    function post(url, body) {
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (res) { if (!res.ok) throw new Error('fail'); return res; });
    }
    // запасний канал: існуюча функція send (приймає готовий текст)
    var text = ['🆕 Заявка на подію · сайт «Метаморфози»', '', '🎟 ' + payload.event + ' — ' + payload.kind, '📅 ' + payload.date,
      payload.price ? '💳 ' + payload.price : '', payload.host ? '👩‍⚕️ Ведуча: ' + payload.host : '', '',
      '👤 ' + name, '📱 ' + contact, payload.comment ? '💬 ' + payload.comment : '', '', '🔗 ' + payload.page]
      .filter(function (x, i, a) { return x !== '' || (a[i - 1] !== '' && i > 0); }).join('\n');
    post('/.netlify/functions/register', payload)
      .catch(function () { if (payload.website) throw new Error('hp'); return post('/.netlify/functions/send', { text: text }); })
      .then(function () {
        store('mf_name', name); store('mf_contact', contact);
        form.hidden = true; okBox.hidden = false;
        okBox.querySelector('.when').textContent = e2.title + ', ' + payload.date;
        var st = d(cur.date), tm = (dt.time.match(/(\d{1,2}):(\d{2})/) || [0, 12, 0]);
        var end = dt.end ? dt.end.split(':') : [String(+tm[1] + 2), tm[2]];
        function z(n) { return ('0' + n).slice(-2); }
        var ymd = st.getFullYear() + z(st.getMonth() + 1) + z(st.getDate());
        okBox.querySelector('.gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e2.title + ' · Метаморфоза') +
          '&dates=' + ymd + 'T' + z(tm[1]) + tm[2] + '00/' + ymd + 'T' + z(end[0]) + end[1] + '00&ctz=Europe/Kyiv&location=' + encodeURIComponent('вул. Первомайського, 5А, Київ');
        if (window.gtag) gtag('event', 'generate_lead', { event_name: cur.slug, date: cur.date });
      })
      .catch(function () {
        errBox.innerHTML = 'Не вдалося надіслати 😔 Напишіть нам у директ <a href="https://www.instagram.com/metamorphosis_space_kyiv/" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a>, і ми запишемо вас.';
        errBox.hidden = false;
      })
      .then(function () { btn.disabled = false; btn.textContent = lbl; });
  });
})();
