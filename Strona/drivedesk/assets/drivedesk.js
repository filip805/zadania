'use strict';

const API = 'api/index.php';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Number(n).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });
const todayStr = (offset = 0) => {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'drivedesk' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth/')) showAuth();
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
    if (f.type === 'select') {
      input = `<select name="${f.name}">${(f.options || []).map(([val, lab]) =>
        `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
    } else {
      input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}>`;
    }
    return `<label>${esc(f.label)}${input}<div class="field-error" data-err="${f.name}"></div></label>`;
  }).join('');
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
const views = { dashboard, cars, customers, rentals, promos, users, help };
let me = null;
let defaultPw = false;
let current = 'dashboard';

async function show(name) {
  current = name;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  view.innerHTML = '<p class="empty">Ładowanie…</p>';
  try {
    await views[name]();
    if (me && me.role === 'admin' && defaultPw) {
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
    ${me.role === 'admin' ? '<button class="primary" id="add">+ Dodaj promocję</button>' : ''}</div>
    <div class="promos">${promosCache.length ? promosCache.map(p => `
      <div class="promo-card ${Number(p.active) ? '' : 'off'}">
        <div class="pct">−${p.discount_percent}%</div>
        <h3>${esc(p.title)}</h3>
        <div class="code" data-copy="${esc(p.code)}" title="Kliknij, aby skopiować">${esc(p.code)}</div>
        <p class="meta">${p.min_days > 1 ? `Od ${p.min_days} dni wynajmu` : 'Bez minimalnego czasu'} · <span class="badge ${Number(p.active) ? 'ok' : ''}">${Number(p.active) ? 'Aktywna' : 'Wyłączona'}</span></p>
        ${me.role === 'admin' ? `<div class="pc-actions">
          <button class="link" data-toggle="${p.id}">${Number(p.active) ? 'Wyłącz' : 'Włącz'}</button>
          <button class="link" data-edit="${p.id}">Edytuj</button>
          <button class="link danger" data-del="${p.id}">Usuń</button>
        </div>` : ''}
      </div>`).join('') : '<div class="card empty">Brak promocji.</div>'}</div>`;

  if (me.role === 'admin') $('#add').onclick = () => openForm({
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
function showAuth() {
  me = null;
  $('#app').hidden = true;
  $('#auth').hidden = false;
  delete document.body.dataset.role;
}

function enter(r) {
  me = r.user;
  defaultPw = !!r.default_password;
  $('#auth').hidden = true;
  $('#app').hidden = false;
  document.body.dataset.role = me.role;
  $('#uName').textContent = me.name;
  $('#uRole').textContent = me.role === 'admin' ? 'Administrator' : 'Klient';
  $('#uAv').textContent = me.name.split(/[\s@]+/).map(x => x[0] || '').join('').slice(0, 2).toUpperCase();
  const rb = document.querySelector('#nav [data-view="rentals"]');
  rb.lastChild.textContent = me.role === 'admin' ? 'Wypożyczenia' : 'Moje wypożyczenia';
  show(me.role === 'admin' ? 'dashboard' : 'cars');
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
  $('#logoutBtn').onclick = async () => { try { await api('POST', '/auth/logout'); } catch {} showAuth(); };
  $('#pwBtn').onclick = changePassword;
}

// --- instrukcja ---
async function help() {
  const adminSteps = [
    ['Dodaj klienta', 'Wejdź w zakładkę <b>Klienci</b> i kliknij „+ Dodaj klienta”. Wpisz imię, nazwisko, e-mail, telefon i numer prawa jazdy. Jeśli klient jest już w bazie, ten krok pomiń.', 'customers', 'Przejdź do klientów'],
    ['Sprawdź dostępne auta', 'W zakładce <b>Samochody</b> zobaczysz całą flotę wraz ze stawką za dobę. Auta oznaczone jako „W serwisie” nie mogą zostać wypożyczone.', 'cars', 'Przejdź do samochodów'],
    ['Utwórz wypożyczenie', 'W zakładce <b>Wypożyczenia</b> kliknij „+ Nowe wypożyczenie”. Wybierz klienta i terminy „Od” oraz „Do”. Lista aut pokaże tylko te, które są wolne w tym czasie, a koszt wyliczy się automatycznie.', 'new', 'Nowe wypożyczenie'],
    ['Wydaj auto klientowi', 'Po zapisaniu wypożyczenie dostaje status <b>Aktywne</b>. Auto jest zablokowane na ten termin i nikt inny nie wypożyczy go w tych dniach.', null, null],
    ['Przyjmij zwrot', 'Gdy klient odda auto, wejdź w <b>Wypożyczenia</b> i kliknij „Zwrot auta” przy tej pozycji. Wpisz datę zwrotu i zatwierdź. Wypożyczenie zmieni status na „Zakończone”.', 'rentals', 'Przejdź do wypożyczeń'],
  ];
  const userSteps = [
    ['Załóż konto i zaloguj się', 'Masz już konto, więc możesz od razu wynajmować auta.', null, null],
    ['Wybierz auto', 'W zakładce <b>Samochody</b> zobaczysz flotę wraz ze stawką za dobę. Auta „W serwisie” są niedostępne.', 'cars', 'Przeglądaj samochody'],
    ['Wynajmij', 'Kliknij „Wynajmij” przy aucie albo „+ Nowe wypożyczenie”. Wybierz terminy „Od” i „Do”, a jeśli masz kod z zakładki <b>Promocje</b>, wpisz go — rabat policzy się sam.', 'new', 'Nowe wypożyczenie'],
    ['Odbierz i oddaj auto', 'Auto odbierasz w wypożyczalni, a przy zwrocie pracownik zamyka wypożyczenie. Całą historię zobaczysz w zakładce <b>Moje wypożyczenia</b>.', 'rentals', 'Moje wypożyczenia'],
  ];
  const steps = me.role === 'admin' ? adminSteps : userSteps;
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
];
let carsCache = [];

async function cars() {
  carsCache = await api('GET', '/cars');
  const admin = me.role === 'admin';
  view.innerHTML = `<div class="bar"><h1>Samochody</h1>${admin ? '<button class="primary" id="add">+ Dodaj auto</button>' : ''}</div>
  <div class="card scroll">${carsCache.length ? `<table>
    <tr><th>Auto</th><th>Nr rej.</th><th>Rok</th><th>Stawka / dobę</th><th>Status</th><th></th></tr>
    ${carsCache.map(c => `<tr data-status="${c.status}">
      <td>${esc(c.brand)} ${esc(c.model)}</td><td>${esc(c.plate)}</td><td>${c.year}</td><td>${money(c.daily_rate)}</td>
      <td><span class="badge ${c.status === 'available' ? 'ok' : 'warn'}">${c.status === 'available' ? 'Dostępny' : 'W serwisie'}</span></td>
      <td>${admin ? `<button class="link" data-edit="${c.id}">Edytuj</button><button class="link danger" data-del="${c.id}">Usuń</button>` : c.status === 'available' ? `<button class="link" data-rent="${c.id}">Wynajmij</button>` : ''}</td>
    </tr>`).join('')}</table>` : '<div class="empty">Brak samochodów.</div>'}</div>`;

  addFilter([['', 'Wszystkie statusy'], ['available', 'Dostępne'], ['maintenance', 'W serwisie']]);
  view.querySelectorAll('[data-rent]').forEach(b => b.onclick = () => newRental(Number(b.dataset.rent)));
  if (admin) $('#add').onclick = () => openForm({
    title: 'Nowy samochód', fields: carFields,
    onSubmit: async d => { await api('POST', '/cars', d); toast('Dodano samochód.'); cars(); },
  });
  view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const c = carsCache.find(x => x.id == b.dataset.edit);
    openForm({
      title: 'Edycja samochodu', fields: carFields, values: c,
      onSubmit: async d => { await api('PUT', `/cars/${c.id}`, d); toast('Zapisano zmiany.'); cars(); },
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
  view.innerHTML = `<div class="bar"><h1>${me.role === 'admin' ? 'Wypożyczenia' : 'Moje wypożyczenia'}</h1><button class="primary" id="add">+ Nowe wypożyczenie</button></div>
  <div class="card scroll">${list.length ? `<table>
    <tr><th>Auto</th><th>Klient</th><th>Od</th><th>Do</th><th>Zwrot</th><th>Koszt</th><th>Status</th><th></th></tr>
    ${list.map(r => {
      const overdue = r.status === 'active' && r.end_date < today;
      return `<tr data-status="${r.status === 'returned' ? 'returned' : overdue ? 'overdue' : 'active'}">
        <td>${esc(r.brand)} ${esc(r.model)} <small>(${esc(r.plate)})</small></td><td>${esc(r.customer_name)}</td>
        <td>${r.start_date}</td><td>${r.end_date}</td><td>${r.return_date || '—'}</td><td>${money(r.total_cost)}${Number(r.discount) > 0 ? `<br><small class="promo-tag">${esc(r.promo_code)} −${money(r.discount)}</small>` : ''}</td>
        <td><span class="badge ${r.status === 'returned' ? '' : overdue ? 'bad' : 'ok'}">${r.status === 'returned' ? 'Zakończone' : overdue ? 'Po terminie' : 'Aktywne'}</span></td>
        <td>${r.status === 'active' && me.role === 'admin' ? `<button class="link" data-ret="${r.id}">Zwrot auta</button>` : ''}</td>
      </tr>`;
    }).join('')}</table>` : '<div class="empty">Brak wypożyczeń.</div>'}</div>`;

  addFilter([['', 'Wszystkie statusy'], ['active', 'Aktywne'], ['overdue', 'Po terminie'], ['returned', 'Zakończone']]);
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
}

async function newRental(preCar) {
  const isAdmin = me.role === 'admin';
  const [custs, promoList] = await Promise.all([isAdmin ? api('GET', '/customers') : Promise.resolve([]), api('GET', '/promos')]);
  if (isAdmin && !custs.length) return toast('Najpierw dodaj klienta.', true);
  let want = preCar;

  openForm({
    title: 'Nowe wypożyczenie', submitLabel: 'Utwórz wypożyczenie',
    hint: 'Wybierz terminy, aby zobaczyć dostępne auta.',
    fields: [
      ...(isAdmin ? [{ name: 'customer_id', label: 'Klient', type: 'select', options: custs.map(c => [c.id, `${c.first_name} ${c.last_name}`]) }] : []),
      { name: 'start_date', label: 'Od', type: 'date', default: todayStr() },
      { name: 'end_date', label: 'Do', type: 'date', default: todayStr(1) },
      { name: 'car_id', label: 'Dostępne auto', type: 'select', options: [] },
      { name: 'promo_code', label: 'Kod promocyjny (opcjonalnie)' },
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

const tick = () => { $('#clock').textContent = new Date().toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' }); };
tick(); setInterval(tick, 30000);
setupAuth();
api('GET', '/auth/me').then(r => (r.user ? enter(r) : showAuth())).catch(() => showAuth());
