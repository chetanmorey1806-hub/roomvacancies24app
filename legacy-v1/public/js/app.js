import { html, icon, logo, rupees, toast, api } from './ui.js';
import { showMap, CITIES } from './map.js';

const TYPES = { single: 'Single Room', shared: 'Shared Room', '1bhk': '1 BHK', '2bhk': '2 BHK', '3bhk': '3 BHK' };
const GENDERS = { any: 'Anyone', boys: 'Boys only', girls: 'Girls only' };
const AMENITIES = {
  wifi: 'Wi-Fi', furnished: 'Furnished', bathroom: 'Attached bathroom', kitchen: 'Kitchen', water: '24-hour water',
  power: 'Power backup', parking: 'Parking', laundry: 'Washing machine', mess: 'Mess or tiffin', ac: 'AC', metro: 'Near metro or bus', garden: 'Garden',
};
const MAX_PHOTOS = 5;

const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');
let user = null;
let afterLogin = '#/';
let installPrompt = null;
let renderId = 0;
let unread = 0;
let draft = ''; // first message suggested when a chat is opened from a room

const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
const show = (markup) => { view.innerHTML = markup; };
const options = (map, selected) => Object.entries(map).map(([v, label]) => html`<option value="${v}" ${v === selected ? html`selected` : ''}>${label}</option>`);

/* ---------- shared pieces ---------- */

const picture = (item) => item.photos.length
  ? html`<img src="/uploads/${item.photos[0]}" alt="" loading="lazy">`
  : html`<div class="noimg">${icon(item.type)}</div>`;

const bookmark = (item) => item.mine ? '' : html`<button class="mark" data-save="${item.id}" aria-pressed="${item.saved}" aria-label="Save ${item.title}">${icon('bookmark')}</button>`;
const tile = (a) => html`<i class="tile" title="${AMENITIES[a]}">${icon(a)}</i>`;
const pill = (gender) => gender === 'any' ? '' : html`<span class="pill">${gender === 'boys' ? 'Boys' : 'Girls'}</span>`;
const need = (n) => `${n} ${n === 1 ? 'roommate' : 'roommates'} needed`;

const card = (item, manage = false) => html`<li class="card">
  <div class="pic">${picture(item)}${item.status === 'filled' ? html`<span class="filled">Filled</span>` : ''}${manage ? '' : bookmark(item)}</div>
  <div class="row"><h3><a href="#/room/${item.id}">${item.title}</a></h3><p class="price">${rupees(item.rent)}</p></div>
  <p class="meta">${item.area}, ${item.city}<br>${need(item.beds)}</p>
  <div class="row strong"><span>${item.deposit ? `${rupees(item.deposit)} deposit` : 'No deposit'}</span><span>${TYPES[item.type]}</span></div>
  ${item.amenities.length || item.gender !== 'any' ? html`<div class="row"><div class="tiles">${item.amenities.slice(0, 4).map(tile)}</div>${pill(item.gender)}</div>` : ''}
  ${manage ? html`<div class="card-actions">
    <a class="btn ghost small" href="#/edit/${item.id}">Edit</a>
    <button class="btn ghost small" data-status="${item.status === 'open' ? 'filled' : 'open'}" data-id="${item.id}">${item.status === 'open' ? 'Mark as filled' : 'Open again'}</button>
    <button class="btn ghost danger small" data-delete="${item.id}">Delete</button>
  </div>` : ''}
</li>`;

const avatar = (name) => html`<span class="avatar" aria-hidden="true">${[...name][0].toUpperCase()}</span>`;
const shortDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const upcoming = (iso) => Boolean(iso) && new Date(`${iso}T00:00`) > new Date();

const person = (p) => html`<li class="card person">
  <div class="who">${avatar(p.name)}<div><h3>${p.name}</h3>${p.college ? html`<p class="meta">${p.college}</p>` : ''}</div>${p.gender !== 'any' ? html`<span class="pill">${p.gender === 'boys' ? 'Boy' : 'Girl'}</span>` : ''}</div>
  <p>Looking for ${TYPES[p.type]} in <strong>${[p.area, p.city].filter(Boolean).join(', ')}</strong></p>
  <div class="row strong"><span>Up to ${rupees(p.budget)}</span><span>${upcoming(p.moveIn) ? `From ${shortDate(p.moveIn)}` : 'Moving now'}</span></div>
  ${p.note ? html`<p class="prose">${p.note}</p>` : ''}
  ${p.mine ? html`<a class="btn ghost small" href="#/seeking">Edit my entry</a>` : html`<a class="btn small" href="#/chat/${p.userId}">${icon('message')} Chat</a>`}
</li>`;

const empty = (name, title, body, actions) => html`<div class="empty">${icon(name)}<h2>${title}</h2><p>${body}</p><div class="actions">${actions}</div></div>`;

const field = (name, label, control, hint) => html`<div class="field"><label for="f-${name}">${label}</label>${control}
  ${hint ? html`<p class="hint">${hint}</p>` : ''}<p class="err" id="e-${name}" data-err="${name}"></p></div>`;
const input = (name, label, attrs, value = '', hint) =>
  field(name, label, html`<input id="f-${name}" name="${name}" value="${value}" aria-describedby="e-${name}" ${attrs}>`, hint);

function chrome() {
  const here = location.hash || '#/';
  const home = /^#\/(\?|search|$)/.test(here);
  const current = (href) => (href === '#/' ? home : here.startsWith(href)) ? html`aria-current="page"` : '';
  const badge = unread ? html`<b class="badge">${unread > 9 ? '9+' : unread}<span class="sr"> unread</span></b>` : '';
  const links = [['#/', 'Home', 'home'], ['#/chat', 'Chat', 'message'], ['#/post', 'Post', 'plus'], ['#/saved', 'Saved', 'bookmark'], ['#/account', user ? 'Account' : 'Log in', 'user']];
  $('#top').innerHTML = html`<div class="wrap bar">${logo}
    <nav class="links" aria-label="Main">${user ? links.filter(([h]) => h !== '#/post').map(([h, l]) => html`<a href="${h}" ${current(h)}>${l}${h === '#/chat' ? badge : ''}</a>`)
      : html`<a href="#/" ${current('#/')}>Home</a><a href="#/login" ${current('#/login')}>Log in</a>`}</nav>
    <div class="bar-end">${user ? html`<a class="btn small" href="#/post">Post vacancy</a>` : html`<a class="btn small" href="#/register">Register</a>`}</div></div>`;
  $('#tabs').innerHTML = html`${links.map(([h, l, i]) => html`<a href="${h}" class="${i === 'plus' ? 'post' : ''}" ${current(h)}>${icon(i)}${l}${i === 'message' ? badge : ''}</a>`)}`;
  $('#foot').innerHTML = html`<div class="wrap"><p><strong>Room Vacancy 24 – <em>Your Room, Our Priority!</em></strong></p>
    ${installPrompt ? html`<button class="btn ghost small" id="install">Install app</button>` : ''}</div>`;
}

/* ---------- home, logged out ---------- */

function landing() {
  show(html`<section class="hero"><div class="wrap hero-grid"><div>
      <h1>Find Your <em>Perfect Room</em></h1>
      <p>Rooms, flats and roommate vacancies, posted by students for students.</p>
      <div class="actions"><a class="btn" href="#/register">Register to see rooms</a><a class="btn ghost" href="#/login">Log in</a></div>
    </div><div class="hero-art"><img src="/icons/room.svg" alt="" width="560" height="420"></div></div>
    <svg class="wave" viewBox="0 0 1200 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70C220 10 420 100 700 62S1080 0 1200 30v80H0z" fill="#8fc0fb"/><path d="M0 88C260 40 480 108 760 78s320-50 440-34v66H0z" fill="#035adb"/><path d="M0 104c300-34 560 4 800-14s300-24 400-16v36H0z" fill="#f5f8fd"/></svg>
  </section>
  <div class="wrap"><div class="section home-mid">
      <section><div class="section-head"><h2>What are you looking for?</h2></div>
        <div class="types">${Object.entries(TYPES).slice(0, 4).map(([t, l]) => html`<a href="#/search?type=${t}"><i>${icon(t)}</i>${l}</a>`)}</div></section>
      <a class="cta" href="#/post">${icon('megaphone')}<span><strong>Post Your Vacancy</strong>Need a roommate? List your room.</span><span class="icon go">${icon('arrow')}</span></a>
    </div>
    <section class="section" style="padding-top:0">${empty('user', 'Vacancies are for registered students', 'Register once to see rooms, locations and phone numbers.', html`<a class="btn" href="#/register">Register</a><a class="btn ghost" href="#/login">Log in</a>`)}</section></div>`);
}

/* ---------- browse: places and people ---------- */

async function browse(isCurrent, params) {
  if (!user) return landing();
  const state = Object.fromEntries(['q', 'type', 'gender', 'maxRent', 'sort'].map((k) => [k, params.get(k) ?? '']));
  let tab = params.get('tab') === 'people' ? 'people' : 'place';
  const rents = { '': 'Any rent', 3000: 'Up to ₹3,000', 5000: 'Up to ₹5,000', 8000: 'Up to ₹8,000', 12000: 'Up to ₹12,000', 20000: 'Up to ₹20,000' };
  show(html`<form id="filters" role="search">
    <section class="browse"><div class="wrap">
      <p>Hello, ${user.name.split(' ')[0]}!</p><h1>Browse</h1><p class="tag">Find a roommate or a room that suits you</p>
      <div class="glass">${icon('pin')}<input type="search" name="q" value="${state.q}" aria-label="City or area" placeholder="Enter city or area" enterkeyhint="search"><button aria-label="Search">${icon('search')}</button></div>
      <fieldset class="strip" aria-label="Room type">${[['', 'All'], ...Object.entries(TYPES)].map(([v, l]) => html`<label class="chip"><input type="radio" name="type" value="${v}" ${v === state.type ? html`checked` : ''}><span>${l}</span></label>`)}</fieldset>
    </div></section>
    <div class="sheet"><div class="wrap">
      <div class="tabs">${[['place', 'Place'], ['people', 'People']].map(([t, l]) => html`<button type="button" data-tab="${t}" aria-pressed="${t === tab}">${l}</button>`)}</div>
      <div class="selects"><label>Rent<select name="maxRent">${['', 3000, 5000, 8000, 12000, 20000].map((v) => html`<option value="${v}" ${String(v) === state.maxRent ? html`selected` : ''}>${rents[v]}</option>`)}</select></label>
        <label>For<select name="gender">${options({ '': 'Anyone', boys: 'Boys', girls: 'Girls' }, state.gender)}</select></label>
        <label>Sort by<select name="sort">${options({ '': 'Newest', low: 'Lowest rent', high: 'Highest rent' }, state.sort)}</select></label></div>
      <a class="join" href="#/seeking">${icon('user')}<span><strong>Looking for a room?</strong>Add yourself so others can find you.</span>${icon('arrow')}</a>
      <p class="count" role="status"></p><ul class="grid" id="results"></ul><div class="more"></div>
    </div></div></form>`);
  const form = $('#filters');
  let page = 1;
  let request = 0;

  async function load(reset) {
    if (reset) page = 1;
    const mine = ++request;
    const people = tab === 'people';
    $('.selects').hidden = people;
    $('.join').hidden = !people;
    const qs = new URLSearchParams([...new FormData(form)].filter(([k, v]) => v && !(people && ['maxRent', 'gender', 'sort'].includes(k))));
    const filtered = qs.size > 0;
    const send = new URLSearchParams(qs);
    send.set('page', page);
    if (people) qs.set('tab', tab);
    // Keep filters in the address so Back from a room returns to the same results.
    history.replaceState(null, '', `#/${qs.size ? `?${qs}` : ''}`);
    const data = await api('GET', `/api/${people ? 'people' : 'vacancies'}?${send}`);
    if (mine !== request || !isCurrent()) return;
    const list = $('#results');
    const cards = html`${data.items.map((i) => (people ? person(i) : card(i)))}`;
    if (reset) list.innerHTML = cards; else list.insertAdjacentHTML('beforeend', cards);
    const noun = people ? ['student looking', 'students looking'] : ['vacancy', 'vacancies'];
    $('.count').textContent = data.total ? `${data.total} ${noun[data.total === 1 ? 0 : 1]}` : '';
    $('.more').innerHTML = data.hasMore ? html`<button type="button" class="btn ghost" id="more">Show more</button>`
      : data.total ? ''
      : filtered ? empty('search', people ? 'No students match' : 'No rooms match', 'Try a nearby area or a different room type.', html`<button type="button" class="btn ghost" id="clear">Clear filters</button>`)
      : people ? empty('shared', 'No one is listed yet', 'Add yourself and students with a free bed can message you.', html`<a class="btn" href="#/seeking">Add myself</a>`)
      : empty('1bhk', 'No vacancies yet', 'Be the first to post a room.', html`<a class="btn" href="#/post">Post vacancy</a>`);
  }
  const reload = (reset) => load(reset).catch((e) => toast(e.message));
  form.addEventListener('submit', (e) => { e.preventDefault(); reload(true); });
  form.addEventListener('change', (e) => { if (e.target.name !== 'q') reload(true); });
  form.addEventListener('click', (e) => {
    const next = e.target.closest('[data-tab]');
    if (next) {
      tab = next.dataset.tab;
      for (const b of form.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b === next);
      $('#results').innerHTML = '';
      $('.more').innerHTML = '';
      reload(true);
    } else if (e.target.id === 'more') {
      e.target.disabled = true;
      page++;
      reload(false);
    } else if (e.target.id === 'clear') {
      go(tab === 'people' ? '#/?tab=people' : '#/');
    }
  });
  await load(true);
}

/* ---------- room detail ---------- */

async function room(isCurrent, params, id) {
  const { item } = await api('GET', `/api/vacancies/${encodeURIComponent(id)}`);
  if (!isCurrent()) return;
  const message = `Hi, I saw your vacancy "${item.title}" in ${item.area} on Room Vacancy 24. Is it still available?`;
  const place = [item.address, item.area, item.city].filter(Boolean).join(', ');
  const directions = `https://www.google.com/maps/search/?api=1&query=${item.lat != null ? `${item.lat},${item.lng}` : encodeURIComponent(place)}`;
  const canChat = !item.mine && item.status === 'open';
  show(html`<article class="room">
    <header class="cover">${item.photos.length ? html`<img src="/uploads/${item.photos[0]}" alt="Photo of ${item.title}">` : html`<div class="noimg">${icon(item.type)}</div>`}
      <div class="wrap"><a class="round" href="#/" data-back aria-label="Back">${icon('back')}</a>
        <div class="cover-text"><div class="pills">${pill(item.gender)}${item.status === 'filled' ? html`<span class="pill">Filled</span>` : ''}</div>
          <h1>${item.title}</h1><p>${TYPES[item.type]} in ${item.area}, ${item.city}</p></div></div></header>
    <div class="sheet"><div class="wrap">${bookmark(item)}
      ${item.photos.length > 1 ? html`<div class="thumbs">${item.photos.map((p, i) => html`<button data-photo="${p}" aria-pressed="${i === 0}" aria-label="Photo ${i + 1}"><img src="/uploads/${p}" alt=""></button>`)}</div>` : ''}
      <dl class="stats"><div><dd>${rupees(item.rent)}</dd><dt>Monthly rent</dt></div><div><dd>${item.deposit ? rupees(item.deposit) : 'None'}</dd><dt>Deposit</dt></div><div><dd>${item.beds}</dd><dt>${item.beds === 1 ? 'Roommate needed' : 'Roommates needed'}</dt></div></dl>
      <div class="detail"><div class="info">
        ${item.amenities.length ? html`<section><h2>House amenities</h2><ul class="amen">${item.amenities.map((a) => html`<li>${tile(a)}${AMENITIES[a]}</li>`)}</ul></section>` : ''}
        <section><h2>Room details</h2><dl class="facts"><dt>Room type</dt><dd>${TYPES[item.type]}</dd><dt>Available</dt><dd>${upcoming(item.availableFrom) ? shortDate(item.availableFrom) : 'Immediately'}</dd>
          <dt>Living there now</dt><dd>${item.occupants || 'No one'}</dd><dt>For</dt><dd>${GENDERS[item.gender]}</dd></dl></section>
        ${item.description ? html`<section><h2>About this room</h2><p class="prose">${item.description}</p></section>` : ''}
        <section><h2>Location</h2><p>${place}</p>${item.lat != null ? html`<div class="map" id="map"></div>` : ''}
          <a class="btn ghost" style="margin-top:14px" href="${directions}" target="_blank" rel="noopener">${icon('pin')} Open in Google Maps</a></section>
      </div><aside class="contact"><div class="who">${avatar(item.owner.name)}<div><strong>${item.mine ? 'Posted by you' : item.owner.name}</strong>${item.owner.college ? html`<p class="meta">${item.owner.college}</p>` : ''}</div></div>
        <div class="stack">${item.mine ? html`<a class="btn" href="#/edit/${item.id}">Edit vacancy</a><a class="btn ghost" href="#/account">All my vacancies</a>`
          : item.phone ? html`<a class="btn" href="tel:+91${item.phone}">${icon('phone')} Call ${item.phone}</a><a class="btn ghost" href="https://wa.me/91${item.phone}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">${icon('chat')} WhatsApp</a>${canChat ? html`<a class="btn ghost wide-only" data-chat href="#/chat/${item.owner.id}">${icon('message')} Chat</a>` : ''}`
          : html`<p>This room is filled, so the contact number is hidden.</p>`}</div>
        ${item.mine ? '' : html`<p class="note">Visit the room before you pay any deposit.</p>`}</aside></div>
    </div></div>
    ${canChat ? html`<a class="fab" data-chat href="#/chat/${item.owner.id}" aria-label="Chat with ${item.owner.name}">${icon('message')}<span>Chat</span></a>` : ''}</article>`);
  for (const link of view.querySelectorAll('[data-chat]')) link.addEventListener('click', () => { draft = message; });
  if (item.lat != null) showMap($('#map'), { point: [item.lat, item.lng] }).catch(() => $('#map')?.remove());
}

/* ---------- looking for a room ---------- */

async function seeking(isCurrent) {
  const { item } = await api('GET', '/api/my/seeking');
  if (!isCurrent()) return;
  const v = item ?? { type: 'shared', gender: 'any' };
  show(html`<div class="wrap page narrow"><h1>I am looking for a room</h1><p class="hint">Registered students see this in the People tab and can message you. Your phone number is not shown.</p>
    <form class="panel form" novalidate style="margin-top:18px">
      ${field('type', 'Room type', html`<select id="f-type" name="type">${options(TYPES, v.type)}</select>`)}
      <div class="two">${input('city', 'City', html`list="cities" maxlength="60" required`, v.city)}${input('area', 'Area (optional)', html`maxlength="80"`, v.area)}</div>
      <datalist id="cities">${Object.keys(CITIES).map((c) => html`<option value="${c}">`)}</datalist>
      <div class="two">${input('budget', 'Budget per month (₹)', html`type="number" inputmode="numeric" min="100" required`, v.budget)}${input('moveIn', 'Moving in from', html`type="date"`, v.moveIn, 'Leave empty if you can move now.')}</div>
      ${field('gender', 'I am', html`<select id="f-gender" name="gender">${options({ any: 'Prefer not to say', boys: 'Boy', girls: 'Girl' }, v.gender)}</select>`)}
      ${field('note', 'Note (optional)', html`<textarea id="f-note" name="note" maxlength="300" placeholder="Course, food habits, sleep timings">${v.note}</textarea>`)}
      <p class="err" data-err="form" role="alert"></p>
      <button class="btn full">${item ? 'Save changes' : 'Add me to People'}</button>
      ${item ? html`<button type="button" class="btn ghost danger full" id="stop">I found a room, remove me</button>` : ''}</form></div>`);
  const form = $('form', view);
  onSubmit(form, async () => {
    await api('PUT', '/api/my/seeking', Object.fromEntries(new FormData(form)));
    toast(item ? 'Changes saved' : 'You are now listed in People');
    go('#/?tab=people');
  });
  $('#stop')?.addEventListener('click', async () => {
    try { await api('DELETE', '/api/my/seeking'); toast('You are no longer listed'); go('#/?tab=people'); } catch (e) { toast(e.message); }
  });
}

/* ---------- chat ---------- */

const when = (ms) => {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

async function chat(isCurrent, params, id) {
  if (id) return conversation(isCurrent, id);
  const { items } = await api('GET', '/api/chats');
  if (!isCurrent()) return;
  show(html`<div class="wrap page narrow"><h1 style="margin-bottom:18px">Chat</h1>${items.length
    ? html`<ul class="chats">${items.map((c) => html`<li><a href="#/chat/${c.id}">${avatar(c.name)}<span class="chat-text"><strong>${c.name}</strong><span>${c.fromMe ? 'You: ' : ''}${c.body}</span></span><span class="chat-end">${when(c.at)}${c.unread ? html`<b class="badge">${c.unread}<span class="sr"> unread</span></b>` : ''}</span></a></li>`)}</ul>`
    : empty('message', 'No chats yet', 'Open a room and tap Chat to message the student who posted it.', html`<a class="btn" href="#/">Find a room</a>`)}</div>`);
}

async function conversation(isCurrent, id) {
  const url = `/api/chats/${encodeURIComponent(id)}`;
  const first = await api('GET', url);
  if (!isCurrent()) return;
  show(html`<div class="wrap narrow talk"><header><a class="round" href="#/chat" aria-label="All chats">${icon('back')}</a>${avatar(first.partner.name)}<div><h1>${first.partner.name}</h1>${first.partner.college ? html`<p class="meta">${first.partner.college}</p>` : ''}</div></header>
    <ol id="messages" aria-live="polite"></ol>
    <form id="send" novalidate><p class="err" data-err="form" role="alert"></p><div><textarea name="body" rows="1" maxlength="1000" aria-label="Message" placeholder="Write a message">${draft}</textarea><button class="btn" aria-label="Send">${icon('send')}</button></div></form></div>`);
  draft = '';
  const list = $('#messages');
  let last = 0;
  const add = (messages) => {
    const fresh = messages.filter((m) => m.id > last);
    if (!fresh.length) return;
    last = fresh.at(-1).id;
    list.insertAdjacentHTML('beforeend', html`${fresh.map((m) => html`<li class="${m.fromMe ? 'me' : ''}"><p>${m.body}</p><time>${when(m.at)}</time></li>`)}`);
    list.scrollTop = list.scrollHeight;
  };
  add(first.messages);
  const pull = async () => add((await api('GET', `${url}?after=${last}`)).messages);
  const form = $('#send');
  onSubmit(form, async () => {
    const body = form.body.value.trim();
    if (!body) return;
    await api('POST', url, { body });
    form.body.value = '';
    await pull();
  });
  form.body.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); }
  });
  refreshUnread();
  const timer = setInterval(() => {
    if (!isCurrent()) clearInterval(timer);
    else if (!document.hidden) pull().catch(() => {});
  }, 4000);
}

async function refreshUnread() {
  if (!user || document.hidden) return;
  try {
    const { unread: n } = await api('GET', '/api/me');
    if (n !== unread) { unread = n; chrome(); }
  } catch { /* the next check will catch up */ }
}
setInterval(refreshUnread, 20000);

/* ---------- post and edit ---------- */

// Shrinks photos before upload. Redrawing also removes the GPS position phones store in them.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('unreadable'))), 'image/jpeg', 0.82));
}

async function post(isCurrent, params, id) {
  const item = id ? (await api('GET', `/api/vacancies/${encodeURIComponent(id)}`)).item : null;
  if (!isCurrent()) return;
  if (item && !item.mine) return go(`#/room/${item.id}`);
  const v = item ?? { type: 'shared', beds: 1, occupants: 1, gender: 'any', amenities: [], photos: [], phone: user.phone };
  const num = html`type="number" inputmode="numeric" required`;
  show(html`<div class="wrap page narrow"><h1>${item ? 'Edit vacancy' : 'Post your vacancy'}</h1>
    <form class="form" id="post" novalidate style="margin-top:18px">
      <section class="panel"><h2>The room</h2><div class="fields">
        <fieldset class="field"><legend>Room type</legend><div class="chips">${Object.entries(TYPES).map(([t, l]) => html`<label class="chip"><input type="radio" name="type" value="${t}" ${t === v.type ? html`checked` : ''}><span>${icon(t)}${l}</span></label>`)}</div><p class="err" data-err="type"></p></fieldset>
        ${input('title', 'Title', html`maxlength="80" required placeholder="1 roommate needed near COEP"`, v.title)}
        <div class="two">${input('rent', 'Rent per month (₹)', html`${num} min="100"`, v.rent, 'For one person, if the room is shared.')}${input('deposit', 'Deposit (₹)', html`type="number" inputmode="numeric" min="0" placeholder="0"`, v.deposit || '')}</div>
        <div class="two">${input('beds', 'Roommates needed', html`${num} min="1" max="20"`, v.beds)}${input('occupants', 'People already living there', html`type="number" inputmode="numeric" min="0" max="20"`, v.occupants)}</div>
        <div class="two">${field('gender', 'Who can apply', html`<select id="f-gender" name="gender">${options(GENDERS, v.gender)}</select>`)}${input('availableFrom', 'Available from', html`type="date"`, v.availableFrom, 'Leave empty if it is free now.')}</div>
      </div></section>
      <section class="panel"><h2>Location</h2><div class="fields">
        <div class="two">${input('city', 'City', html`list="cities" maxlength="60" required autocomplete="address-level2"`, v.city)}${input('area', 'Area', html`maxlength="80" required placeholder="Kothrud"`, v.area)}</div>
        <datalist id="cities">${Object.keys(CITIES).map((c) => html`<option value="${c}">`)}</datalist>
        ${input('address', 'Address or landmark', html`maxlength="200" placeholder="Building, street, nearby college"`, v.address)}
        <div class="field"><span class="label">Pin on map</span><button type="button" class="btn ghost small" id="locate">${icon('locate')} Use my location</button>
          <p class="hint" id="pin-state">${v.lat != null ? 'Pin placed. Drag it or tap the map to move it.' : 'Tap the map to mark the room.'}</p><div class="map" id="map"></div>
          <input type="hidden" name="lat" value="${v.lat ?? ''}"><input type="hidden" name="lng" value="${v.lng ?? ''}"><p class="err" data-err="lat"></p></div>
      </div></section>
      <section class="panel"><h2>Photos and details</h2><div class="fields">
        <div class="field"><span class="label">Photos (up to ${MAX_PHOTOS})</span><div class="photos" id="photos"></div><p class="err" data-err="photos"></p></div>
        <fieldset class="field"><legend>What’s included</legend><div class="chips">${Object.entries(AMENITIES).map(([a, l]) => html`<label class="chip"><input type="checkbox" name="amenity" value="${a}" ${v.amenities.includes(a) ? html`checked` : ''}><span>${l}</span></label>`)}</div></fieldset>
        ${field('description', 'Description', html`<textarea id="f-description" name="description" maxlength="1000" aria-describedby="e-description" placeholder="House rules, distance to college, food">${v.description}</textarea>`)}
        ${input('phone', 'Contact number', html`type="tel" inputmode="tel" required autocomplete="tel-national"`, v.phone, 'Registered students will see this number.')}
      </div></section>
      <p class="err" data-err="form" role="alert"></p>
      <button class="btn full">${item ? 'Save changes' : 'Post vacancy'}</button></form></div>`);

  const form = $('#post');
  const photos = v.photos.map((name) => ({ name, src: `/uploads/${name}` }));
  const drawPhotos = () => {
    $('#photos').innerHTML = html`${photos.map((p, i) => html`<div class="photo"><img src="${p.src}" alt="Photo ${i + 1}"><button type="button" data-remove="${i}" aria-label="Remove photo ${i + 1}">${icon('close')}</button></div>`)}
      ${photos.length < MAX_PHOTOS ? html`<label class="add">${icon('camera')}Add photos<input type="file" accept="image/*" multiple aria-label="Add photos"></label>` : ''}`;
  };
  drawPhotos();
  $('#photos').addEventListener('click', (e) => {
    const button = e.target.closest('[data-remove]');
    if (!button) return;
    const [gone] = photos.splice(Number(button.dataset.remove), 1);
    if (gone.blob) URL.revokeObjectURL(gone.src);
    drawPhotos();
  });
  $('#photos').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    const error = $('[data-err=photos]');
    error.textContent = '';
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) { error.textContent = `Only ${MAX_PHOTOS} photos can be added.`; break; }
      try {
        const blob = await shrink(file);
        if (photos.length < MAX_PHOTOS) photos.push({ blob, src: URL.createObjectURL(blob) });
      } catch {
        error.textContent = `${file.name} could not be opened. Use a JPG or PNG photo.`;
      }
    }
    if (form.isConnected) drawPhotos();
  });

  const setPin = ({ lat, lng }) => {
    form.lat.value = lat.toFixed(6);
    form.lng.value = lng.toFixed(6);
    $('#pin-state').textContent = 'Pin placed. Drag it or tap the map to move it.';
  };
  const cityPoint = () => Object.entries(CITIES).find(([c]) => c.toLowerCase() === form.city.value.trim().toLowerCase())?.[1];
  let map;
  showMap($('#map'), { point: v.lat != null ? [v.lat, v.lng] : null, onPick: setPin })
    .then((m) => { map = m; if (m && !m.hasPin() && cityPoint()) m.centre(cityPoint()); })
    .catch(() => { if (form.isConnected) { $('#map').remove(); $('#pin-state').textContent = 'The map could not load. You can still post with the address.'; } });
  form.city.addEventListener('change', () => { if (map && !map.hasPin() && cityPoint()) map.centre(cityPoint()); });
  $('#locate').addEventListener('click', () => {
    const state = $('#pin-state');
    if (!window.isSecureContext || !navigator.geolocation) { state.textContent = 'Location needs a secure (https) connection. Tap the map instead.'; return; }
    state.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { const p = { lat: coords.latitude, lng: coords.longitude }; if (map) map.pick([p.lat, p.lng]); else setPin(p); },
      () => { state.textContent = 'Location is blocked or unavailable. Tap the map instead.'; },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  });

  onSubmit(form, async () => {
    const data = new FormData(form);
    data.set('amenities', JSON.stringify(data.getAll('amenity')));
    data.delete('amenity');
    data.set('keepPhotos', JSON.stringify(photos.filter((p) => p.name).map((p) => p.name)));
    for (const p of photos) if (p.blob) data.append('photos', p.blob, 'photo.jpg');
    const saved = await api(item ? 'PUT' : 'POST', item ? `/api/vacancies/${item.id}` : '/api/vacancies', data);
    toast(item ? 'Changes saved' : 'Vacancy posted');
    go(`#/room/${saved.item.id}`);
  });
}

// Runs a form's action and puts any error beside the field it belongs to.
function onSubmit(form, action) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    for (const el of form.querySelectorAll('[data-err]')) el.textContent = '';
    for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
    const button = $('button:not([type=button])', form);
    button.disabled = true;
    try {
      await action();
    } catch (err) {
      const slot = (err.field && $(`[data-err="${err.field}"]`, form)) || $('[data-err=form]', form);
      slot.textContent = err.status === 401 && user ? 'Your login has expired. Log in from another tab, then submit again.' : err.message;
      const control = err.field && $(`#f-${err.field}`, form);
      if (control) { control.setAttribute('aria-invalid', 'true'); control.focus(); } else slot.scrollIntoView({ block: 'center' });
    } finally {
      button.disabled = false;
    }
  });
}

/* ---------- accounts ---------- */

function finishLogin(data) {
  user = data.user;
  const next = afterLogin;
  afterLogin = '#/';
  go(next);
}

const profileFields = (u = {}) => html`${input('name', 'Full name', html`required maxlength="60" autocomplete="name"`, u.name)}
  ${input('phone', 'Mobile number', html`type="tel" inputmode="tel" required autocomplete="tel-national"`, u.phone)}
  ${input('college', 'College (optional)', html`maxlength="120" autocomplete="organization"`, u.college)}`;

function login() {
  if (user) return go('#/account');
  show(html`<div class="wrap page"><div class="auth"><h1>Log in</h1><p class="lead">See rooms, locations and contact numbers.</p>
    <form class="panel form" novalidate>${input('email', 'Email', html`type="email" required autocomplete="email"`)}${input('password', 'Password', html`type="password" required autocomplete="current-password"`)}
    <p class="err" data-err="form" role="alert"></p><button class="btn full">Log in</button></form><p class="switch">New here? <a href="#/register">Register</a></p></div></div>`);
  const form = $('form', view);
  onSubmit(form, async () => finishLogin(await api('POST', '/api/login', Object.fromEntries(new FormData(form)))));
}

function register() {
  if (user) return go('#/account');
  show(html`<div class="wrap page"><div class="auth"><h1>Register</h1><p class="lead">One account to find a room or post your own vacancy.</p>
    <form class="panel form" novalidate>${profileFields()}${input('email', 'Email', html`type="email" required autocomplete="email"`)}${input('password', 'Password', html`type="password" required autocomplete="new-password"`, '', 'At least 8 characters.')}
    <p class="err" data-err="form" role="alert"></p><button class="btn full">Register</button></form><p class="switch">Already registered? <a href="#/login">Log in</a></p></div></div>`);
  const form = $('form', view);
  onSubmit(form, async () => finishLogin(await api('POST', '/api/register', Object.fromEntries(new FormData(form)))));
}

async function account(isCurrent) {
  const { items } = await api('GET', '/api/my/vacancies');
  if (!isCurrent()) return;
  show(html`<div class="wrap page"><div class="title-row"><div><h1>Hello, ${user.name.split(' ')[0]}</h1><p class="meta">${user.email}</p></div><button class="btn ghost small" id="logout">Log out</button></div>
    <section class="section"><div class="section-head"><h2>My vacancies</h2>${items.length ? html`<a href="#/post">Post another</a>` : ''}</div>
      ${items.length ? html`<ul class="grid">${items.map((i) => card(i, true))}</ul>` : empty('megaphone', 'You have not posted a room', 'Need a roommate? Posting takes about two minutes.', html`<a class="btn" href="#/post">Post vacancy</a>`)}</section>
    <section class="narrow"><h2 style="margin-bottom:16px">My details</h2><form class="panel form" novalidate>${profileFields(user)}<p class="err" data-err="form" role="alert"></p><button class="btn">Save details</button></form></section></div>`);
  const form = $('form', view);
  onSubmit(form, async () => {
    user = (await api('PUT', '/api/me', Object.fromEntries(new FormData(form)))).user;
    toast('Details saved');
  });
  $('#logout').addEventListener('click', async () => {
    try { await api('POST', '/api/logout'); user = null; unread = 0; go('#/'); } catch (e) { toast(e.message); }
  });
}

async function saved(isCurrent) {
  const { items } = await api('GET', '/api/saved');
  if (!isCurrent()) return;
  show(html`<div class="wrap page"><h1 style="margin-bottom:18px">Saved rooms</h1>${items.length ? html`<ul class="grid">${items.map((i) => card(i))}</ul>`
    : empty('bookmark', 'Nothing saved yet', 'Tap the bookmark on a room to keep it here.', html`<a class="btn" href="#/">Find a room</a>`)}</div>`);
}

/* ---------- actions shared by every page ---------- */

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-save], [data-status], [data-delete], [data-photo], [data-back], [data-skip], #install');
  if (!el) return;
  try {
    if (el.dataset.save) {
      const on = el.getAttribute('aria-pressed') !== 'true';
      await api(on ? 'PUT' : 'DELETE', `/api/saved/${el.dataset.save}`);
      el.setAttribute('aria-pressed', on);
      toast(on ? 'Saved' : 'Removed from saved');
    } else if (el.dataset.status) {
      await api('PATCH', `/api/vacancies/${el.dataset.id}/status`, { status: el.dataset.status });
      toast(el.dataset.status === 'filled' ? 'Marked as filled. Students no longer see it in search.' : 'Vacancy is open again');
      route();
    } else if (el.dataset.delete) {
      if (!confirm('Delete this vacancy and its photos? This cannot be undone.')) return;
      await api('DELETE', `/api/vacancies/${el.dataset.delete}`);
      toast('Vacancy deleted');
      route();
    } else if (el.dataset.photo) {
      $('.cover img').src = `/uploads/${el.dataset.photo}`;
      for (const b of document.querySelectorAll('.thumbs button')) b.setAttribute('aria-pressed', b === el);
    } else if ('back' in el.dataset) {
      if (cameFromSearch) { e.preventDefault(); history.back(); }
    } else if ('skip' in el.dataset) {
      e.preventDefault();
      view.focus();
    } else if (el.id === 'install') {
      const prompt = installPrompt;
      installPrompt = null;
      await prompt?.prompt();
      chrome();
    }
  } catch (err) {
    toast(err.message);
  }
});
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; chrome(); });

/* ---------- routing ---------- */

const PAGES = {
  '': { page: browse }, search: { page: browse, members: true }, seeking: { page: seeking, members: true }, chat: { page: chat, members: true }, room: { page: room, members: true }, post: { page: post, members: true },
  edit: { page: post, members: true }, saved: { page: saved, members: true }, account: { page: account, members: true }, login: { page: login }, register: { page: register },
};
let previous = null;
let cameFromSearch = false;

async function route() {
  const hash = location.hash || '#/';
  const [path, query = ''] = hash.slice(2).split('?');
  const [name, id] = path.split('/');
  const entry = PAGES[name] ?? PAGES[''];
  const mine = ++renderId;
  const isCurrent = () => mine === renderId;
  if (entry.members && !user) {
    afterLogin = hash;
    location.replace('#/login');
    return;
  }
  cameFromSearch = name === 'room' && ['', 'search', 'saved'].includes(previous);
  const moved = previous !== null && previous !== name;
  previous = name;
  document.body.dataset.page = name === 'chat' && id ? 'talk' : PAGES[name] ? (entry.page === browse && user ? 'browse' : name) : '';
  chrome();
  const slow = setTimeout(() => { if (isCurrent()) show(html`<p class="loading">Loading…</p>`); }, 250);
  try {
    await entry.page(isCurrent, new URLSearchParams(query), id);
  } catch (err) {
    if (!isCurrent()) return;
    if (err.status === 401) { user = null; afterLogin = hash; location.replace('#/login'); return; }
    show(html`<div class="wrap page">${empty('search', err.status === 404 ? 'Vacancy not found' : 'This page did not load', err.message,
      err.status === 404 ? html`<a class="btn" href="#/">Find a room</a>` : html`<button class="btn" id="retry">Try again</button>`)}</div>`);
    $('#retry')?.addEventListener('click', route);
  } finally {
    clearTimeout(slow);
  }
  if (moved && isCurrent()) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
}

window.addEventListener('hashchange', route);
await api('GET', '/api/me').then((d) => { user = d.user; unread = d.unread; }, () => {});
route();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
