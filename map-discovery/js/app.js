import { DEFAULT_CENTER, DEFAULT_ZOOM, MAP_ID } from './config.js';
import { CATEGORIES, loadItems } from './data.js';
import { icon } from './icons.js';
import { loadGoogleMaps } from './maps.js';

/* =============================================================================================================
   State
   ============================================================================================================= */
const S = {
  items: [],
  q: '',
  cats: new Set(),            // empty = every category
  time: 'any',                // any | today | week | weekend
  radius: 'any',              // any | 1 | 3 | 5 (miles)
  origin: { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng, label: DEFAULT_CENTER.label, mine: false },
  bounds: null,               // the map area results are limited to (null = no map / not limited)
  pendingBounds: null,        // where the map is now, when "update as I move" is off
  autoUpdate: true,
  selected: null,             // id
  hovered: null,              // id
  saved: new Set(JSON.parse(localStorage.getItem('md.saved') || '[]')),
  going: new Set(JSON.parse(localStorage.getItem('md.going') || '[]')),
  sheet: 'half',              // phones: peek | half | full
};
const G = { map: null, libs: null, markers: new Map(), you: null };
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const phone = () => matchMedia('(max-width: 767px)').matches;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* =============================================================================================================
   Time, distance and status helpers
   ============================================================================================================= */
const fmtTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
const sameDay = (a, b) => a.toDateString() === b.toDateString();
function dayLabel(d) {
  const now = new Date(), tmr = new Date(now); tmr.setDate(now.getDate() + 1);
  if (sameDay(d, now)) return 'Today';
  if (sameDay(d, tmr)) return 'Tomorrow';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}
const shortTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined }).replace(':00', '').replace(/\s/g, ' ');

function miles(a, b) {
  const R = 3958.8, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Places: open or closed right now from weekly hours; events: happening now / ended / starts at. */
function status(it, now = new Date()) {
  if (it.type === 'place') {
    const h = it.hours?.[now.getDay()], hr = now.getHours() + now.getMinutes() / 60;
    if (h && hr >= h[0] && hr < h[1]) return { tone: 'ok', text: `Open · until ${fmtTime(atHour(h[1]))}` };
    const next = nextOpen(it, now);
    return { tone: 'muted', text: next ? `Closed · opens ${next}` : 'Closed' };
  }
  const s = new Date(it.start), e = new Date(it.end);
  if (now >= s && now < e) return { tone: 'ok', text: 'Happening now' };
  if (now >= e) return { tone: 'muted', text: 'Ended' };
  if (it.capacity && it.going >= it.capacity) return { tone: 'warn', text: 'Full · waitlist' };
  if (it.capacity && it.capacity - it.going <= 5) return { tone: 'warn', text: `${it.capacity - it.going} spots left` };
  return null;
}
function atHour(h) { const d = new Date(); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d; }
function nextOpen(it, now) {
  for (let i = 0; i < 7; i++) {
    const d = new Date(now); d.setDate(now.getDate() + i);
    const h = it.hours?.[d.getDay()]; if (!h) continue;
    if (i === 0 && now.getHours() >= h[0]) continue;
    const t = atHour(h[0]);
    return `${i === 0 ? '' : i === 1 ? 'tomorrow ' : d.toLocaleDateString([], { weekday: 'short' }) + ' '}${fmtTime(t)}`;
  }
  return '';
}

function inTimeframe(it, tf, now = new Date()) {
  if (tf === 'any') return it.type === 'place' || new Date(it.end) > now;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  if (it.type === 'place') {   // places count when they're open at some point in the window
    const days = tf === 'today' ? [now.getDay()] : tf === 'weekend' ? [6, 0] : [0, 1, 2, 3, 4, 5, 6];
    return days.some((d) => it.hours?.[d]);
  }
  const s = new Date(it.start), e = new Date(it.end);
  if (e <= now) return false;
  if (tf === 'today') return sameDay(s, now) || (s <= now && e > now);
  if (tf === 'week') { const end = new Date(start); end.setDate(start.getDate() + 7); return s < end; }
  // weekend: the coming Saturday and Sunday (or this one, if it's already the weekend)
  const sat = new Date(start); sat.setDate(start.getDate() + ((6 - start.getDay() + 7) % 7) - (start.getDay() === 0 ? 1 : 0));
  const mon = new Date(sat); mon.setDate(sat.getDate() + 2);
  return s >= sat && s < mon;
}

/** The short label inside a map pin: "Network · 6 PM" for events, "Food · Open" for places. */
function pinLabel(it) {
  const c = CATEGORIES[it.category];
  if (it.type === 'event') { const s = new Date(it.start); return `${c.short} · ${sameDay(s, new Date()) ? shortTime(s) : s.toLocaleDateString([], { weekday: 'short' })}`; }
  const st = status(it);
  return `${c.short} · ${st?.tone === 'ok' ? 'Open' : 'Closed'}`;
}

/* =============================================================================================================
   Filtering
   ============================================================================================================= */
function visible() {
  const words = S.q.toLowerCase().split(/\s+/).filter(Boolean);
  return S.items
    .map((it) => ({ it, dist: miles(S.origin, it) }))
    .filter(({ it, dist }) =>
      (!S.cats.size || S.cats.has(it.category)) &&
      inTimeframe(it, S.time) &&
      (S.radius === 'any' || dist <= Number(S.radius)) &&
      (!S.bounds || S.bounds.contains({ lat: it.lat, lng: it.lng })) &&
      words.every((w) => [it.title, it.venue, it.address, it.description, it.organizer, CATEGORIES[it.category].label, ...(it.tags || [])].join(' ').toLowerCase().includes(w)))
    .sort((a, b) => (a.it.type === 'event' ? new Date(a.it.start) : Infinity) - (b.it.type === 'event' ? new Date(b.it.start) : Infinity) || a.dist - b.dist);
}
/** Same filters but ignoring the map area: tells the visitor how many results sit outside the view. */
function outsideCount() {
  if (!S.bounds) return 0;
  const keep = S.bounds; S.bounds = null; const all = visible().length; S.bounds = keep;
  return all - visible().length;
}

/* =============================================================================================================
   Rendering: filter pills, list, detail drawer
   ============================================================================================================= */
function renderFilters() {
  const cats = Object.entries(CATEGORIES).map(([k, c]) =>
    `<button type="button" class="pill" data-cat="${k}" aria-pressed="${S.cats.has(k)}" style="--c:${c.color}">${icon(c.icon, 16)}${esc(c.label)}</button>`).join('');
  const time = [['any', 'Any time'], ['today', 'Today'], ['week', 'This week'], ['weekend', 'Weekend']].map(([v, l]) =>
    `<button type="button" class="pill" data-time="${v}" aria-pressed="${S.time === v}">${l}</button>`).join('');
  const rad = [['any', 'Any distance'], ['1', '1 mi'], ['3', '3 mi'], ['5', '5 mi']].map(([v, l]) =>
    `<button type="button" class="pill" data-radius="${v}" aria-pressed="${S.radius === v}">${l}</button>`).join('');
  $('#cats').innerHTML = cats;
  $('#time').innerHTML = time;
  $('#radius').innerHTML = rad + `<button type="button" class="pill pill-ghost" id="locate" aria-pressed="${S.origin.mine}">${icon('locate', 16)}${S.origin.mine ? 'Near me' : 'Use my location'}</button>`;
  $('#origin-note').textContent = S.origin.mine ? 'Distances from your location.' : `Distances from ${S.origin.label}.`;
}

function card(it, dist) {
  const c = CATEGORIES[it.category], st = status(it), s = it.start ? new Date(it.start) : null;
  const when = it.type === 'event' ? `${dayLabel(s)} · ${fmtTime(s)}` : st?.text ?? '';
  return `<li>
    <article class="card${S.selected === it.id ? ' is-selected' : ''}${S.hovered === it.id ? ' is-hovered' : ''}" data-id="${it.id}">
      <button type="button" class="card-hit" data-open="${it.id}" aria-label="${esc(it.title)}, ${esc(when)}, ${dist.toFixed(1)} miles away"></button>
      <span class="card-ic" style="--c:${c.color}">${icon(c.icon, 18)}</span>
      <div class="card-body">
        <h3>${esc(it.title)}</h3>
        <p class="card-meta"><span>${esc(when)}</span><span aria-hidden="true">·</span><span>${dist.toFixed(1)} mi</span></p>
        <p class="card-venue">${esc(it.venue === it.title ? it.address : it.venue)}</p>
        <p class="card-tags"><span class="tag" style="--c:${c.color}">${esc(c.label)}</span>${it.type === 'event' && st ? `<span class="badge badge-${st.tone}">${esc(st.text)}</span>` : ''}${S.saved.has(it.id) ? `<span class="badge badge-ok">${icon('bookmark', 12)}Saved</span>` : ''}${S.going.has(it.id) ? `<span class="badge badge-ok">${icon('check', 12)}Going</span>` : ''}</p>
      </div>
    </article></li>`;
}

function renderList() {
  const rows = visible(), out = outsideCount();
  $('#count').innerHTML = `<b>${rows.length}</b> ${rows.length === 1 ? 'result' : 'results'}${S.bounds ? ' in this map area' : ''}${out ? ` · <button type="button" class="link" id="show-all">${out} more outside it</button>` : ''}`;
  $('#list').innerHTML = rows.length ? rows.map(({ it, dist }) => card(it, dist)).join('')
    : `<li class="empty"><p><b>Nothing matches here.</b></p><p>${S.bounds ? 'Zoom out or move the map, or ' : ''}<button type="button" class="link" id="reset">clear the filters</button>.</p></li>`;
  syncMarkers(rows.map((r) => r.it.id));
  $('#peek-count').textContent = `${rows.length} ${rows.length === 1 ? 'place or event' : 'places and events'}`;
}

function renderDrawer() {
  const it = S.items.find((x) => x.id === S.selected), dr = $('#drawer');
  if (!it) { dr.hidden = true; document.body.classList.remove('has-drawer'); return; }
  const c = CATEGORIES[it.category], st = status(it), s = it.start ? new Date(it.start) : null, e = it.end ? new Date(it.end) : null;
  const dist = miles(S.origin, it);
  const when = it.type === 'event'
    ? `${/^(Today|Tomorrow)$/.test(dayLabel(s)) ? dayLabel(s) + ', ' : ''}${s.toLocaleDateString([], { weekday: /^(Today|Tomorrow)$/.test(dayLabel(s)) ? undefined : 'long', month: 'long', day: 'numeric' })} · ${fmtTime(s)} – ${fmtTime(e)}`
    : (it.hours?.[new Date().getDay()] ? `Today ${fmtTime(atHour(it.hours[new Date().getDay()][0]))} – ${fmtTime(atHour(it.hours[new Date().getDay()][1]))}` : 'Closed today');
  const cap = it.type === 'event' ? (it.capacity ? `${it.going} going · ${it.capacity} spots` : `${it.going} going`) : null;
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${it.venue}, ${it.address}`)}`;
  dr.innerHTML = `
    <div class="drawer-grab" aria-hidden="true"></div>
    <header class="drawer-head">
      <span class="card-ic lg" style="--c:${c.color}">${icon(c.icon, 22)}</span>
      <div class="min0">
        <p class="eyebrowless"><span class="tag" style="--c:${c.color}">${esc(c.label)}</span>${it.sample ? '<span class="badge badge-muted">Sample</span>' : ''}</p>
        <h2 id="drawer-h">${esc(it.title)}</h2>
      </div>
      <button type="button" class="icon-btn" id="close-drawer" aria-label="Close details">${icon('x', 20)}</button>
    </header>
    ${st ? `<p class="status status-${st.tone}"><span class="dot" aria-hidden="true"></span>${esc(st.text)}</p>` : ''}
    <dl class="facts">
      <div><dt>${icon('calendar', 16)}<span class="sr">When</span></dt><dd>${esc(when)}</dd></div>
      <div><dt>${icon('pin', 16)}<span class="sr">Where</span></dt><dd><b>${esc(it.venue)}</b><br>${esc(it.address)}<br><span class="muted">${dist.toFixed(1)} mi ${S.origin.mine ? 'from you' : 'from ' + esc(S.origin.label)}</span></dd></div>
      ${cap ? `<div><dt>${icon('users', 16)}<span class="sr">Attendance</span></dt><dd>${esc(cap)}</dd></div>` : ''}
      <div><dt>${icon('user', 16)}<span class="sr">Host</span></dt><dd>${esc(it.organizer)}</dd></div>
      <div><dt>${icon('tag', 16)}<span class="sr">Price</span></dt><dd>${esc(it.price)}</dd></div>
    </dl>
    <p class="desc">${esc(it.description)}</p>
    ${it.tags?.length ? `<p class="tags">${it.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</p>` : ''}
    <div class="actions">
      <a class="btn btn-primary" href="${dir}" target="_blank" rel="noopener">${icon('directions', 18)}Get directions</a>
      ${it.type === 'event'
        ? `<button type="button" class="btn" data-going="${it.id}" aria-pressed="${S.going.has(it.id)}">${icon(S.going.has(it.id) ? 'check' : 'calendar', 18)}${S.going.has(it.id) ? 'Going' : 'RSVP'}</button>`
        : ''}
      <button type="button" class="btn" data-save="${it.id}" aria-pressed="${S.saved.has(it.id)}">${icon('bookmark', 18)}${S.saved.has(it.id) ? 'Saved' : 'Save'}</button>
    </div>
    ${it.sample ? '<p class="fine">Sample listing for this demo. The organizer and details are invented; the venue is real.</p>' : ''}`;
  dr.hidden = false;
  document.body.classList.add('has-drawer');
}

/* =============================================================================================================
   Markers (AdvancedMarkerElement with custom HTML pills)
   ============================================================================================================= */
function pinContent(it) {
  const c = CATEGORIES[it.category], el = document.createElement('div');
  el.className = 'pin';
  el.style.setProperty('--c', c.color);
  el.innerHTML = `<span class="pin-ic">${icon(c.icon, 13)}</span><span class="pin-t">${esc(pinLabel(it))}</span>`;
  el.addEventListener('pointerenter', () => hover(it.id, 'map'));
  el.addEventListener('pointerleave', () => hover(null, 'map'));
  return el;
}

function buildMarkers() {
  const { AdvancedMarkerElement } = G.libs.marker, CB = G.libs.marker.CollisionBehavior ?? google.maps.CollisionBehavior;
  for (const it of S.items) {
    const m = new AdvancedMarkerElement({
      map: G.map, position: { lat: it.lat, lng: it.lng }, content: pinContent(it), title: `${it.title} (${CATEGORIES[it.category].label})`,
      gmpClickable: true, zIndex: it.type === 'event' ? 2 : 1,
      // Dense areas stay readable: a lower-priority pin hides when it would overlap a higher one.
      collisionBehavior: CB?.OPTIONAL_AND_HIDES_LOWER_PRIORITY ?? 'OPTIONAL_AND_HIDES_LOWER_PRIORITY',
    });
    m.addEventListener('gmp-click', () => select(it.id, { from: 'map' }));
    G.markers.set(it.id, m);
  }
}

/** Only matching items keep a pin; the selected and hovered pins rise above the rest and can't be hidden. */
function syncMarkers(ids) {
  if (!G.map) return;
  const on = new Set(ids), CB = G.libs.marker.CollisionBehavior ?? google.maps.CollisionBehavior;
  for (const [id, m] of G.markers) {
    const it = S.items.find((x) => x.id === id), sel = S.selected === id, hov = S.hovered === id;
    m.map = on.has(id) || sel ? G.map : null;
    m.zIndex = sel ? 1000 : hov ? 900 : it.type === 'event' ? 2 : 1;
    m.collisionBehavior = sel || hov ? (CB?.REQUIRED ?? 'REQUIRED') : (CB?.OPTIONAL_AND_HIDES_LOWER_PRIORITY ?? 'OPTIONAL_AND_HIDES_LOWER_PRIORITY');
    m.content.classList.toggle('is-selected', sel);
    m.content.classList.toggle('is-hovered', hov && !sel);
  }
}

/* =============================================================================================================
   Map ⇄ list sync
   ============================================================================================================= */
function hover(id, from) {
  if (S.hovered === id) return;
  S.hovered = id;
  document.querySelectorAll('.card.is-hovered').forEach((c) => c.classList.remove('is-hovered'));
  if (id) document.querySelector(`.card[data-id="${id}"]`)?.classList.add('is-hovered');
  if (G.map) syncMarkers(visible().map((r) => r.it.id));
  if (from === 'map' && id) document.querySelector(`.card[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}

function select(id, { from } = {}) {
  S.selected = id;
  renderDrawer();
  document.querySelectorAll('.card.is-selected').forEach((c) => c.classList.remove('is-selected'));
  const el = id && document.querySelector(`.card[data-id="${id}"]`);
  if (el) { el.classList.add('is-selected'); if (from === 'map') el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); }
  if (G.map) syncMarkers(visible().map((r) => r.it.id));
  if (!id) { $(`.card-hit[data-open="${lastOpened}"]`)?.focus({ preventScroll: true }); return; }
  lastOpened = id;
  const it = S.items.find((x) => x.id === id);
  if (G.map && it) requestAnimationFrame(() => panToVisible(it));   // after the drawer has its size
  $('#close-drawer')?.focus({ preventScroll: true });
}
let lastOpened = null;

/**
 * Centers the pin in the part of the map that isn't covered: right of the sidebar and left of the detail drawer on
 * desktop, above the bottom sheet on phones. The offset is worked out in degrees at the target zoom (web mercator).
 */
function panToVisible(it) {
  const map = G.map;
  if (map.getZoom() < 14) map.setZoom(15);
  const z = map.getZoom(), lngPerPx = 360 / (256 * 2 ** z), latPerPx = lngPerPx * Math.cos((it.lat * Math.PI) / 180);
  let dx = 0, dy = 0;
  if (phone()) {
    // whatever covers the bottom: the detail sheet, else the list sheet
    const dr = $('#drawer'), top = Math.min(dr.hidden ? innerHeight : dr.getBoundingClientRect().top, $('#panel').getBoundingClientRect().top);
    dy = (innerHeight - Math.max(top, 120)) / 2;
  } else {
    // The drawer sits beside the sidebar on the left on desktop and on the right on tablets.
    const dr = $('#drawer'), d = dr.hidden ? null : dr.getBoundingClientRect(), onLeft = d && d.left < innerWidth / 2;
    const left = Math.max($('#panel').getBoundingClientRect().right, onLeft ? d.right : 0), right = d && !onLeft ? innerWidth - d.left : 0;
    dx = (left - right) / 2;   // > 0: the pin should sit right of the map's centre, so the centre moves west
  }
  map.panTo({ lat: it.lat - dy * latPerPx, lng: it.lng - dx * lngPerPx });
}

function onIdle() {
  const b = G.map.getBounds();
  if (!b) return;
  if (S.autoUpdate) { S.bounds = b; renderList(); $('#search-area').hidden = true; }
  else { S.pendingBounds = b; $('#search-area').hidden = !S.bounds || boundsEqual(b, S.bounds); }
}
const boundsEqual = (a, b) => a.toUrlValue(4) === b.toUrlValue(4);

/* =============================================================================================================
   Phones: draggable bottom sheet (peek ⇄ half ⇄ full)
   ============================================================================================================= */
const SNAP = { peek: () => innerHeight - 132, half: () => innerHeight * 0.5, full: () => 64 };
function setSheet(name) {
  S.sheet = name;
  const p = $('#panel');
  p.dataset.sheet = name;
  p.style.setProperty('--sheet-y', `${SNAP[name]()}px`);
  $('#sheet-handle').setAttribute('aria-label', name === 'full' ? 'Shrink the list' : 'Expand the list');
  $('#sheet-handle').setAttribute('aria-expanded', String(name !== 'peek'));
}
function bindSheet() {
  const p = $('#panel'), h = $('#sheet-handle');
  let y0 = 0, top0 = 0, dragging = false, moved = false;
  h.addEventListener('pointerdown', (e) => { if (!phone()) return; dragging = true; moved = false; y0 = e.clientY; top0 = SNAP[S.sheet](); h.setPointerCapture(e.pointerId); p.classList.add('dragging'); });
  h.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - y0; if (Math.abs(dy) > 4) moved = true;
    p.style.setProperty('--sheet-y', `${Math.min(SNAP.peek(), Math.max(SNAP.full(), top0 + dy))}px`);
  });
  const end = (e) => {
    if (!dragging) return; dragging = false; p.classList.remove('dragging');
    if (!moved) { setSheet(S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'half'); return; }
    const y = top0 + (e.clientY - y0), vel = e.clientY - y0;
    const order = ['full', 'half', 'peek'];
    let best = order.reduce((a, n) => (Math.abs(SNAP[n]() - y) < Math.abs(SNAP[a]() - y) ? n : a), 'half');
    // a short, deliberate drag still moves one step even if it didn't reach the next snap point
    if (best === S.sheet && Math.abs(vel) > 60) best = order[Math.max(0, Math.min(2, order.indexOf(S.sheet) + (vel > 0 ? 1 : -1)))];
    setSheet(best);
  };
  h.addEventListener('pointerup', end);
  h.addEventListener('pointercancel', end);
  h.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); setSheet(S.sheet === 'peek' ? 'half' : 'full'); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSheet(S.sheet === 'full' ? 'half' : 'peek'); }
  });
  addEventListener('resize', () => setSheet(S.sheet));
  setSheet('half');
}

/* =============================================================================================================
   Events
   ============================================================================================================= */
function persist() {
  localStorage.setItem('md.saved', JSON.stringify([...S.saved]));
  localStorage.setItem('md.going', JSON.stringify([...S.going]));
}

function bind() {
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; renderList(); });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a'); if (!t) return;
    if (t.dataset.cat) { S.cats.has(t.dataset.cat) ? S.cats.delete(t.dataset.cat) : S.cats.add(t.dataset.cat); renderFilters(); renderList(); }
    else if (t.dataset.time) { S.time = t.dataset.time; renderFilters(); renderList(); }
    else if (t.dataset.radius) { S.radius = t.dataset.radius; renderFilters(); renderList(); }
    else if (t.id === 'locate') locate();
    else if (t.dataset.open) select(t.dataset.open, { from: 'list' });
    else if (t.id === 'close-drawer') select(null);
    else if (t.dataset.save) { const id = t.dataset.save; S.saved.has(id) ? S.saved.delete(id) : S.saved.add(id); persist(); renderDrawer(); renderList(); $(`[data-save="${id}"]`)?.focus(); }
    else if (t.dataset.going) { const id = t.dataset.going; S.going.has(id) ? S.going.delete(id) : S.going.add(id); persist(); renderDrawer(); renderList(); $(`[data-going="${id}"]`)?.focus(); }
    else if (t.id === 'search-area') { S.bounds = S.pendingBounds; t.hidden = true; renderList(); }
    else if (t.id === 'show-all') { S.bounds = null; G.map?.fitBounds(itemsBounds(), boundsPadding()); }
    else if (t.id === 'reset') { S.q = ''; $('#q').value = ''; S.cats.clear(); S.time = 'any'; S.radius = 'any'; renderFilters(); if (G.map) G.map.fitBounds(itemsBounds(), boundsPadding()); else renderList(); }
  });
  $('#auto').addEventListener('change', (e) => { S.autoUpdate = e.target.checked; if (S.autoUpdate && G.map) onIdle(); });
  $('#list').addEventListener('pointerover', (e) => { const c = e.target.closest('.card'); if (c) hover(c.dataset.id, 'list'); });
  $('#list').addEventListener('pointerleave', () => hover(null, 'list'));
  $('#list').addEventListener('focusin', (e) => { const c = e.target.closest('.card'); if (c) hover(c.dataset.id, 'list'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.selected) select(null); });
  document.addEventListener('maps-auth-failure', (e) => banner(e.detail));
}

function locate() {
  const btn = $('#locate');
  if (!navigator.geolocation) { note('This browser can’t share a location. Distances stay from ' + DEFAULT_CENTER.label + '.'); return; }
  btn.disabled = true; btn.lastChild.textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(
    (p) => {
      S.origin = { lat: p.coords.latitude, lng: p.coords.longitude, label: 'your location', mine: true };
      if (G.map) {
        G.you ??= new G.libs.marker.AdvancedMarkerElement({ map: G.map, content: Object.assign(document.createElement('div'), { className: 'you', title: 'You are here' }), zIndex: 2000 });
        G.you.position = { lat: S.origin.lat, lng: S.origin.lng };
        if (miles(S.origin, DEFAULT_CENTER) < 60) G.map.panTo(G.you.position);
        else note('You’re far from these sample listings, so the map stays on Atlanta. Distances are from you.');
      }
      renderFilters(); renderList();
    },
    () => { note('Location wasn’t shared. Distances stay from ' + DEFAULT_CENTER.label + '.'); renderFilters(); },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}
function note(text) { const n = $('#toast'); n.textContent = text; n.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => (n.hidden = true), 5000); }

function itemsBounds() {
  const b = new google.maps.LatLngBounds();
  S.items.forEach((it) => b.extend({ lat: it.lat, lng: it.lng }));
  return b;
}
function boundsPadding() {
  if (phone()) return { top: 120, bottom: innerHeight * 0.5 + 20, left: 24, right: 24 };
  return { top: 140, bottom: 40, left: $('#panel').getBoundingClientRect().right + 24, right: 40 };
}

/* =============================================================================================================
   Map setup, Places jump-to search, failure banner
   ============================================================================================================= */
async function initMap() {
  G.libs = await loadGoogleMaps();
  const { Map } = G.libs.maps;
  G.map = new Map($('#map'), {
    mapId: MAP_ID,                         // vector map: fractional zoom, tilt/rotation, cloud styling
    center: { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng }, zoom: DEFAULT_ZOOM,
    renderingType: google.maps.RenderingType?.VECTOR,
    disableDefaultUI: true, zoomControl: true, zoomControlOptions: { position: google.maps.ControlPosition?.RIGHT_BOTTOM },
    gestureHandling: 'greedy', clickableIcons: false, isFractionalZoomEnabled: true,
  });
  buildMarkers();
  G.map.addListener('idle', onIdle);
  G.map.addListener('click', () => S.selected && select(null));
  G.map.fitBounds(itemsBounds(), boundsPadding());
  initPlaces();
}

/** "Jump to a place" with the new Places API autocomplete element; hidden if Places (New) isn't enabled. */
function initPlaces() {
  const host = $('#place-search');
  const PAE = G.libs.places?.PlaceAutocompleteElement;
  if (!PAE) { host.hidden = true; return; }
  try {
    const el = new PAE({ includedRegionCodes: ['us'], locationBias: { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng, radius: 50000 } });
    el.id = 'pac';
    el.setAttribute('placeholder', 'Jump to a neighborhood or address');
    el.setAttribute('aria-label', 'Jump to a place');
    host.append(el);
    const go = async (place) => {
      await place.fetchFields({ fields: ['displayName', 'location', 'viewport'] });
      if (place.viewport) G.map.fitBounds(place.viewport, boundsPadding());
      else if (place.location) { G.map.panTo(place.location); G.map.setZoom(15); }
    };
    // 'gmp-select' is the current event; 'gmp-placeselect' is its predecessor, still sent by some versions.
    el.addEventListener('gmp-select', ({ placePrediction }) => go(placePrediction.toPlace()).catch(() => note('Couldn’t open that place.')));
    el.addEventListener('gmp-placeselect', ({ place }) => go(place).catch(() => note('Couldn’t open that place.')));
    el.addEventListener('gmp-error', () => { host.hidden = true; });
  } catch { host.hidden = true; }
}

function banner(err) {
  const b = $('#setup');
  b.hidden = false;
  b.innerHTML = `${icon('layers', 22)}<div><h2>The map isn’t switched on yet</h2><p>${esc(err.message)}</p>
    <p class="muted">The list still works: search, filters, details and saving don’t need the map. Setup steps are at the top of <code>js/config.js</code>.</p></div>`;
  document.body.classList.add('no-map');
}

/* =============================================================================================================
   Start
   ============================================================================================================= */
(async function start() {
  S.items = await loadItems();
  if (S.items.some((i) => i.sample)) $('#sample-note').hidden = false;
  renderFilters();
  bind();
  bindSheet();
  renderList();
  try { await initMap(); }
  catch (err) { console.warn(err); banner(err); renderList(); }
})();
