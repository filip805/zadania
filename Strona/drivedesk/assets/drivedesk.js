'use strict';

const API = 'api/index.php';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Number(n).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });
const todayStr = (offset = 0) => {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const plDate = s => (s ? String(s).slice(0, 10).split('-').reverse().join('.') : '');
const plural = (n, [one, few, many]) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? few : many);
const starsHtml = v => `<span class="stars" style="--p:${Math.round(Number(v) / 5 * 100)}%" role="img" aria-label="Ocena ${v} na 5">★★★★★</span>`;
const avgFmt = v => Number(v).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'drivedesk' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth/')) { me = null; favIds = new Set(); applyRole(); openAuth('login'); }
  if (!res.ok) {
    const err = new Error(data.error || 'Wystąpił błąd.');
    err.details = data.details || {};
    throw err;
  }
  return data;
}

let toastTimer;
function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = isErr ? 'err' : '';
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3500);
}

// ---------- dialog / form ----------

function openForm({ title, fields, values = {}, submitLabel = 'Zapisz', hint = '', onSubmit, onReady }) {
  const dlg = $('#dlg');
  $('#dlgTitle').textContent = title;
  $('#dlgBody').innerHTML = (hint ? `<div class="hint" id="dlgHint">${hint}</div>` : '') + fields.map(f => {
    const v = values[f.name] ?? f.default ?? '';
    let input;
    if (f.type === 'stars') {
      const cur = Number(v) || 0;
      return `<div class="fld"><span class="fld-l">${esc(f.label)}</span><div class="stars-in" role="radiogroup" aria-label="${esc(f.label)}">${[5, 4, 3, 2, 1].map(n =>
        `<input type="radio" name="${f.name}" id="star${n}" value="${n}" ${cur === n ? 'checked' : ''}><label for="star${n}" title="${n} z 5">★</label>`).join('')}</div>
        <div class="field-error" data-err="${f.name}"></div></div>`;
    }
    if (f.type === 'file') {
      // pole pliku poza <label>, żeby checkbox „usuń” nie przejmował kliknięć
      return `<div class="fld"><span class="fld-l">${esc(f.label)}</span>
        <input name="${f.name}" type="file" accept="${f.accept || 'image/jpeg,image/png,image/webp'}">
        <img class="photo-new" alt="" hidden>
        ${v ? `<div class="photo-current"><img src="${esc(v)}" alt=""><label class="chk"><input type="checkbox" name="remove_photo"> Usuń obecne zdjęcie</label></div>` : ''}
        <div class="field-error" data-err="${f.name}"></div></div>`;
    }
    if (f.type === 'textarea') {
      input = `<textarea name="${f.name}" rows="${f.rows || 4}">${esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      input = `<select name="${f.name}">${(f.options || []).map(([val, lab]) =>
        `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
    } else {
      input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}>`;
    }
    return `<label>${esc(f.label)}${input}<div class="field-error" data-err="${f.name}"></div></label>`;
  }).join('');
  $('#dlgBody').querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', () => {
    const img = inp.parentElement.querySelector('.photo-new');
    const f = inp.files[0];
    if (img) { img.hidden = !f; if (f) img.src = URL.createObjectURL(f); }
  }));
  $('#dlgForm button.primary').textContent = submitLabel;
  const errBox = $('#dlgError');
  errBox.hidden = true;

  const form = $('#dlgForm');
  form.onsubmit = async ev => {
    ev.preventDefault();
    errBox.hidden = true;
    form.querySelectorAll('.field-error').forEach(e => (e.textContent = ''));
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      await onSubmit(data);
      dlg.close();
    } catch (e) {
      Object.entries(e.details || {}).forEach(([k, m]) => {
        const el = form.querySelector(`[data-err="${k}"]`);
        if (el) el.textContent = m;
      });
      if (!Object.keys(e.details || {}).length) {
        errBox.textContent = e.message;
        errBox.hidden = false;
      }
    }
  };
  $('#dlgCancel').onclick = () => dlg.close();
  dlg.showModal();
  if (onReady) onReady(form);
}

// ---------- wyszukiwarka i filtr ----------

function addFilter(statusOptions) {
  const card = view.querySelector('.card');
  if (!card || !card.querySelector('table')) return;
  const box = document.createElement('div');
  box.className = 'filters';
  box.innerHTML = `<input type="search" id="q" placeholder="Szukaj…">` +
    (statusOptions ? `<select id="st">${statusOptions.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>` : '') +
    `<span class="count" id="cnt"></span>`;
  card.before(box);
  const rows = [...card.querySelectorAll('tr')].slice(1);
  const apply = () => {
    const q = $('#q').value.trim().toLowerCase();
    const st = $('#st') ? $('#st').value : '';
    let shown = 0;
    rows.forEach(r => {
      const ok = r.textContent.toLowerCase().includes(q) && (!st || r.dataset.status === st);
      r.hidden = !ok;
      if (ok) shown++;
    });
    $('#cnt').textContent = `Wyświetlono: ${shown} z ${rows.length}`;
  };
  box.addEventListener('input', apply);
  apply();
}

// ---------- views ----------

const view = $('#view');
const views = { home, dashboard, cars, customers, rentals, promos, users, help, favorites, car: carDetail, receipt };
let me = null;
let defaultPw = false;
let pending = null;
let current = 'home';
let backTo = 'home';
let detailId = null;
let receiptId = null;
let favIds = new Set();
const role = () => (me ? me.role : 'guest');

async function show(name) {
  current = name;
  view.className = name === 'home' ? '' : 'page';
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  view.innerHTML = '<p class="empty">Ładowanie…</p>';
  try {
    await views[name]();
    if (me && role() === 'admin' && defaultPw) {
      view.insertAdjacentHTML('afterbegin', '<div class="banner">⚠️ Używasz domyślnego hasła administratora. <button class="link" id="bnPw">Zmień hasło teraz</button></div>');
      $('#bnPw').onclick = changePassword;
    }
  } catch (e) {
    view.innerHTML = `<p class="empty">Nie udało się załadować danych: ${esc(e.message)}</p>`;
  }
}
$('#nav').addEventListener('click', e => {
  const b = e.target.closest('button[data-view]');
  if (b) show(b.dataset.view);
});

const ICONS = {
  car: '<svg viewBox="0 0 24 24"><path d="M4 15l1.6-5a2 2 0 0 1 1.9-1.4h9a2 2 0 0 1 1.9 1.4L20 15v4h-3v-1.5H7V19H4z"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15 12v2"/></svg>',
  tool: '<svg viewBox="0 0 24 24"><path d="M14.5 6.5a4 4 0 0 0-5 5L3.5 17.5l3 3 6-6a4 4 0 0 0 5-5l-2.5 2.5-2-2z"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.1"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15.4 3 9.6C2.800 6.600 5 4.500 7.500 4.500c1.800 0 3.300.9 4.500 2.600 1.200-1.700 2.700-2.600 4.500-2.600 2.500 0 4.700 2.100 4.500 5.100-.5 5.800-9 10.900-9 10.900z"/></svg>',
  cash: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/></svg>',
};

function donut(parts) {
  const total = parts.reduce((a, p) => a + p.v, 0);
  const C = 2 * Math.PI * 40;
  let off = 0;
  const segs = parts.filter(p => p.v > 0).map(p => {
    const len = p.v / total * C;
    const el = `<circle cx="60" cy="60" r="40" fill="none" stroke="${p.color}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`;
    off += len;
    return el;
  }).join('');
  return `<svg viewBox="0 0 120 120" class="donut"><circle cx="60" cy="60" r="40" fill="none" stroke="#eceff6" stroke-width="16"/>${segs}
    <text x="60" y="63" text-anchor="middle" class="dn">${total}</text><text x="60" y="76" text-anchor="middle" class="dl">aut we flocie</text></svg>`;
}

async function dashboard() {
  const [d, carList, rentList] = await Promise.all([api('GET', '/dashboard'), api('GET', '/cars'), api('GET', '/rentals')]);
  const today = todayStr();
  const tile = (icon, color, n, l) => `<div class="stat"><div class="ico ${color}">${ICONS[icon]}</div><div><div class="n">${n}</div><div class="l">${l}</div></div></div>`;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Dzień dobry' : hour < 18 ? 'Miłego popołudnia' : 'Dobry wieczór';
  const dateLabel = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const upcoming = rentList.filter(r => r.status === 'active').sort((a, b) => a.end_date.localeCompare(b.end_date)).slice(0, 5);
  const recent = rentList.filter(r => r.status === 'returned').slice(0, 3);
  const rowHtml = r => {
    const over = r.status === 'active' && r.end_date < today;
    const initials = (r.customer_name || '?').split(' ').map(x => x[0]).join('').slice(0, 2);
    return `<li><div class="avatar">${esc(initials)}</div>
      <div class="main"><b>${esc(r.customer_name)}</b><small>${esc(r.brand)} ${esc(r.model)} · do ${r.end_date}</small></div>
      <span class="badge ${r.status === 'returned' ? '' : over ? 'bad' : 'ok'}">${r.status === 'returned' ? 'Zwrócone' : over ? 'Po terminie' : 'Aktywne'}</span></li>`;
  };

  view.innerHTML = `<h1>${greet}!</h1><p class="sub" style="text-transform:capitalize">${dateLabel}</p>
  <div class="stats">
    ${tile('car', 'blue', d.cars_total, 'Samochody we flocie')}
    ${tile('ok', 'green', d.cars_available, 'Dostępne teraz')}
    ${tile('key', 'violet', d.cars_rented, 'Aktualnie wypożyczone')}
    ${tile('cal', 'blue', d.rentals_active, 'Aktywne wypożyczenia')}
    ${tile('warn', d.rentals_overdue > 0 ? 'red' : 'green', d.rentals_overdue, 'Po terminie zwrotu')}
    ${tile('users', 'amber', d.customers_total, 'Klienci')}
    ${tile('cash', 'green', money(d.revenue), 'Przychód (zakończone)')}
  </div>
  <div class="grid2">
    <div class="card pad"><h3>Stan floty</h3><div class="donut-wrap">
      ${donut([{ v: d.cars_available, color: '#12a05c' }, { v: d.cars_rented, color: '#4f6bff' }, { v: d.cars_maintenance, color: '#e8930c' }])}
      <ul class="legend">
        <li><i style="background:#12a05c"></i>Dostępne<b>${d.cars_available}</b></li>
        <li><i style="background:#4f6bff"></i>Wypożyczone<b>${d.cars_rented}</b></li>
        <li><i style="background:#e8930c"></i>W serwisie<b>${d.cars_maintenance}</b></li>
      </ul></div></div>
    <div class="card pad"><h3>Najbliższe zwroty</h3>
      ${upcoming.length ? `<ul class="list">${upcoming.map(rowHtml).join('')}</ul>` : '<p class="empty">Brak aktywnych wypożyczeń.</p>'}
      ${recent.length ? `<h3 style="margin-top:18px">Ostatnio zakończone</h3><ul class="list">${recent.map(rowHtml).join('')}</ul>` : ''}
    </div>
  </div>`;
}


// --- promocje ---
const promoFields = [
  { name: 'code', label: 'Kod promocyjny (np. LATO15)' },
  { name: 'title', label: 'Nazwa promocji' },
  { name: 'discount_percent', label: 'Rabat (%)', type: 'number', min: 1, default: 10 },
  { name: 'min_days', label: 'Minimalna liczba dni wynajmu', type: 'number', min: 1, default: 1 },
  { name: 'active', label: 'Status', type: 'select', options: [['1', 'Aktywna'], ['0', 'Wyłączona']] },
];
let promosCache = [];

async function promos() {
  promosCache = await api('GET', '/promos');
  view.innerHTML = `<div class="bar"><div><h1>Promocje</h1><p class="sub" style="margin:2px 0 0">Wpisz kod przy tworzeniu wypożyczenia, a rabat naliczy się automatycznie.</p></div>
    ${role() === 'admin' ? '<button class="primary" id="add">+ Dodaj promocję</button>' : ''}</div>
    <div class="promos">${promosCache.length ? promosCache.map(p => `
      <div class="promo-card ${Number(p.active) ? '' : 'off'}">
        <div class="pct">−${p.discount_percent}%</div>
        <h3>${esc(p.title)}</h3>
        <div class="code" data-copy="${esc(p.code)}" title="Kliknij, aby skopiować">${esc(p.code)}</div>
        <p class="meta">${p.min_days > 1 ? `Od ${p.min_days} dni wynajmu` : 'Bez minimalnego czasu'} · <span class="badge ${Number(p.active) ? 'ok' : ''}">${Number(p.active) ? 'Aktywna' : 'Wyłączona'}</span></p>
        ${role() === 'admin' ? `<div class="pc-actions">
          <button class="link" data-toggle="${p.id}">${Number(p.active) ? 'Wyłącz' : 'Włącz'}</button>
          <button class="link" data-edit="${p.id}">Edytuj</button>
          <button class="link danger" data-del="${p.id}">Usuń</button>
        </div>` : ''}
      </div>`).join('') : '<div class="card empty">Brak promocji.</div>'}</div>`;

  if (role() === 'admin') $('#add').onclick = () => openForm({
    title: 'Nowa promocja', fields: promoFields,
    onSubmit: async d => { await api('POST', '/promos', d); toast('Dodano promocję.'); promos(); },
  });
  view.querySelectorAll('[data-copy]').forEach(el => el.onclick = () => {
    navigator.clipboard?.writeText(el.dataset.copy).then(() => toast(`Skopiowano kod ${el.dataset.copy}`));
  });
  view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const p = promosCache.find(x => x.id == b.dataset.edit);
    openForm({
      title: 'Edycja promocji', fields: promoFields, values: { ...p, active: String(p.active) },
      onSubmit: async d => { await api('PUT', `/promos/${p.id}`, d); toast('Zapisano zmiany.'); promos(); },
    });
  });
  view.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
    const p = promosCache.find(x => x.id == b.dataset.toggle);
    try { await api('PUT', `/promos/${p.id}`, { ...p, active: Number(p.active) ? '0' : '1' }); promos(); }
    catch (e) { toast(e.message, true); }
  });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Usunąć tę promocję? Wypożyczenia, które jej użyły, zachowają rabat.')) return;
    try { await api('DELETE', `/promos/${b.dataset.del}`); toast('Usunięto promocję.'); promos(); }
    catch (e) { toast(e.message, true); }
  });
}

// --- strona główna (wyszukiwarka) ---
let search = { from: '', to: '', code: '', done: false };
let filters = { brand: '', min: '', max: '', year: '', sort: '' };
let homeData = { list: [], ctx: null, empty: 'Brak dostępnych aut.' };

function dniLabel(n) { return n === 1 ? 'dzień' : 'dni'; }

function carSvg(seed) {
  const hue = [205, 8, 150, 38, 265, 190, 340][seed % 7];
  const body = `hsl(${hue} 68% 46%)`, shade = `hsl(${hue} 68% 34%)`;
  return `<svg viewBox="0 0 200 100" class="car-svg" aria-hidden="true">
    <ellipse cx="100" cy="92" rx="84" ry="5" fill="rgba(10,40,70,.16)"/>
    <path d="M14 70 Q14 59 27 57 L45 41 Q51 35 61 35 H128 Q138 35 146 43 L162 57 Q181 59 185 68 V77 Q185 81 181 81 H18 Q14 81 14 77Z" fill="${body}"/>
    <path d="M14 70 Q14 59 27 57 L185 68 V77 Q185 81 181 81 H18 Q14 81 14 77Z" fill="${shade}" opacity=".35"/>
    <path d="M53 55 L65 41 H93 V55Z" fill="#dff1ff"/><path d="M99 55 V41 H126 Q132 41 138 47 L148 55Z" fill="#dff1ff"/>
    <rect x="176" y="62" width="9" height="6" rx="2" fill="#fad130"/><rect x="14" y="64" width="6" height="6" rx="2" fill="#ff7a86"/>
    <circle cx="50" cy="81" r="14" fill="#14202e"/><circle cx="50" cy="81" r="6" fill="#cfd8e6"/>
    <circle cx="150" cy="81" r="14" fill="#14202e"/><circle cx="150" cy="81" r="6" fill="#cfd8e6"/></svg>`;
}

async function loadFavs() {
  if (!me) { favIds = new Set(); return; }
  try { favIds = new Set((await api('GET', '/favorites')).map(c => Number(c.id))); }
  catch { favIds = new Set(); }
}

function heartBtn(id, big = false) {
  const on = favIds.has(Number(id));
  return `<button type="button" class="fav ${on ? 'on' : ''} ${big ? 'big' : ''}" data-fav="${id}" aria-pressed="${on}"
    aria-label="${on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}" title="${on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}">${ICONS.heart}</button>`;
}

function paintHearts(id) {
  const on = favIds.has(Number(id));
  document.querySelectorAll(`[data-fav="${id}"]`).forEach(b => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    const t = on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych';
    b.title = t; b.setAttribute('aria-label', t);
  });
}

async function toggleFav(id) {
  if (!me) { toast('Zaloguj się, aby zapisywać ulubione auta.'); openAuth('login'); return; }
  const was = favIds.has(id);
  was ? favIds.delete(id) : favIds.add(id);
  paintHearts(id);
  try {
    await api(was ? 'DELETE' : 'PUT', `/favorites/${id}`);
    if (was && current === 'favorites') favorites();
  } catch (e) {
    was ? favIds.add(id) : favIds.delete(id);
    paintHearts(id);
    toast(e.message, true);
  }
}

function carPhoto(c, seed) {
  return c.photo
    ? `<img class="car-photo" src="${esc(c.photo)}" alt="${esc(c.brand)} ${esc(c.model)}" loading="lazy">`
    : carSvg(seed);
}

function carCard(c, ctx) {
  const rate = Number(c.daily_rate);
  const seed = [...c.plate].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const avail = c.status === 'available';
  let price;
  if (ctx) {
    const gross = rate * ctx.days;
    const net = ctx.promo ? gross * (100 - ctx.promo.discount_percent) / 100 : gross;
    price = `<div class="price"><small>${ctx.days} ${dniLabel(ctx.days)} łącznie</small>${ctx.promo ? `<s>${money(gross)}</s>` : ''}<b>${money(net)}</b>
      ${ctx.promo ? `<span class="save">−${ctx.promo.discount_percent}% (${esc(ctx.promo.code)})</span>` : `<small>${money(rate)} / doba</small>`}</div>`;
  } else {
    price = `<div class="price"><small>od</small><b>${money(rate)}</b><small>za dobę</small></div>`;
  }
  const note = !avail ? '<div class="bad-note">W serwisie — chwilowo niedostępne</div>'
    : `<div class="good">${ctx ? 'Dostępne w wybranym terminie' : 'Dostępne do wynajęcia'}</div>`;
  return `<article class="car-card" data-car="${c.id}">
    <div class="car-img ${c.photo ? 'has-photo' : ''}"><a href="#" class="car-imglink" data-open="${c.id}" aria-label="Szczegóły: ${esc(c.brand)} ${esc(c.model)}">${carPhoto(c, seed)}</a>${heartBtn(c.id)}</div>
    <div class="car-body"><h3><a href="#" class="car-title" data-open="${c.id}">${esc(c.brand)} ${esc(c.model)}</a></h3>
      <div class="specs"><span>Rok ${c.year}</span><span>${esc(c.plate)}</span></div>
      ${Number(c.rating_count) > 0
        ? `<div class="rating">${starsHtml(c.rating_avg)} <b>${avgFmt(c.rating_avg)}</b> <small>(${Number(c.rating_count)})</small></div>`
        : '<div class="rating none">Brak opinii</div>'}
      ${note}
      <div class="car-foot">${price}${avail ? `<button class="cta" data-rent="${c.id}">Wynajmij</button>` : `<button class="ghost" data-open="${c.id}">Szczegóły</button>`}</div></div></article>`;
}

function startRent(carId, over) {
  const d = { carId, from: over?.from ?? search.from, to: over?.to ?? search.to, code: over?.code ?? search.code };
  if (!me) { pending = d; toast('Zaloguj się lub załóż konto, aby dokończyć wynajem.'); openAuth('login'); return; }
  newRental(d.carId, d.from, d.to, d.code);
}

function openCar(id) {
  if (current !== 'car') backTo = current;
  detailId = id;
  show('car');
  window.scrollTo({ top: 0 });
}

view.addEventListener('click', e => {
  const f = e.target.closest('[data-fav]');
  if (f) { e.preventDefault(); toggleFav(Number(f.dataset.fav)); return; }
  const o = e.target.closest('[data-open]');
  if (o) { e.preventDefault(); openCar(Number(o.dataset.open)); }
});

function applyFilters(list) {
  const min = filters.min === '' ? null : Number(filters.min);
  const max = filters.max === '' ? null : Number(filters.max);
  const year = filters.year === '' ? null : Number(filters.year);
  const out = list.filter(c => {
    const rate = Number(c.daily_rate);
    return (!filters.brand || c.brand === filters.brand)
      && (min === null || rate >= min)
      && (max === null || rate <= max)
      && (year === null || Number(c.year) >= year);
  });
  if (filters.sort === 'asc') out.sort((a, b) => Number(a.daily_rate) - Number(b.daily_rate));
  if (filters.sort === 'desc') out.sort((a, b) => Number(b.daily_rate) - Number(a.daily_rate));
  return out;
}

function renderResults() {
  const { list, ctx, empty } = homeData;
  const out = applyFilters(list);
  $('#results').innerHTML = out.length
    ? out.map(c => carCard(c, ctx)).join('')
    : `<div class="card empty" style="grid-column:1/-1">${list.length
      ? 'Żadne auto nie spełnia wybranych filtrów. <button class="link" id="fResetInline">Wyczyść filtry</button>'
      : empty}</div>`;
  $('#fCount').textContent = list.length ? `Wyświetlono: ${out.length} z ${list.length}` : '';
  view.querySelectorAll('[data-rent]').forEach(b => (b.onclick = () => startRent(Number(b.dataset.rent))));
  const r = $('#fResetInline');
  if (r) r.onclick = resetFilters;
}

function resetFilters() {
  filters = { brand: '', min: '', max: '', year: '', sort: '' };
  // form.reset() przywróciłby wartości sprzed chwili (atrybuty selected/value), więc czyścimy ręcznie
  const f = $('#filterBar');
  if (f) [...f.elements].forEach(el => { if (el.name) el.value = ''; });
  renderResults();
}

async function home() {
  const [carList, promoList] = await Promise.all([api('GET', '/cars'), api('GET', '/promos')]);
  const free = carList.filter(c => c.status === 'available');
  const fmt = p => `<span class="tag" data-code="${esc(p.code)}" title="Kliknij, aby wstawić kod"><b>${esc(p.code)}</b> −${p.discount_percent}%${p.min_days > 1 ? ` od ${p.min_days} dni` : ''}</span>`;
  if (!search.from || (search.done && search.from < todayStr())) search = { from: todayStr(1), to: todayStr(4), code: '', done: false };
  const brands = [...new Set(free.map(c => c.brand))].sort((a, b) => a.localeCompare(b, 'pl'));
  const years = [...new Set(free.map(c => Number(c.year)))].sort((a, b) => b - a);
  // zapamiętany filtr, którego już nie ma we flocie, nie może zablokować listy
  if (filters.brand && !brands.includes(filters.brand)) filters.brand = '';
  if (filters.year && !years.includes(Number(filters.year))) filters.year = '';
  homeData = { list: free, ctx: null, empty: 'Brak dostępnych aut.' };

  view.innerHTML = `<section class="hero"><div class="wrap">
      <h1>Wynajmij auto <em>bez niespodzianek</em></h1>
      <p class="lead">Wybierz termin, zobacz dostępne samochody i poznaj pełny koszt, zanim cokolwiek zarezerwujesz.</p>
      <div class="trust"><span>Jasne ceny z góry</span><span>Dostępność na żywo</span><span>Kody rabatowe do −20%</span></div>
    </div></section>
    <div class="wrap"><form class="search-card" id="searchForm" novalidate>
      <label>Odbiór<input type="date" name="from" min="${todayStr()}" value="${search.from}"></label>
      <label>Zwrot<input type="date" name="to" min="${todayStr(1)}" value="${search.to}"></label>
      <label>Kod promocyjny (opcjonalnie)<input name="code" placeholder="np. ZIMA20" value="${esc(search.code)}" autocomplete="off"></label>
      <button class="cta big" type="submit">Szukaj</button>
      <p class="msg" id="searchMsg" hidden></p></form>
      ${promoList.length ? `<div class="promo-strip"><b>Aktualne promocje:</b>${promoList.map(fmt).join('')}</div>` : ''}</div>
    <section class="sec"><h2 id="resTitle">Popularne auta</h2><p class="sub" id="resSub">Wybierz termin powyżej, aby zobaczyć ceny dla swojej podróży.</p>
      <form class="filter-bar" id="filterBar" novalidate>
        <label>Marka<select name="brand"><option value="">Wszystkie</option>${brands.map(b => `<option ${b === filters.brand ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>
        <label>Cena za dobę od (zł)<input type="number" name="min" min="0" step="10" placeholder="0" value="${esc(filters.min)}"></label>
        <label>Cena za dobę do (zł)<input type="number" name="max" min="0" step="10" placeholder="bez limitu" value="${esc(filters.max)}"></label>
        <label>Rok produkcji od<select name="year"><option value="">Dowolny</option>${years.map(y => `<option ${String(y) === String(filters.year) ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
        <label>Sortowanie<select name="sort">
          <option value="" ${filters.sort === '' ? 'selected' : ''}>Domyślne</option>
          <option value="asc" ${filters.sort === 'asc' ? 'selected' : ''}>Cena: od najniższej</option>
          <option value="desc" ${filters.sort === 'desc' ? 'selected' : ''}>Cena: od najwyższej</option></select></label>
        <button type="button" class="ghost" id="fReset">Wyczyść</button>
      </form>
      <p class="count" id="fCount"></p>
      <div class="cars" id="results"></div></section>
    <section class="sec"><div class="features">
      <div class="feat"><div class="fi">💰</div><h3>Jasne ceny</h3><p>Koszt to liczba dni razy stawka dobowa. Widzisz go przed rezerwacją.</p></div>
      <div class="feat"><div class="fi">📅</div><h3>Dostępność na żywo</h3><p>Lista aut zawsze pokazuje tylko te, które są wolne w twoim terminie.</p></div>
      <div class="feat"><div class="fi">🏷️</div><h3>Kody rabatowe</h3><p>Wpisz kod promocyjny, a rabat policzy się automatycznie.</p></div>
    </div></section>`;

  const form = $('#searchForm');
  renderResults();
  view.querySelectorAll('[data-code]').forEach(t => (t.onclick = () => { form.elements.code.value = t.dataset.code; toast(`Wstawiono kod ${t.dataset.code}`); }));

  const fbar = $('#filterBar');
  fbar.addEventListener('input', () => {
    filters = Object.fromEntries(new FormData(fbar).entries());
    renderResults();
  });
  fbar.addEventListener('submit', e => e.preventDefault());
  $('#fReset').onclick = resetFilters;

  const runSearch = async scroll => {
    const msg = $('#searchMsg');
    const setMsg = (t, cls) => { msg.textContent = t; msg.className = 'msg ' + cls; msg.hidden = !t; };
    const from = form.elements.from.value, to = form.elements.to.value, code = form.elements.code.value.trim().toUpperCase();
    const days = Math.round((new Date(to) - new Date(from)) / 864e5);
    if (!from || !to) return setMsg('Wybierz daty odbioru i zwrotu.', 'err');
    if (from < todayStr()) return setMsg('Data odbioru nie może być w przeszłości.', 'err');
    if (!(days > 0)) return setMsg('Data zwrotu musi być późniejsza niż odbioru.', 'err');
    let promo = null, note = '';
    if (code) {
      promo = promoList.find(p => p.code === code && Number(p.active)) || null;
      if (!promo) { note = 'Kod promocyjny jest nieprawidłowy.'; }
      else if (days < promo.min_days) { note = `Kod ${code} wymaga wynajmu na co najmniej ${promo.min_days} dni.`; promo = null; }
    }
    search = { from, to, code: promo ? code : '', done: false };
    try {
      const list = await api('GET', `/cars/availability?from=${from}&to=${to}`);
      search.done = true;
      homeData = { list, ctx: { days, promo }, empty: 'Żadne auto nie jest wolne w tym terminie. Spróbuj zmienić daty.' };
      $('#resTitle').textContent = list.length ? `Dostępne auta: ${list.length}` : 'Brak dostępnych aut';
      $('#resSub').textContent = `${from} → ${to} · ${days} ${dniLabel(days)}${promo ? ` · kod ${promo.code} (−${promo.discount_percent}%)` : ''}`;
      renderResults();
      setMsg(note, note ? 'err' : '');
      if (scroll) $('#resTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { setMsg(e.message, 'err'); }
  };
  form.addEventListener('submit', ev => { ev.preventDefault(); runSearch(true); });
  // powrót ze strony auta: odtwórz ostatnie wyszukiwanie
  if (search.done) runSearch(false);
}

// --- ulubione ---
async function favorites() {
  const list = await api('GET', '/favorites');
  favIds = new Set(list.map(c => Number(c.id)));
  view.innerHTML = `<div class="bar"><div><h1>Ulubione auta</h1><p class="sub" style="margin:2px 0 0">Auta, które oznaczyłeś sercem.</p></div></div>
    ${list.length
      ? `<div class="cars" id="favList">${list.map(c => carCard(c)).join('')}</div>`
      : `<div class="card empty">Nie masz jeszcze ulubionych aut.<br><br><button class="primary" id="favHome">Przeglądaj auta</button></div>`}`;
  view.querySelectorAll('[data-rent]').forEach(b => (b.onclick = () => startRent(Number(b.dataset.rent))));
  const h = $('#favHome');
  if (h) h.onclick = () => show('home');
}

// --- strona szczegółów auta ---
let calMonth = null;

function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

function calendarHtml(booked, sel) {
  const busy = new Set(), edge = new Set();
  booked.forEach(b => {
    const end = parseYmd(b.end_date);
    for (let d = parseYmd(b.start_date), n = 0; d < end && n < 800; d.setDate(d.getDate() + 1), n++) busy.add(ymd(d));
    edge.add(b.end_date);
  });
  const today = todayStr();
  const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
  const curFirst = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const limit = new Date(curFirst.getFullYear(), curFirst.getMonth() + 11, 1);
  const monthBox = m0 => {
    const y = m0.getFullYear(), m = m0.getMonth();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const dim = new Date(y, m + 1, 0).getDate();
    let cells = '<i></i>'.repeat(lead);
    for (let day = 1; day <= dim; day++) {
      const key = ymd(new Date(y, m, day));
      const cls = ['d'];
      if (key < today) cls.push('past');
      if (busy.has(key)) cls.push('busy');
      else if (edge.has(key)) cls.push('edge');
      if (key === today) cls.push('today');
      if (sel && key >= sel.from && key < sel.to) cls.push('sel');
      const t = busy.has(key) ? 'Zajęte' : edge.has(key) ? 'Dzień zwrotu — auto wolne od tego dnia' : 'Wolne';
      cells += `<span class="${cls.join(' ')}" title="${t}">${day}</span>`;
    }
    const label = m0.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
    return `<div class="cal-m"><h4>${label}</h4><div class="cal-g">${['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map(x => `<b>${x}</b>`).join('')}${cells}</div></div>`;
  };
  const second = new Date(first.getFullYear(), first.getMonth() + 1, 1);
  return `<div class="cal-nav">
      <button class="ghost" type="button" data-cal="-1" ${first <= curFirst ? 'disabled' : ''} aria-label="Poprzedni miesiąc">‹</button>
      <button class="ghost" type="button" data-cal="1" ${second >= limit ? 'disabled' : ''} aria-label="Następny miesiąc">›</button></div>
    <div class="cal-wrap">${monthBox(first)}${monthBox(second)}</div>
    <div class="cal-legend"><span><i class="d busy"></i>Zajęte</span><span><i class="d edge"></i>Dzień zwrotu</span><span><i class="d sel"></i>Twój termin</span><span><i class="d"></i>Wolne</span></div>`;
}

async function carDetail() {
  const [c, booked, rv] = await Promise.all([api('GET', `/cars/${detailId}`), api('GET', `/cars/${detailId}/bookings`), api('GET', `/cars/${detailId}/reviews`)]);
  const rate = Number(c.daily_rate);
  const seed = [...c.plate].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const avail = c.status === 'available';
  if (!search.from) search = { from: todayStr(1), to: todayStr(4), code: '', done: false };
  const backLabel = backTo === 'favorites' ? '← Wróć do ulubionych' : backTo === 'cars' ? '← Wróć do floty' : '← Wróć do listy aut';
  calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  view.innerHTML = `<button class="ghost" id="back" type="button">${backLabel}</button>
    <div class="detail">
      <div class="d-media ${c.photo ? 'has-photo' : ''}">${carPhoto(c, seed)}${heartBtn(c.id, true)}</div>
      <div class="d-info">
        <h1>${esc(c.brand)} ${esc(c.model)}</h1>
        <div class="rating d-rating">${rv.count ? `${starsHtml(rv.avg)} <b>${avgFmt(rv.avg)}</b> <small>${rv.count} ${plural(rv.count, ['opinia', 'opinie', 'opinii'])}</small>` : '<span class="muted">Brak opinii</span>'}</div>
        <div class="specs d-specs"><span>Rok ${c.year}</span><span>${esc(c.plate)}</span>
          <span class="badge ${avail ? 'ok' : 'warn'}">${avail ? 'Dostępny' : 'W serwisie'}</span></div>
        <p class="d-desc">${c.description ? esc(c.description) : '<span class="muted">Brak opisu tego auta.</span>'}</p>
        <div class="book card pad">
          <div class="book-price"><b>${money(rate)}</b> <small>za dobę</small></div>
          <div class="row2">
            <label>Odbiór<input type="date" id="dFrom" min="${todayStr()}" value="${search.from}"></label>
            <label>Zwrot<input type="date" id="dTo" min="${todayStr(1)}" value="${search.to}"></label>
          </div>
          <p class="book-sum" id="bookSum"></p>
          <button class="cta wide" id="bookBtn" type="button">Wynajmij</button>
        </div>
      </div>
    </div>
    <div class="card pad cal-card"><h3>Kalendarz zajętości</h3><div id="cal"></div></div>
    <div class="card pad rv-card"><h3>Opinie klientów</h3>
      ${rv.count ? `<div class="rv-sum"><span class="rv-avg">${avgFmt(rv.avg)}</span><div>${starsHtml(rv.avg)}<br><small class="muted">${rv.count} ${plural(rv.count, ['opinia', 'opinie', 'opinii'])}</small></div></div>
        <ul class="rv-list">${rv.items.map(v => `<li><div class="rv-top">${starsHtml(v.rating)} <b>${esc(v.author)}</b> <small class="muted">${plDate(v.created_at)}</small>
          ${role() === 'admin' ? `<button class="link danger" data-rvdel="${v.id}">Usuń</button>` : ''}</div>
          ${v.comment ? `<p>${esc(v.comment)}</p>` : ''}</li>`).join('')}</ul>`
        : '<p class="muted" style="margin:0">Nikt jeszcze nie ocenił tego auta. Opinię można dodać po zakończonym wypożyczeniu (zakładka „Moje wypożyczenia”).</p>'}
    </div>`;
  view.querySelectorAll('[data-rvdel]').forEach(b => b.onclick = async () => {
    if (!confirm('Usunąć tę opinię?')) return;
    try { await api('DELETE', `/reviews/${b.dataset.rvdel}`); toast('Opinia została usunięta.'); show('car'); }
    catch (e) { toast(e.message, true); }
  });

  $('#back').onclick = () => show(['home', 'favorites', 'cars'].includes(backTo) ? backTo : 'home');

  const from = $('#dFrom'), to = $('#dTo'), sum = $('#bookSum'), btn = $('#bookBtn');
  const state = () => {
    const f = from.value, t = to.value;
    const days = Math.round((new Date(t) - new Date(f)) / 864e5);
    if (!avail) return { ok: false, msg: 'To auto jest w serwisie i nie można go teraz wypożyczyć.', err: true };
    if (!f || !t) return { ok: false, msg: 'Wybierz daty odbioru i zwrotu.', err: true };
    if (f < todayStr()) return { ok: false, msg: 'Data odbioru nie może być w przeszłości.', err: true };
    if (!(days > 0)) return { ok: false, msg: 'Data zwrotu musi być późniejsza niż odbioru.', err: true };
    if (booked.some(b => b.start_date < t && b.end_date > f)) return { ok: false, msg: 'Auto jest zajęte w tym terminie — wybierz inny (zobacz kalendarz).', err: true };
    return { ok: true, days, f, t, msg: `${days} ${dniLabel(days)} × ${money(rate)} = <b>${money(days * rate)}</b>` };
  };
  const drawCal = () => {
    const st = state();
    $('#cal').innerHTML = calendarHtml(booked, from.value && to.value && to.value > from.value ? { from: from.value, to: to.value } : null);
    $('#cal').querySelectorAll('[data-cal]').forEach(b => b.onclick = () => {
      calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(b.dataset.cal), 1);
      drawCal();
    });
    return st;
  };
  const update = () => {
    const st = drawCal();
    sum.innerHTML = st.msg;
    sum.className = 'book-sum' + (st.err ? ' err' : '');
    btn.disabled = !st.ok;
  };
  from.onchange = to.onchange = update;
  btn.onclick = () => {
    const st = state();
    if (st.ok) startRent(c.id, { from: st.f, to: st.t });
  };
  update();
}

// --- panel administratora ---
let usersCache = [];

async function users() {
  usersCache = await api('GET', '/users');
  const admins = usersCache.filter(u => u.role === 'admin').length;
  const tile = (icon, color, n, l) => `<div class="stat"><div class="ico ${color}">${ICONS[icon]}</div><div><div class="n">${n}</div><div class="l">${l}</div></div></div>`;
  view.innerHTML = `<div class="bar"><div><h1>Panel administratora</h1><p class="sub" style="margin:2px 0 0">Zarządzaj kontami i uprawnieniami użytkowników.</p></div></div>
  <div class="stats">
    ${tile('users', 'blue', usersCache.length, 'Wszystkie konta')}
    ${tile('ok', 'violet', admins, 'Administratorzy')}
    ${tile('key', 'green', usersCache.length - admins, 'Klienci z kontem')}
  </div>
  <div class="card scroll"><table>
    <tr><th>Użytkownik</th><th>E-mail</th><th>Rola</th><th>Wypożyczenia</th><th>Utworzono</th><th></th></tr>
    ${usersCache.map(u => {
      const self = u.id === me.id;
      return `<tr>
        <td>${esc(u.name || '—')} ${self ? '<span class="badge">Ty</span>' : ''}</td><td>${esc(u.email)}</td>
        <td><span class="badge ${u.role === 'admin' ? 'warn' : 'ok'}">${u.role === 'admin' ? 'Administrator' : 'Klient'}</span></td>
        <td>${u.rentals_count}</td><td>${esc(String(u.created_at).slice(0, 10))}</td>
        <td>${self ? '' : `<button class="link" data-role-toggle="${u.id}">${u.role === 'admin' ? 'Odbierz admina' : 'Nadaj admina'}</button>
          <button class="link" data-reset="${u.id}">Reset hasła</button>
          <button class="link danger" data-del="${u.id}">Usuń</button>`}</td></tr>`;
    }).join('')}</table></div>`;

  view.querySelectorAll('[data-role-toggle]').forEach(b => b.onclick = async () => {
    const u = usersCache.find(x => x.id == b.dataset.roleToggle);
    const to = u.role === 'admin' ? 'user' : 'admin';
    if (!confirm(to === 'admin' ? `Nadać uprawnienia administratora: ${u.email}?` : `Odebrać uprawnienia administratora: ${u.email}?`)) return;
    try { await api('PUT', `/users/${u.id}`, { role: to }); toast('Zmieniono rolę.'); users(); }
    catch (e) { toast(e.message, true); }
  });
  view.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => {
    const u = usersCache.find(x => x.id == b.dataset.reset);
    openForm({
      title: `Reset hasła: ${u.email}`, submitLabel: 'Ustaw hasło',
      fields: [{ name: 'password', label: 'Nowe hasło (min. 8 znaków)', type: 'password' }],
      onSubmit: async d => { await api('PUT', `/users/${u.id}`, { password: d.password }); toast('Hasło zostało zmienione.'); },
    });
  });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const u = usersCache.find(x => x.id == b.dataset.del);
    if (!confirm(`Usunąć konto ${u.email}? Dane klienta i historia wypożyczeń zostaną zachowane.`)) return;
    try { await api('DELETE', `/users/${u.id}`); toast('Usunięto konto.'); users(); }
    catch (e) { toast(e.message, true); }
  });
}

// --- logowanie / rejestracja ---
function openAuth(tab = 'login') {
  $('#auth').hidden = false;
  document.querySelector(`.tabs [data-tab="${tab}"]`).click();
}
function closeAuth() { $('#auth').hidden = true; pending = null; }

function applyRole() {
  const r = role();
  document.body.dataset.role = r;
  document.querySelectorAll('#nav [data-roles]').forEach(b => (b.hidden = !b.dataset.roles.split(' ').includes(r)));
  document.querySelector('#nav [data-view="rentals"]').textContent = r === 'admin' ? 'Wypożyczenia' : 'Moje wypożyczenia';
  renderAcct();
}

function renderAcct() {
  const box = $('#acct');
  if (!me) {
    box.innerHTML = '<button class="ghost-d" id="loginBtn">Zaloguj się</button><button class="cta" id="regBtn">Załóż konto</button>';
    $('#loginBtn').onclick = () => openAuth('login');
    $('#regBtn').onclick = () => openAuth('register');
    return;
  }
  const ini = me.name.split(/[\s@]+/).map(x => x[0] || '').join('').slice(0, 2).toUpperCase();
  box.innerHTML = `<button class="chip" id="acctBtn"><span class="avatar">${esc(ini)}</span><span class="nm">${esc(me.name)}</span> ▾</button>
    <div class="menu" id="acctMenu" hidden>
      <div class="who"><b>${esc(me.name)}</b><small>${me.role === 'admin' ? 'Administrator' : 'Klient'}</small></div>
      <button id="profBtn">Mój profil</button><button id="pwBtn">Zmień hasło</button><button id="logoutBtn">Wyloguj się</button></div>`;
  $('#profBtn').onclick = () => { $('#acctMenu').hidden = true; openProfile(); };
  $('#acctBtn').onclick = ev => { ev.stopPropagation(); $('#acctMenu').hidden = !$('#acctMenu').hidden; };
  $('#pwBtn').onclick = () => { $('#acctMenu').hidden = true; changePassword(); };
  $('#logoutBtn').onclick = async () => {
    try { await api('POST', '/auth/logout'); } catch {}
    me = null; defaultPw = false; favIds = new Set();
    applyRole();
    show('home');
  };
}
document.addEventListener('click', () => { const m = $('#acctMenu'); if (m) m.hidden = true; });

function enter(r) {
  me = r.user;
  defaultPw = !!r.default_password;
  $('#auth').hidden = true;
  applyRole();
  loadFavs().then(() => {
    if (pending) {
      const p = pending;
      pending = null;
      show('home').then(() => newRental(p.carId, p.from, p.to, p.code));
      return;
    }
    show(me.role === 'admin' ? 'dashboard' : 'home');
  });
}

async function openProfile() {
  let p;
  try { p = await api('GET', '/auth/profile'); } catch (e) { return toast(e.message, true); }
  const fields = [{ name: 'email', label: 'E-mail (służy też do logowania)', type: 'email' }];
  if (p.has_customer) fields.push({ name: 'phone', label: 'Telefon', type: 'tel' }, { name: 'license_number', label: 'Numer prawa jazdy' });
  fields.push({ name: 'current_password', label: 'Aktualne hasło (potrzebne tylko przy zmianie e-maila)', type: 'password' });
  openForm({
    title: 'Mój profil', submitLabel: 'Zapisz zmiany', fields, values: p,
    onSubmit: async d => {
      const r = await api('PUT', '/auth/profile', d);
      me = r.user;
      renderAcct();
      toast('Profil został zaktualizowany.');
    },
  });
}

function changePassword() {
  openForm({
    title: 'Zmiana hasła', submitLabel: 'Zmień hasło',
    fields: [
      { name: 'current_password', label: 'Aktualne hasło', type: 'password' },
      { name: 'new_password', label: 'Nowe hasło (min. 8 znaków)', type: 'password' },
      { name: 'new_password2', label: 'Powtórz nowe hasło', type: 'password' },
    ],
    onSubmit: async d => {
      if (d.new_password !== d.new_password2) { const e = new Error('Hasła nie są takie same.'); e.details = { new_password2: 'Hasła nie są takie same.' }; throw e; }
      await api('PUT', '/auth/password', { current_password: d.current_password, new_password: d.new_password });
      defaultPw = false;
      document.querySelector('.banner')?.remove();
      toast('Hasło zostało zmienione.');
    },
  });
}

function setupAuth() {
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#loginForm').hidden = b.dataset.tab !== 'login';
    $('#regForm').hidden = b.dataset.tab !== 'register';
  });
  [$('#loginForm'), $('#regForm')].forEach(form => form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const errBox = form.querySelector('.form-error');
    errBox.hidden = true;
    form.querySelectorAll('.field-error').forEach(e => (e.textContent = ''));
    try {
      const r = await api('POST', form.dataset.path, Object.fromEntries(new FormData(form).entries()));
      form.reset();
      enter(r);
    } catch (e) {
      Object.entries(e.details || {}).forEach(([k, m]) => { const el = form.querySelector(`[data-err="${k}"]`); if (el) el.textContent = m; });
      if (!Object.keys(e.details || {}).length) { errBox.textContent = e.message; errBox.hidden = false; }
    }
  }));
  $('#authClose').onclick = closeAuth;
  $('#auth').addEventListener('mousedown', e => { if (e.target.id === 'auth') closeAuth(); });
}

// --- instrukcja ---
async function help() {
  const adminSteps = [
    ['Dodaj klienta', 'Wejdź w zakładkę <b>Klienci</b> i kliknij „+ Dodaj klienta”. Wpisz imię, nazwisko, e-mail, telefon i numer prawa jazdy. Jeśli klient jest już w bazie, ten krok pomiń.', 'customers', 'Przejdź do klientów'],
    ['Sprawdź dostępne auta', 'W zakładce <b>Flota</b> zobaczysz całą flotę wraz ze stawką za dobę. Auta oznaczone jako „W serwisie” nie mogą zostać wypożyczone.', 'cars', 'Przejdź do samochodów'],
    ['Utwórz wypożyczenie', 'W zakładce <b>Wypożyczenia</b> kliknij „+ Nowe wypożyczenie”. Wybierz klienta i terminy „Od” oraz „Do”. Lista aut pokaże tylko te, które są wolne w tym czasie, a koszt wyliczy się automatycznie.', 'new', 'Nowe wypożyczenie'],
    ['Wydaj auto klientowi', 'Po zapisaniu wypożyczenie dostaje status <b>Aktywne</b>. Auto jest zablokowane na ten termin i nikt inny nie wypożyczy go w tych dniach.', null, null],
    ['Przyjmij zwrot', 'Gdy klient odda auto, wejdź w <b>Wypożyczenia</b> i kliknij „Zwrot auta” przy tej pozycji. Wpisz datę zwrotu i zatwierdź. Wypożyczenie zmieni status na „Zakończone”.', 'rentals', 'Przejdź do wypożyczeń'],
  ];
  const userSteps = [
    ['Załóż konto lub zaloguj się', 'Auta możesz przeglądać bez logowania. Żeby wynająć, potrzebujesz konta — rejestracja zajmuje chwilę.', null, null],
    ['Wybierz termin i auto', 'Na stronie głównej wpisz daty odbioru i zwrotu. Zobaczysz tylko auta wolne w tym czasie, z pełnym kosztem.', 'home', 'Szukaj aut'],
    ['Wynajmij', 'Kliknij „Wynajmij” przy aucie albo „+ Nowe wypożyczenie”. Wybierz terminy „Od” i „Do”, a jeśli masz kod z zakładki <b>Promocje</b>, wpisz go — rabat policzy się sam.', 'new', 'Nowe wypożyczenie'],
    ['Odbierz i oddaj auto', 'Auto odbierasz w wypożyczalni, a przy zwrocie pracownik zamyka wypożyczenie. Całą historię zobaczysz w zakładce <b>Moje wypożyczenia</b>.', 'rentals', 'Moje wypożyczenia'],
  ];
  const steps = role() === 'admin' ? adminSteps : userSteps;
  view.innerHTML = `<h1>Jak wynająć samochód</h1><p class="sub">Krok po kroku — od dodania klienta do zwrotu auta.</p>
  <div class="card pad"><ol class="steps">${steps.map(([t, d, go, label], i) => `<li>
      <div class="num">${i + 1}</div>
      <div><h3>${t}</h3><p>${d}</p>${go ? `<button class="ghost" data-go="${go}">${label}</button>` : ''}</div></li>`).join('')}</ol></div>
  <div class="grid2" style="margin-top:16px">
    <div class="card pad"><h3>Jak liczony jest koszt</h3>
      <p><b>Koszt = liczba dni × stawka za dobę.</b> Liczba dni to różnica między datą „Do” a „Od”, a data końca musi być późniejsza niż początek.</p>
      <p>Przykład: auto za 150 zł/dobę, od 10 do 13 grudnia = 3 dni, czyli <b>450 zł</b>.</p></div>
    <div class="card pad"><h3>Dobrze wiedzieć</h3>
      <ul class="tips">
        <li>Zwrot po terminie powoduje doliczenie dodatkowych dni do kosztu.</li>
        <li>Takie wypożyczenie pojawi się w tabeli jako „Po terminie”.</li>
        <li>Auta lub klienta z historią wypożyczeń nie da się usunąć.</li>
        <li>Kod z zakładki <b>Promocje</b> wpisz przy tworzeniu wypożyczenia, a rabat policzy się sam.</li>
        <li>Wyszukiwarka nad tabelami pomoże szybko znaleźć klienta lub auto.</li>
        <li>Rezerwację, która jeszcze się nie zaczęła, anulujesz sam w zakładce <b>Moje wypożyczenia</b> — bez opłat.</li>
        <li>Przy każdym wypożyczeniu pobierzesz <b>potwierdzenie</b> do wydruku lub PDF, a po zwrocie auta możesz je <b>ocenić</b> gwiazdkami.</li>
        <li>Kliknij serce na karcie auta, aby dodać je do ulubionych (zakładka <b>Ulubione</b>).</li>
      </ul></div>
  </div>`;
  view.querySelectorAll('[data-go]').forEach(b => b.onclick = async () => {
    if (b.dataset.go === 'new') { await show('rentals'); newRental(); }
    else show(b.dataset.go);
  });
}

// --- cars ---
const carFields = [
  { name: 'brand', label: 'Marka' },
  { name: 'model', label: 'Model' },
  { name: 'plate', label: 'Numer rejestracyjny' },
  { name: 'year', label: 'Rok produkcji', type: 'number', default: new Date().getFullYear() },
  { name: 'daily_rate', label: 'Stawka dobowa (zł)', type: 'number', step: '0.01', min: 0 },
  { name: 'status', label: 'Status', type: 'select', options: [['available', 'Dostępny'], ['maintenance', 'W serwisie']] },
  { name: 'description', label: 'Opis auta (widoczny na stronie szczegółów)', type: 'textarea' },
  { name: 'photo', label: 'Zdjęcie (JPG, PNG lub WebP, max 5 MB)', type: 'file' },
];

function fieldErr(field, msg) { const e = new Error(msg); e.details = { [field]: msg }; return e; }

// sprawdza plik po stronie przeglądarki, zanim cokolwiek zapiszemy
function checkPhoto(f) {
  if (!f || !f.size) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw fieldErr('photo', 'Dozwolone formaty: JPG, PNG, WebP.');
  if (f.size > 5 * 1024 * 1024) throw fieldErr('photo', 'Plik jest za duży (max 5 MB).');
  return f;
}

async function uploadPhoto(carId, file) {
  const fd = new FormData();
  fd.append('photo', file);
  const res = await fetch(`${API}/cars/${carId}/photo`, { method: 'POST', headers: { 'X-Requested-With': 'drivedesk' }, body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw fieldErr('photo', (data.details && data.details.photo) || data.error || 'Nie udało się wgrać zdjęcia.');
  return data;
}
let carsCache = [];

async function cars() {
  carsCache = await api('GET', '/cars');
  const admin = role() === 'admin';
  view.innerHTML = `<div class="bar"><h1>Samochody</h1>${admin ? '<button class="primary" id="add">+ Dodaj auto</button>' : ''}</div>
  <div class="card scroll">${carsCache.length ? `<table>
    <tr><th>Auto</th><th>Nr rej.</th><th>Rok</th><th>Stawka / dobę</th><th>Status</th><th></th></tr>
    ${carsCache.map(c => `<tr data-status="${c.status}">
      <td><span class="thumb">${c.photo ? `<img src="${esc(c.photo)}" alt="" loading="lazy">` : ICONS.car}</span><a href="#" class="tbl-link" data-open="${c.id}">${esc(c.brand)} ${esc(c.model)}</a></td><td>${esc(c.plate)}</td><td>${c.year}</td><td>${money(c.daily_rate)}</td>
      <td><span class="badge ${c.status === 'available' ? 'ok' : 'warn'}">${c.status === 'available' ? 'Dostępny' : 'W serwisie'}</span></td>
      <td>${admin ? `<button class="link" data-edit="${c.id}">Edytuj</button><button class="link danger" data-del="${c.id}">Usuń</button>` : c.status === 'available' ? `<button class="link" data-rent="${c.id}">Wynajmij</button>` : ''}</td>
    </tr>`).join('')}</table>` : '<div class="empty">Brak samochodów.</div>'}</div>`;

  addFilter([['', 'Wszystkie statusy'], ['available', 'Dostępne'], ['maintenance', 'W serwisie']]);
  view.querySelectorAll('[data-rent]').forEach(b => b.onclick = () => newRental(Number(b.dataset.rent)));
  if (admin) $('#add').onclick = () => openForm({
    title: 'Nowy samochód', fields: carFields,
    onSubmit: async d => {
      const { photo, remove_photo, ...fields } = d;
      const file = checkPhoto(photo);
      const car = await api('POST', '/cars', fields);
      if (file) {
        try { await uploadPhoto(car.id, file); toast('Dodano samochód ze zdjęciem.'); }
        catch (e) { toast(`Auto dodane, ale zdjęcia nie wgrano: ${e.message} Dodaj je przez „Edytuj”.`, true); }
      } else toast('Dodano samochód.');
      cars();
    },
  });
  view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const c = carsCache.find(x => x.id == b.dataset.edit);
    openForm({
      title: 'Edycja samochodu', fields: carFields, values: c,
      onSubmit: async d => {
        const { photo, remove_photo, ...fields } = d;
        const file = checkPhoto(photo);
        await api('PUT', `/cars/${c.id}`, fields);
        try {
          if (file) await uploadPhoto(c.id, file);
          else if (remove_photo) await api('DELETE', `/cars/${c.id}/photo`);
        } finally { cars(); }
        toast('Zapisano zmiany.');
      },
    });
  });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Usunąć ten samochód?')) return;
    try { await api('DELETE', `/cars/${b.dataset.del}`); toast('Usunięto samochód.'); cars(); }
    catch (e) { toast(e.message, true); }
  });
}

// --- customers ---
const customerFields = [
  { name: 'first_name', label: 'Imię' },
  { name: 'last_name', label: 'Nazwisko' },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'phone', label: 'Telefon', type: 'tel' },
  { name: 'license_number', label: 'Numer prawa jazdy' },
];
let customersCache = [];

async function customers() {
  customersCache = await api('GET', '/customers');
  view.innerHTML = `<div class="bar"><h1>Klienci</h1><button class="primary" id="add">+ Dodaj klienta</button></div>
  <div class="card scroll">${customersCache.length ? `<table>
    <tr><th>Imię i nazwisko</th><th>E-mail</th><th>Telefon</th><th>Prawo jazdy</th><th></th></tr>
    ${customersCache.map(c => `<tr>
      <td>${esc(c.first_name)} ${esc(c.last_name)}</td><td>${esc(c.email)}</td><td>${esc(c.phone)}</td><td>${esc(c.license_number)}</td>
      <td><button class="link" data-edit="${c.id}">Edytuj</button><button class="link danger" data-del="${c.id}">Usuń</button></td>
    </tr>`).join('')}</table>` : '<div class="empty">Brak klientów.</div>'}</div>`;

  addFilter();
  $('#add').onclick = () => openForm({
    title: 'Nowy klient', fields: customerFields,
    onSubmit: async d => { await api('POST', '/customers', d); toast('Dodano klienta.'); customers(); },
  });
  view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const c = customersCache.find(x => x.id == b.dataset.edit);
    openForm({
      title: 'Edycja klienta', fields: customerFields, values: c,
      onSubmit: async d => { await api('PUT', `/customers/${c.id}`, d); toast('Zapisano zmiany.'); customers(); },
    });
  });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Usunąć tego klienta?')) return;
    try { await api('DELETE', `/customers/${b.dataset.del}`); toast('Usunięto klienta.'); customers(); }
    catch (e) { toast(e.message, true); }
  });
}

// --- rentals ---
async function rentals() {
  const list = await api('GET', '/rentals');
  const today = todayStr();
  const admin = role() === 'admin';
  const stat = r => r.status === 'cancelled' ? 'cancelled' : r.status === 'returned' ? 'returned' : r.end_date < today ? 'overdue' : 'active';
  const BADGE = { cancelled: ['', 'Anulowane'], returned: ['', 'Zakończone'], overdue: ['bad', 'Po terminie'], active: ['ok', 'Aktywne'] };
  const actions = r => {
    const a = [];
    if (r.status === 'active' && admin) a.push(`<button class="link" data-ret="${r.id}">Zwrot auta</button>`);
    if (r.status === 'active' && r.start_date > today) a.push(`<button class="link danger" data-cancel="${r.id}">Anuluj rezerwację</button>`);
    a.push(`<button class="link" data-receipt="${r.id}">Potwierdzenie</button>`);
    if (r.status === 'returned') {
      if (r.review_id) {
        a.push(`<span class="rv-mine" title="${esc(r.review_comment || '')}">${starsHtml(r.review_rating)}</span>`);
        if (!admin) a.push(`<button class="link" data-review="${r.id}">Edytuj opinię</button><button class="link danger" data-revdel="${r.review_id}">Usuń opinię</button>`);
      } else if (!admin) a.push(`<button class="link" data-review="${r.id}">⭐ Oceń</button>`);
    }
    return a.join('');
  };
  view.innerHTML = `<div class="bar"><h1>${admin ? 'Wypożyczenia' : 'Moje wypożyczenia'}</h1><button class="primary" id="add">+ Nowe wypożyczenie</button></div>
  <div class="card scroll">${list.length ? `<table>
    <tr><th>Nr</th><th>Auto</th><th>Klient</th><th>Od</th><th>Do</th><th>Zwrot</th><th>Koszt</th><th>Status</th><th></th></tr>
    ${list.map(r => {
      const [cls, label] = BADGE[stat(r)];
      return `<tr data-status="${stat(r)}">
        <td><small>WYP-${String(r.id).padStart(6, '0')}</small></td>
        <td>${esc(r.brand)} ${esc(r.model)} <small>(${esc(r.plate)})</small></td><td>${esc(r.customer_name)}</td>
        <td>${r.start_date}</td><td>${r.end_date}</td><td>${r.return_date || '—'}</td>
        <td>${r.status === 'cancelled' ? `<s>${money(r.total_cost)}</s>` : money(r.total_cost)}${Number(r.discount) > 0 && r.status !== 'cancelled' ? `<br><small class="promo-tag">${esc(r.promo_code)} −${money(r.discount)}</small>` : ''}</td>
        <td><span class="badge ${cls}">${label}</span></td>
        <td class="acts">${actions(r)}</td>
      </tr>`;
    }).join('')}</table>` : '<div class="empty">Brak wypożyczeń.</div>'}</div>`;

  addFilter([['', 'Wszystkie statusy'], ['active', 'Aktywne'], ['overdue', 'Po terminie'], ['returned', 'Zakończone'], ['cancelled', 'Anulowane']]);
  $('#add').onclick = newRental;
  view.querySelectorAll('[data-ret]').forEach(b => b.onclick = () => {
    openForm({
      title: 'Zwrot samochodu', submitLabel: 'Zakończ wypożyczenie',
      hint: 'Przy zwrocie po terminie doliczane są dodatkowe dni.',
      fields: [{ name: 'return_date', label: 'Data zwrotu', type: 'date', default: todayStr() }],
      onSubmit: async d => {
        const r = await api('PUT', `/rentals/${b.dataset.ret}/return`, d);
        toast(`Zakończono. Do zapłaty: ${money(r.total_cost)}`);
        rentals();
      },
    });
  });
  view.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
    const r = list.find(x => x.id == b.dataset.cancel);
    if (!confirm(`Anulować rezerwację: ${r.brand} ${r.model}, ${plDate(r.start_date)} → ${plDate(r.end_date)}?\nNie naliczamy żadnych opłat, a termin wróci do puli.`)) return;
    try { await api('PUT', `/rentals/${r.id}/cancel`); toast('Rezerwacja została anulowana.'); rentals(); }
    catch (e) { toast(e.message, true); rentals(); }
  });
  view.querySelectorAll('[data-receipt]').forEach(b => b.onclick = () => openReceipt(Number(b.dataset.receipt)));
  view.querySelectorAll('[data-review]').forEach(b => b.onclick = () => reviewDialog(list.find(x => x.id == b.dataset.review)));
  view.querySelectorAll('[data-revdel]').forEach(b => b.onclick = async () => {
    if (!confirm('Usunąć swoją opinię?')) return;
    try { await api('DELETE', `/reviews/${b.dataset.revdel}`); toast('Opinia została usunięta.'); rentals(); }
    catch (e) { toast(e.message, true); }
  });
}

function reviewDialog(r) {
  openForm({
    title: r.review_id ? 'Edytuj opinię' : 'Oceń wypożyczenie', submitLabel: 'Zapisz opinię',
    hint: `${esc(r.brand)} ${esc(r.model)} · ${plDate(r.start_date)} → ${plDate(r.end_date)}`,
    fields: [
      { name: 'rating', label: 'Twoja ocena', type: 'stars' },
      { name: 'comment', label: 'Komentarz (opcjonalnie)', type: 'textarea' },
    ],
    values: { rating: r.review_rating, comment: r.review_comment },
    onSubmit: async d => {
      if (!d.rating) throw fieldErr('rating', 'Wybierz ocenę od 1 do 5 gwiazdek.');
      const body = { rating: Number(d.rating), comment: d.comment };
      if (r.review_id) await api('PUT', `/reviews/${r.review_id}`, body);
      else await api('POST', '/reviews', { ...body, rental_id: r.id });
      toast('Dziękujemy za opinię!');
      rentals();
    },
  });
}

// --- potwierdzenie wypożyczenia (wydruk / PDF) ---
function openReceipt(id) {
  if (current !== 'receipt') backTo = current;
  receiptId = id;
  show('receipt');
  window.scrollTo({ top: 0 });
}

async function receipt() {
  const r = await api('GET', `/rentals/${receiptId}/receipt`);
  const title = r.status === 'cancelled' ? 'Potwierdzenie anulowania rezerwacji'
    : r.status === 'returned' ? 'Potwierdzenie zakończenia wypożyczenia' : 'Potwierdzenie wypożyczenia';
  const statusLabel = { active: 'Aktywne', returned: 'Zakończone', cancelled: 'Anulowane' }[r.status];
  const cancelled = r.status === 'cancelled';
  view.innerHTML = `<div class="bar no-print"><button class="ghost" id="back" type="button">← Wróć</button>
      <button class="primary" id="print" type="button">🖨 Drukuj / zapisz jako PDF</button></div>
    <article class="receipt">
      <header class="rc-head">
        <div class="rc-logo"><img src="assets/logo.svg" alt="" width="40" height="40"><b>Drive<span>Desk</span></b></div>
        <div class="rc-title"><h1>${title}</h1><div class="rc-no">Nr ${esc(r.number)}</div></div>
      </header>
      <div class="rc-grid">
        <section><h4>Klient</h4><p><b>${esc(r.customer_name)}</b></p></section>
        <section><h4>Samochód</h4><p><b>${esc(r.car.brand)} ${esc(r.car.model)}</b><br>Nr rej.: ${esc(r.car.plate)} · rok ${r.car.year}</p></section>
        <section><h4>Status</h4><p><b class="rc-st ${esc(r.status)}">${statusLabel}</b><br><small>Wystawiono: ${plDate(r.issued_at)}</small></p></section>
      </div>
      <h4 class="rc-h">Terminy</h4>
      <table class="rc-tbl">
        <tr><td>Odbiór</td><td>${plDate(r.start_date)}</td></tr>
        <tr><td>Zwrot (planowany)</td><td>${plDate(r.end_date)}</td></tr>
        ${r.return_date ? `<tr><td>Zwrot (faktyczny)</td><td>${plDate(r.return_date)}</td></tr>` : ''}
        ${cancelled && r.cancelled_at ? `<tr><td>Anulowano</td><td>${plDate(r.cancelled_at)}</td></tr>` : ''}
      </table>
      <h4 class="rc-h">Rozliczenie</h4>
      <table class="rc-tbl">
        <tr><td>Liczba dni</td><td>${r.days}</td></tr>
        <tr><td>Stawka dobowa</td><td>${money(r.daily_rate)}</td></tr>
        <tr><td>Wartość wynajmu</td><td>${money(r.gross)}</td></tr>
        ${Number(r.discount) > 0 ? `<tr class="rc-disc"><td>Rabat — kod ${esc(r.promo_code)} (−${r.promo_percent}%)</td><td>−${money(r.discount)}</td></tr>` : ''}
        <tr class="rc-total"><td>${cancelled ? 'Do zapłaty (rezerwacja anulowana)' : 'Razem do zapłaty'}</td><td>${money(r.payable)}</td></tr>
      </table>
      <p class="rc-note">${cancelled ? 'Rezerwacja została anulowana bez opłat. Dokument ma charakter informacyjny.'
        : 'Dokument ma charakter potwierdzenia wypożyczenia. Koszt = liczba dni × stawka dobowa, pomniejszony o ewentualny rabat; spóźniony zwrot dolicza dodatkowe dni.'}</p>
    </article>`;
  $('#back').onclick = () => show(['rentals', 'dashboard'].includes(backTo) ? backTo : 'rentals');
  $('#print').onclick = () => {
    const t = document.title;
    document.title = `Potwierdzenie ${r.number}`; // domyślna nazwa pliku PDF
    window.print();
    document.title = t;
  };
}

async function newRental(preCar, preFrom, preTo, preCode) {
  if (!me) return startRent(preCar);
  const isAdmin = role() === 'admin';
  const [custs, promoList] = await Promise.all([isAdmin ? api('GET', '/customers') : Promise.resolve([]), api('GET', '/promos')]);
  if (isAdmin && !custs.length) return toast('Najpierw dodaj klienta.', true);
  let want = preCar;

  openForm({
    title: 'Nowe wypożyczenie', submitLabel: 'Utwórz wypożyczenie',
    hint: 'Wybierz terminy, aby zobaczyć dostępne auta.',
    fields: [
      ...(isAdmin ? [{ name: 'customer_id', label: 'Klient', type: 'select', options: custs.map(c => [c.id, `${c.first_name} ${c.last_name}`]) }] : []),
      { name: 'start_date', label: 'Od', type: 'date', default: preFrom || todayStr() },
      { name: 'end_date', label: 'Do', type: 'date', default: preTo || todayStr(1) },
      { name: 'car_id', label: 'Dostępne auto', type: 'select', options: [] },
      { name: 'promo_code', label: 'Kod promocyjny (opcjonalnie)', default: preCode || '' },
    ],
    onSubmit: async d => {
      const r = await api('POST', '/rentals', d);
      toast(`Utworzono wypożyczenie (${r.days} dni, ${money(r.total_cost)}${r.discount > 0 ? `, rabat ${money(r.discount)}` : ''}).`);
      rentals();
    },
    onReady: form => {
      const hint = $('#dlgHint');
      const sel = form.elements.car_id;
      let avail = [];
      const refresh = async () => {
        const from = form.elements.start_date.value, to = form.elements.end_date.value;
        try {
          avail = await api('GET', `/cars/availability?from=${from}&to=${to}`);
          const keep = want ?? sel.value;
          sel.innerHTML = avail.length
            ? avail.map(c => `<option value="${c.id}">${esc(c.brand)} ${esc(c.model)} (${esc(c.plate)}) — ${money(c.daily_rate)}/dobę</option>`).join('')
            : '<option value="">Brak dostępnych aut w tym terminie</option>';
          if (avail.some(c => c.id == keep)) sel.value = keep;
          want = null;
          cost();
        } catch (e) {
          avail = []; sel.innerHTML = '<option value="">—</option>';
          hint.textContent = e.message;
        }
      };
      const cost = () => {
        const c = avail.find(x => x.id == sel.value);
        const days = Math.round((new Date(form.elements.end_date.value) - new Date(form.elements.start_date.value)) / 864e5);
        if (!(c && days > 0)) { hint.textContent = 'Wybierz terminy, aby zobaczyć dostępne auta.'; return; }
        const gross = days * c.daily_rate;
        const code = form.elements.promo_code.value.trim().toUpperCase();
        let txt = `Liczba dni: ${days} · Koszt: ${money(gross)}`;
        if (code) {
          const p = promoList.find(x => x.code === code && Number(x.active));
          if (!p) txt += ' · ❌ Nieprawidłowy kod';
          else if (days < p.min_days) txt += ` · ❌ Kod wymaga min. ${p.min_days} dni`;
          else txt = `Liczba dni: ${days} · <s>${money(gross)}</s> <b>${money(gross * (100 - p.discount_percent) / 100)}</b> · ✅ ${esc(p.code)} (−${p.discount_percent}%)`;
        }
        hint.innerHTML = txt;
      };
      form.elements.start_date.onchange = refresh;
      form.elements.end_date.onchange = refresh;
      sel.onchange = cost;
      form.elements.promo_code.oninput = cost;
      refresh();
    },
  });
}

setupAuth();
$('#homeLink').onclick = e => { e.preventDefault(); show('home'); };
api('GET', '/auth/me')
  .then(r => (r.user ? enter(r) : (applyRole(), show('home'))))
  .catch(() => { applyRole(); show('home'); });
