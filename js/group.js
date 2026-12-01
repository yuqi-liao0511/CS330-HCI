// Prototype 1: group booking.
// Three screens, following the Nov 11 sketch:
//   1. Group availability: layered week grid. Drag down a day to highlight a time; a pop-up lists open rooms.
//   2. Your availability: drag to mark when you're free. A toggle switches between 1 and 2.
//   3. Confirm: pick a room in the pop-up to see a confirmation page, then a thank-you pop-up.
import { ROOMS, BUILDINGS, ROOM_TYPES, AMENITIES, roomById } from "./data.js";
import { store } from "./store.js";
import {
  $, $$, esc, todayKey, addDays, parseKey, shortDay, dayLabel, slotTime, rangeLabel, durationLabel, isPastSlot,
  busySlots, buildingName, typeName, colorFor, initials, toast, copyText, encode, decode, baseUrl, downloadIcs,
  openModal, closeModal, roomPhoto,
} from "./util.js";

const GRID_SLOTS = 26; // 8:00 AM – 9:00 PM in 30-minute slots
const DEFAULT_MSG = "Welcome to the group! Please fill out your availability.";
const SEAT_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 20];
const SHORT_AMEN = { screen: "TV", whiteboard: "Whiteboard", soundproof: "Soundproof", outlets: "Outlets", light: "Natural light", accessible: "Step-free" };

const mondayOf = (key) => addDays(key, -((parseKey(key).getDay() + 6) % 7));
const newPlan = () => ({
  v: 2, view: "group", title: "",
  weekStart: mondayOf(todayKey()),
  members: [{ name: "You", avail: [] }], active: 0, inviter: null, booker: null,
  filters: { seats: null, amen: [], types: [], buildings: [] },
  roomId: null, sel: null,
});

let plan;
let root;
let filterOpen = false;
let filterQuery = "";
const pop = { el: null, cell: null };

function save() { store.update((s) => { s.draft = plan; }); }
const cellKey = (day, s) => `${day}:${s}`;
const weekDays = () => Array.from({ length: 7 }, (_, i) => addDays(plan.weekStart, i));
const me = () => plan.members[plan.active];
// Booking just for yourself: no availability needed, every time counts as 1/1 available.
const solo = () => plan.members.length === 1;
// One person books for the group (stored by name so it survives links). Defaults to the first member.
const bookerIdx = () => { const i = plan.members.findIndex((m) => m.name === plan.booker); return i >= 0 ? i : 0; };
const bookerName = () => plan.members[bookerIdx()]?.name || "";
const isBooker = () => solo() || (plan.active >= 0 && bookerIdx() === plan.active);
const myName = () => (me() && me().name !== "You" ? me().name : "");

export function mountGroup(el) {
  root = el;
  root.addEventListener("click", onFilterClick);
  const d = store.get().draft;
  plan = d && d.v === 2 ? { ...newPlan(), ...d, filters: { ...newPlan().filters, ...(d.filters || {}) } } : newPlan();
  if (plan.weekStart < mondayOf(todayKey())) plan.weekStart = mondayOf(todayKey());
  if (plan.view === "room") plan.view = "group";
  if (plan.sel && plan.sel.day < todayKey()) plan.sel = null;
  if (plan.view === "confirm" && (!roomById(plan.roomId) || !plan.sel)) plan.view = "group";
  render();
}
export function refreshGroup() { if (root && !root.hidden) render(); }

// ---------------------------------------------------------------- sharing links
// Availability is packed per day as hex (4 slots per character).
function linkDays() {
  const days = new Set(weekDays());
  plan.members.forEach((m) => m.avail.forEach((k) => days.add(k.split(":")[0])));
  return [...days].filter((d) => d >= todayKey()).sort();
}
function pack(member, days) {
  const set = new Set(member.avail);
  return days.map((day) => {
    let hex = "";
    for (let g = 0; g < GRID_SLOTS; g += 4) {
      let v = 0; for (let k = 0; k < 4; k++) if (set.has(cellKey(day, g + k))) v |= 1 << k;
      hex += v.toString(16);
    }
    return hex;
  });
}
function unpack(arr, days) {
  const out = [];
  days.forEach((day, i) => {
    const hex = arr[i] || "";
    for (let g = 0; g < hex.length; g++) {
      const v = parseInt(hex[g], 16);
      for (let k = 0; k < 4; k++) if (v & (1 << k)) out.push(cellKey(day, g * 4 + k));
    }
  });
  return out;
}
function groupLink(extra = {}) {
  const days = linkDays();
  return `${baseUrl()}#plan/${encode({ t: plan.title, d: days, m: plan.members.map((m) => ({ n: m.name, a: pack(m, days) })), b: bookerName(), ...extra })}`;
}

// Opened from an invite or shared availability link (#plan/...)
export function loadSharedPlan(data) {
  const obj = decode(data);
  if (!obj || !Array.isArray(obj.m)) { toast("That group link could not be read"); return; }
  const prevName = plan ? myName() : "";
  plan = newPlan();
  plan.title = obj.t || "";
  plan.members = obj.m.map((m) => ({ name: m.n, avail: unpack(m.a, obj.d || []) }));
  plan.booker = obj.b || null;
  const firstDay = (obj.d || []).find((d) => d >= todayKey());
  if (firstDay) plan.weekStart = mondayOf(firstDay);
  if (obj.i) {
    // An invite: open "Fill out your availability" as the invited person.
    plan.inviter = obj.i;
    plan.view = "mine";
    plan.active = obj.to ? plan.members.findIndex((m) => m.name === obj.to) : -1;
  } else {
    plan.active = prevName ? plan.members.findIndex((m) => m.name === prevName) : -1;
    toast("Group availability loaded");
  }
  closePopover();
  save(); render();
}

// ---------------------------------------------------------------- render
function render() {
  closePopover();
  if (plan.view === "confirm") return renderConfirm();
  const group = plan.view === "group";
  root.innerHTML = `
    <div class="gb card">
      <div class="gb-head">
        <div>
          <h1>${group ? "Group Booking" : "Fill out your availability"}</h1>
          ${!group && plan.inviter ? `<p class="lede">${esc(plan.inviter)} invited you to the group${plan.title ? ` for <b>${esc(plan.title)}</b>` : ""}.</p>` : ""}
          ${group ? `<div class="avatars" style="margin-top:12px">${avatarRow()}<button class="round-btn" id="g-invite" aria-label="Invite a group member" title="Invite a group member">+</button>
            ${solo() ? "" : `<span class="booker-note">Booker: <b>${esc(bookerName())}</b>${isBooker() && bookerName() !== "You" ? " (you)" : ""}</span>`}</div>
          <div class="chips filter-row" style="margin-top:10px" aria-label="Room filters">${activeFilterChips()}<button class="chip add" id="g-filter" aria-expanded="${filterOpen}" aria-label="Add a room filter" title="Add a room filter">+</button></div>
          ${filterOpen ? filterPanel() : ""}` : ""}
        </div>
        <div class="gb-toggle">
          ${youAvatar()}
          <button class="btn sm" id="g-toggle">${group ? "Your availability" : "Group availability"}</button>
          ${group ? `<button class="btn sm" id="g-reset" title="Clear the group, availability and filters">Reset</button>` : ""}
        </div>
      </div>
      ${!group && plan.active === -1 ? `<div class="who-card">
        <strong>Who are you?</strong>
        ${plan.members.filter((m) => m.name !== "You").map((m) => `<button class="btn sm" data-iam="${esc(m.name)}">${esc(m.name)}</button>`).join("")}
        <input type="text" id="iam-new" placeholder="Your name" aria-label="Your name" style="width:160px"><button class="btn sm primary" id="iam-add">That's me</button>
      </div>` : ""}
      ${weekNav()}
      <div class="wk-wrap">${weekGrid(group ? "g-group" : "g-mine")}</div>
      <div class="gb-foot">
        ${group ? heatLegend() : `<span class="small muted">Drag to mark when you're free. Drag over marked times to erase.</span>
          <span class="spacer"></span>
          <button class="btn sm" id="g-share-back">Copy link to share your times</button>`}
      </div>
    </div>
    <div class="wk-pop" id="wk-pop" role="dialog" aria-label="Time details" hidden></div>`;

  pop.el = $("#wk-pop", root);
  paintWeek(group);
  wireCommon();
  if (group) { wireGroup(); if (plan.sel) showRoomsPopover(); } else wireMine();
}

function avatar(m, i, size = "") {
  const empty = !m.avail.length && !solo();
  const booker = !solo() && i === bookerIdx();
  return `<span class="avatar ${size} ${empty ? "pending" : ""} ${booker ? "booker" : ""}" style="--c:${colorFor(i)}" title="${esc(m.name)}${booker ? " · booker" : ""}${empty ? " (no times yet)" : ""}">${esc(initials(m.name))}</span>`;
}
function avatarRow(list = plan.members.map((m, i) => [m, i])) {
  return list.map(([m, i]) => avatar(m, i)).join("");
}
function youAvatar() {
  const m = me();
  return m ? avatar(m, plan.active) : `<span class="avatar pending" style="--c:var(--muted)" title="You">?</span>`;
}

function weekNav() {
  const days = weekDays();
  const atStart = plan.weekStart <= mondayOf(todayKey());
  const a = parseKey(days[0]), b = parseKey(days[6]);
  const fmt = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `<div class="wk-nav">
    <button class="btn sm ghost" data-week="-1" ${atStart ? "disabled" : ""} aria-label="Previous week">‹</button>
    <span>${fmt(a)} – ${fmt(b)}</span>
    <button class="btn sm ghost" data-week="1" aria-label="Next week">›</button>
  </div>`;
}

function weekGrid(id) {
  const days = weekDays();
  let html = `<div class="wk" id="${id}">`;
  html += `<div></div>` + days.map((d) => {
    const x = shortDay(d), wd = parseKey(d).toLocaleDateString(undefined, { weekday: "long" });
    return `<div class="wk-h ${d === todayKey() ? "today" : ""}"><span class="long">${esc(wd)}</span><span class="short">${esc(x.wd)}</span><small>${esc(x.md)}</small></div>`;
  }).join("");
  for (let s = 0; s < GRID_SLOTS; s++) {
    html += `<div class="wk-t">${s % 2 === 0 ? slotTime(s).replace(":00 ", " ") : ""}</div>`;
    days.forEach((d) => { html += `<div class="wk-c ${s % 2 ? "half" : ""}" data-d="${d}" data-s="${s}"></div>`; });
  }
  return html + `</div>`;
}

function counts() {
  const map = new Map();
  plan.members.forEach((m, i) => m.avail.forEach((k) => { if (!map.has(k)) map.set(k, []); map.get(k).push(i); }));
  return map;
}
// Layered availability (like when2meet): each available person adds an equal layer of green,
// so opacity = available / group size. Everyone free = solid green; nobody = white.
function heat(n, total) {
  if (!total || !n) return "";
  return `rgba(46, 139, 87, ${(n / total).toFixed(3)})`;
}
function heatLegend() {
  if (solo()) {
    return `<span class="small muted">Just you, so every time counts as available (1/1). Drag down a day to highlight a time and see open rooms. To compare times with others, invite them with +.</span>`;
  }
  const total = plan.members.length;
  const anyAvail = plan.members.some((m) => m.avail.length);
  return `<div class="legend"><span>0/${total}</span>${Array.from({ length: total + 1 }, (_, i) => `<span class="sw" style="background:${heat(i, total) || "#fff"}"></span>`).join("")}<span>${total}/${total} available</span></div>
    <span class="spacer"></span>
    <span class="small muted">${anyAvail ? "Drag down a day to highlight a time and see open rooms." : "Ask everyone to fill out their availability, then drag down a day to highlight a time and see open rooms."}</span>`;
}

function paintWeek(group) {
  const total = plan.members.length;
  const cnt = counts();
  const mine = new Set(me()?.avail || []);
  $$(".wk-c", root).forEach((c) => {
    const d = c.dataset.d, s = +c.dataset.s, k = cellKey(d, s);
    const past = isPastSlot(d, s);
    c.classList.toggle("past", past);
    if (group) {
      const n = solo() ? 1 : (cnt.get(k) || []).length;
      c.style.backgroundColor = past || solo() ? "" : heat(n, total);
      c.title = past ? "" : `${dayLabel(d)} ${slotTime(s)} · ${n}/${total} free`;
      c.classList.toggle("sel", !!plan.sel && plan.sel.day === d && s >= plan.sel.start && s < plan.sel.end);
    } else {
      c.classList.toggle("on", mine.has(k));
    }
  });
}

// ---------------------------------------------------------------- filters
function filterOptions() {
  const f = plan.filters;
  return [
    ...SEAT_OPTIONS.map((n) => ({ kind: "seats", v: n, label: `+${n}`, hint: `Seats ${n} or more`, on: f.seats === n })),
    ...Object.keys(AMENITIES).map((a) => ({ kind: "amen", v: a, label: SHORT_AMEN[a], hint: AMENITIES[a], on: f.amen.includes(a) })),
    ...Object.entries(ROOM_TYPES).map(([k, v]) => ({ kind: "types", v: k, label: v, hint: "Room type", on: f.types.includes(k) })),
    ...Object.entries(BUILDINGS).map(([k, b]) => ({ kind: "buildings", v: k, label: b.name, hint: "Building", on: f.buildings.includes(k) })),
  ];
}
function activeFilterChips() {
  return filterOptions().filter((o) => o.on).map((o) =>
    `<button class="chip" aria-pressed="true" data-fopt="${o.kind}|${o.v}" title="Remove filter: ${esc(o.hint)}">${esc(o.label)} <span aria-hidden="true">×</span></button>`).join("");
}
function filterPanel() {
  return `<div class="filter-panel" id="filter-panel">
    <input type="text" id="f-q" placeholder="Search filters (TV, soundproof, Mudd…)" value="${esc(filterQuery)}" aria-label="Search filters">
    <div class="chips" id="f-opts" style="margin-top:8px">${filterOptionChips()}</div>
  </div>`;
}
function filterOptionChips() {
  const q = filterQuery.trim().toLowerCase();
  const list = filterOptions().filter((o) => !q || (o.label + " " + o.hint).toLowerCase().includes(q));
  return list.map((o) => `<button class="chip" aria-pressed="${o.on}" data-fopt="${o.kind}|${o.v}" title="${esc(o.hint)}">${esc(o.label)}</button>`).join("")
    || `<span class="small muted">No filters match “${esc(filterQuery)}”.</span>`;
}
function toggleFilter(kind, v) {
  const f = plan.filters;
  if (kind === "seats") f.seats = f.seats === +v ? null : +v;
  else f[kind] = f[kind].includes(v) ? f[kind].filter((x) => x !== v) : [...f[kind], v];
  save(); render();
  if (filterOpen) $("#f-q", root)?.focus();
}

// Is the room free for the whole range, and does it match the filters?
function roomStatus(room, day, start, end) {
  const f = plan.filters;
  const busy = busySlots(room.id, day);
  let free = true;
  for (let s = start; s < end; s++) if (busy.has(s) || isPastSlot(day, s)) { free = false; break; }
  const reasons = [];
  const need = f.seats || plan.members.length;
  if (room.cap < need) reasons.push(`Seats ${room.cap}`);
  const missing = f.amen.filter((a) => !room.amen.includes(a));
  if (missing.length) reasons.push("No " + missing.map((a) => SHORT_AMEN[a].toLowerCase()).join(", "));
  if (f.types.length && !f.types.includes(room.type)) reasons.push(typeName(room.type));
  if (f.buildings.length && !f.buildings.includes(room.b)) reasons.push("Other building");
  if ((end - start) / 2 > room.maxH) reasons.push(`Max ${room.maxH} h`);
  if (room.access !== "All students") reasons.push("Restricted");
  return { free, reasons };
}
function roomTags(room) {
  return `${room.amen.includes("screen") ? `<span class="tag">TV</span>` : ""}<span class="tag">+${room.cap}</span>`;
}

// ---------------------------------------------------------------- events
function wireCommon() {
  $("#g-toggle", root)?.addEventListener("click", () => { plan.view = plan.view === "group" ? "mine" : "group"; filterOpen = false; save(); render(); });
  $$("[data-week]", root).forEach((b) => b.addEventListener("click", () => {
    plan.weekStart = addDays(plan.weekStart, 7 * +b.dataset.week); save(); render();
  }));
}

function wireGroup() {
  $("#g-invite", root).addEventListener("click", openInvite);
  $("#g-reset", root).addEventListener("click", confirmReset);
  $("#g-filter", root).addEventListener("click", () => { filterOpen = !filterOpen; render(); if (filterOpen) $("#f-q", root)?.focus(); });
  $("#f-q", root)?.addEventListener("input", (e) => { filterQuery = e.target.value; $("#f-opts", root).innerHTML = filterOptionChips(); });

  // Drag down one day to highlight a time; on release, show the open rooms.
  const grid = $("#g-group", root);
  let anchor = null, moved = false;
  const range = (s) => {
    let start = Math.min(anchor.s, s), end = Math.max(anchor.s, s) + 1;
    while (start < end && isPastSlot(anchor.d, start)) start++;
    return { day: anchor.d, start, end };
  };
  const show = (r) => $$(".wk-c", grid).forEach((c) => c.classList.toggle("sel", c.dataset.d === r.day && +c.dataset.s >= r.start && +c.dataset.s < r.end));
  grid.addEventListener("pointerdown", (e) => {
    const c = cellAt(e, grid); if (!c || isPastSlot(c.d, c.s)) return;
    closePopover();
    anchor = c; moved = false; grid.setPointerCapture(e.pointerId); show(range(c.s)); e.preventDefault();
  });
  grid.addEventListener("pointermove", (e) => {
    if (!anchor) return; const c = cellAt(e, grid); if (!c) return;
    if (c.s !== anchor.s) moved = true;
    show(range(c.s));
  });
  grid.addEventListener("pointerup", (e) => {
    if (!anchor) return;
    const c = cellAt(e, grid);
    let r = range(c ? c.s : anchor.s);
    // A single click highlights one hour.
    if (!moved) r = { day: anchor.d, start: anchor.s, end: Math.min(GRID_SLOTS, anchor.s + 2) };
    anchor = null;
    plan.sel = r.end > r.start ? r : null; save(); render();
  });
  grid.addEventListener("pointercancel", () => { anchor = null; render(); });
}
function onFilterClick(e) {
  const b = e.target.closest("[data-fopt]");
  if (!b || !root.contains(b)) return;
  const [kind, v] = b.dataset.fopt.split("|");
  toggleFilter(kind, v);
}

function cellAt(e, grid) {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".wk-c");
  if (!el || !grid.contains(el)) return null;
  return { d: el.dataset.d, s: +el.dataset.s, el };
}

// ---------------------------------------------------------------- available rooms pop-up
function freeFor(sel) {
  if (!sel) return [];
  if (solo()) return [[plan.members[0], 0]];
  return plan.members.map((m, i) => [m, i]).filter(([m]) => {
    for (let s = sel.start; s < sel.end; s++) if (!m.avail.includes(cellKey(sel.day, s))) return false;
    return true;
  });
}
function showRoomsPopover() {
  const sel = plan.sel;
  const anchorCell = sel && $(`#g-group .wk-c[data-d="${sel.day}"][data-s="${sel.end - 1}"]`, root);
  if (!anchorCell) return;
  const free = freeFor(sel);
  const rooms = ROOMS.map((r) => ({ r, ...roomStatus(r, sel.day, sel.start, sel.end) })).filter((x) => x.free);
  const good = rooms.filter((x) => !x.reasons.length).sort((a, b) => a.r.cap - b.r.cap);
  const other = rooms.filter((x) => x.reasons.length).sort((a, b) => a.reasons.length - b.reasons.length || a.r.cap - b.r.cap);
  const card = (x, dim) => `<button class="pop-room ${dim ? "dim" : ""}" data-room="${x.r.id}">
    <b>${esc(x.r.name)}</b><span class="small muted">${esc(buildingName(x.r.b))}</span>
    <span class="chips">${roomTags(x.r)}${dim ? x.reasons.map((t) => `<span class="tag red">${esc(t)}</span>`).join("") : ""}</span>
  </button>`;
  pop.el.innerHTML = `
    <div class="row" style="gap:6px;align-items:flex-start"><div style="flex:1"><div class="small muted">${esc(dayLabel(sel.day, { full: true }))}</div>
      <h3>${rangeLabel(sel.start, sel.end)}</h3><div class="small muted">${durationLabel(sel.end - sel.start)}</div></div>
      <button class="btn sm ghost" data-pop-x aria-label="Clear selection">✕</button></div>
    <div class="small muted" style="margin-top:8px">Available (${free.length}/${plan.members.length})</div>
    <div class="avatars sm">${free.length ? avatarRow(free) : `<span class="small muted">Nobody has marked this whole time</span>`}</div>
    ${isBooker() ? "" : `<p class="small muted" style="margin-top:8px">Only ${esc(bookerName())} can book for this group. You can still look at rooms.</p>`}
    <div class="pop-list">
      <div class="pop-sub">Available rooms (${good.length})</div>
      ${good.map((x) => card(x, false)).join("") || `<p class="small muted">No open rooms match your filters for this whole time.</p>`}
      ${other.length ? `<div class="pop-sub">Other available rooms</div>${other.slice(0, 4).map((x) => card(x, true)).join("")}` : ""}
    </div>`;
  $$("[data-room]", pop.el).forEach((b) => b.addEventListener("click", () => openConfirm(b.dataset.room)));
  $("[data-pop-x]", pop.el).addEventListener("click", clearSel);
  pop.el.hidden = false;
  pop.cell = anchorCell;
  placePopover(anchorCell);
}
function placePopover(cell) {
  const r = cell.getBoundingClientRect();
  const w = pop.el.offsetWidth, h = pop.el.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  let left = r.right + 8;
  if (left + w > vw - 8) left = r.left - w - 8;
  if (left < 8) left = Math.max(8, (vw - w) / 2);
  const top = Math.min(Math.max(8, r.bottom - h / 2), vh - h - 8);
  pop.el.style.left = `${left}px`;
  pop.el.style.top = `${Math.max(8, top)}px`;
}
function closePopover() {
  pop.cell = null;
  if (pop.el) pop.el.hidden = true;
}
function clearSel() { plan.sel = null; save(); render(); }
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && pop.el && !pop.el.hidden && !document.querySelector("#modal-root .backdrop")) clearSel();
});
// Clicking off the pop-up closes it and clears the highlight. Clicks on the grid start a new
// highlight instead, and the filter chips stay usable so the room list updates live.
document.addEventListener("pointerdown", (e) => {
  if (!pop.el || pop.el.hidden || document.querySelector("#modal-root .backdrop")) return;
  const t = e.target;
  if (pop.el.contains(t) || t.closest?.("#g-group, .filter-row, #filter-panel")) return;
  clearSel();
});
// Clicking off the add-filter panel closes it. It's removed in place (no re-render) so a click
// on the grid can still start a highlight in the same motion.
document.addEventListener("pointerdown", (e) => {
  if (!filterOpen || !root) return;
  if (e.target.closest?.(".filter-row, #filter-panel")) return;
  filterOpen = false;
  $("#filter-panel", root)?.remove();
  $("#g-filter", root)?.setAttribute("aria-expanded", "false");
});
const reposition = () => { if (pop.el && !pop.el.hidden && pop.cell) placePopover(pop.cell); };
window.addEventListener("scroll", reposition, { passive: true });
window.addEventListener("resize", reposition);

// ---------------------------------------------------------------- your availability
function wireMine() {
  $$("[data-iam]", root).forEach((b) => b.addEventListener("click", () => {
    plan.active = plan.members.findIndex((m) => m.name === b.dataset.iam); save(); render();
  }));
  const addMe = () => {
    const n = $("#iam-new", root).value.trim(); if (!n) return;
    plan.members.push({ name: n, avail: [] }); plan.active = plan.members.length - 1; save(); render();
  };
  $("#iam-add", root)?.addEventListener("click", addMe);
  $("#iam-new", root)?.addEventListener("keydown", (e) => { if (e.key === "Enter") addMe(); });
  $("#g-share-back", root).addEventListener("click", () => {
    if (!me()?.avail.length) { toast("Mark some times first"); return; }
    copyText(groupLink());
  });

  const grid = $("#g-mine", root);
  let anchor = null, value = true, base = null;
  const days = weekDays();
  const apply = (cur) => {
    const set = new Set(base);
    const d0 = Math.min(days.indexOf(anchor.d), days.indexOf(cur.d)), d1 = Math.max(days.indexOf(anchor.d), days.indexOf(cur.d));
    const s0 = Math.min(anchor.s, cur.s), s1 = Math.max(anchor.s, cur.s);
    for (let di = d0; di <= d1; di++) for (let s = s0; s <= s1; s++) {
      if (isPastSlot(days[di], s)) continue;
      const k = cellKey(days[di], s); value ? set.add(k) : set.delete(k);
    }
    return set;
  };
  const show = (set) => $$(".wk-c", grid).forEach((c) => c.classList.toggle("on", set.has(cellKey(c.dataset.d, +c.dataset.s))));
  grid.addEventListener("pointerdown", (e) => {
    if (plan.active < 0) { toast("Tell us who you are first"); $("#iam-new", root)?.focus(); return; }
    const c = cellAt(e, grid); if (!c || isPastSlot(c.d, c.s)) return;
    base = new Set(me().avail); anchor = c; value = !base.has(cellKey(c.d, c.s));
    grid.setPointerCapture(e.pointerId); show(apply(c)); e.preventDefault();
  });
  grid.addEventListener("pointermove", (e) => { if (!anchor) return; const c = cellAt(e, grid); if (c) show(apply(c)); });
  const finish = (e) => {
    if (!anchor) return;
    const c = cellAt(e, grid) || anchor;
    me().avail = [...apply(c)]; anchor = null; save(); render();
  };
  grid.addEventListener("pointerup", finish);
  grid.addEventListener("pointercancel", () => { anchor = null; render(); });
}

// ---------------------------------------------------------------- invite pop-up
function openInvite() {
  closePopover();
  const needName = !myName();
  openModal(`
    <div class="modal-head"><h2 style="flex:1">Invite a Group Member</h2><button class="btn sm" data-x aria-label="Close">✕</button></div>
    <div class="modal-body">
      ${needName ? `<label class="field">Your name (so they know who invited them)<input type="text" id="inv-from" placeholder="e.g. Kaylyn" maxlength="40"></label>` : ""}
      <label class="field">Email<input type="email" id="inv-email" placeholder="name@u.northwestern.edu" autocomplete="off"></label>
      <label class="field">Message<textarea id="inv-msg" rows="5">${esc(DEFAULT_MSG)}</textarea></label>
      <p class="small muted" id="inv-err" role="alert"></p>
      <div class="row"><button class="link small" id="inv-sample">Add sample groupmates (for testing)</button>
        <span class="spacer"></span>
        <button class="btn" id="inv-copy">Copy invite link</button>
        <button class="btn primary" id="inv-send">Send</button></div>
      ${plan.members.length > 1 ? `<div><div style="font-weight:700;font-size:.9rem">In this group</div>
        <p class="small muted" style="margin:2px 0 8px">Choose who books the room. Only the booker can confirm a booking, and anyone in the group can change who it is.</p>
        <div class="stack" style="gap:4px" role="radiogroup" aria-label="Who books the room">${plan.members.map((m, i) => `<div class="row" style="gap:8px">${avatar(m, i)}<span style="flex:1">${esc(m.name)}${i === plan.active ? ' <span class="tag">you</span>' : ""}<br><span class="small muted">${m.email ? esc(m.email) + " · " : ""}${m.avail.length ? durationLabel(m.avail.length) + " marked" : "no times yet"}</span></span>
          <label class="booker-pick ${i === bookerIdx() ? "on" : ""}"><input type="radio" name="booker" value="${i}" ${i === bookerIdx() ? "checked" : ""}>Booker</label>
          ${i !== plan.active ? `<button class="btn sm ghost danger" data-rm="${i}" aria-label="Remove ${esc(m.name)}">Remove</button>` : ""}</div>`).join("")}</div></div>` : ""}
    </div>`, { label: "Invite a group member", onMount: (m) => {
    const read = () => {
      const from = $("#inv-from", m)?.value.trim();
      if (from && me()) { const was = bookerIdx() === plan.active; me().name = from; if (was) plan.booker = from; }
      const email = $("#inv-email", m).value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $("#inv-err", m).textContent = "Enter a valid email address."; $("#inv-email", m).focus(); return null; }
      let idx = plan.members.findIndex((x) => x.email === email);
      if (idx < 0) {
        const base = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
        plan.members.push({ name: base, email, avail: [] }); idx = plan.members.length - 1;
      }
      save();
      const link = groupLink({ i: myName() || "A groupmate", to: plan.members[idx].name });
      return { email, link, msg: $("#inv-msg", m).value.trim() || DEFAULT_MSG };
    };
    $("#inv-send", m).addEventListener("click", () => {
      const r = read(); if (!r) return;
      const subject = `${myName() || "A groupmate"} invited you to a group booking`;
      location.href = `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${r.msg}\n\n${r.link}`)}`;
      closeModal(); render(); toast("Invite opened in your email app");
    });
    $("#inv-copy", m).addEventListener("click", () => { const r = read(); if (!r) return; closeModal(); render(); copyText(r.link); });
    $("#inv-sample", m).addEventListener("click", () => { closeModal(); addSamples(); });
    $$('input[name="booker"]', m).forEach((r) => r.addEventListener("change", () => {
      plan.booker = plan.members[+r.value].name;
      save(); render(); closeModal(); openInvite();
      toast(`${plan.booker} will book the room`);
    }));
    $$("[data-rm]", m).forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.rm;
      const wasBooker = i === bookerIdx();
      plan.members.splice(i, 1);
      if (plan.active > i) plan.active--;
      if (wasBooker) plan.booker = me()?.name || null;
      save(); closeModal(); render(); openInvite();
    }));
  } });
}

function addSamples() {
  const names = ["Willie", "Pear", "Fiona"].filter((n) => !plan.members.some((m) => m.name === n));
  if (!names.length) { toast("Sample groupmates already added"); return; }
  const days = weekDays();
  names.forEach((n, j) => {
    const avail = [];
    days.forEach((day, di) => {
      const seed = (di * 7 + j * 13 + n.length) % 11;
      const blocks = [[2 + (seed % 4), 3 + (seed % 2)], [10 + ((seed + j) % 6), 4], [18 + (seed % 3), 3 - (j % 2)]];
      blocks.forEach(([s, len], bi) => {
        if ((di + j + bi) % 4 === 3) return;
        for (let k = s; k < Math.min(GRID_SLOTS, s + len); k++) avail.push(cellKey(day, k));
      });
    });
    plan.members.push({ name: n, avail });
  });
  save(); render(); toast("Added sample groupmates");
}

// ---------------------------------------------------------------- booking confirmation page
function openConfirm(roomId) {
  plan.view = "confirm"; plan.roomId = roomId;
  save(); render(); window.scrollTo({ top: 0 });
}

function renderConfirm() {
  const room = roomById(plan.roomId);
  const sel = plan.sel;
  if (!room || !sel) { plan.view = "group"; save(); return render(); }
  const len = sel.end - sel.start;
  const st = roomStatus(room, sel.day, sel.start, sel.end);
  const free = freeFor(sel);
  const missing = plan.members.filter((m) => !free.some(([x]) => x === m));
  const need = plan.filters.seats || plan.members.length;
  const issues = [];
  if (!st.free) issues.push(["bad", "Part of this time is no longer open in this room. Go back and pick another time or room."]);
  if (len / 2 > room.maxH) issues.push(["bad", `This room can be booked for up to ${room.maxH} hours at a time. Go back and highlight a shorter time.`]);
  if (room.cap < need) issues.push(["warn", `This room seats ${room.cap}; your group has ${need}.`]);
  if (room.access !== "All students") issues.push(["warn", `Booking limited to: ${room.access}.`]);
  if (!isBooker()) issues.push(["bad", `Only ${bookerName()} can book for this group. Ask them to book it, or change the booker.`]);
  const blocking = issues.some(([k]) => k === "bad");
  root.innerHTML = `
    <div class="gb card confirm">
      <button class="btn sm ghost back" id="c-back">‹ Back to group availability</button>
      <h1>Confirm your booking</h1>
      <div class="confirm-grid">
        <div class="confirm-what">
          <div class="photo" role="img" aria-label="Illustration of ${esc(room.name)}">${roomPhoto(room)}</div>
          <h2 style="margin-top:14px">${esc(room.name)}</h2>
          <p class="muted">${esc(buildingName(room.b))} · ${esc(room.floor)} · ${esc(typeName(room.type))}</p>
          <div class="chips" style="margin-top:8px">${roomTags(room)}${room.amen.filter((a) => a !== "screen").map((a) => `<span class="tag">${esc(SHORT_AMEN[a])}</span>`).join("")}</div>
          <div class="facts" style="margin-top:14px">
            <div class="fact"><b>Max booking</b>${room.maxH} hours</div>
            <div class="fact"><b>Who can book</b>${esc(room.access)}</div>
            <div class="fact" style="grid-column:1/-1"><b>Technology</b>${esc(room.tech)}</div>
            <div class="fact" style="grid-column:1/-1"><b>How to get there</b>${esc(room.dir)}</div>
          </div>
        </div>
        <div class="confirm-when">
          <div class="small muted">When</div>
          <div class="confirm-time">${esc(dayLabel(sel.day, { full: true }))}</div>
          <div class="confirm-time">${rangeLabel(sel.start, sel.end)} <span class="muted small">(${durationLabel(len)})</span></div>
          <div class="small muted" style="margin-top:14px">Available (${free.length}/${plan.members.length})</div>
          <div class="avatars sm" style="margin-top:4px">${free.length ? avatarRow(free) : `<span class="small muted">Nobody has marked this whole time</span>`}</div>
          ${free.length && missing.length ? `<div class="small muted" style="margin-top:4px">Missing ${esc(missing.map((m) => m.name).join(", "))}</div>` : ""}
          <label class="field" style="margin-top:16px">Event name (shown to your group)
            <input type="text" id="c-title" value="${esc(plan.title)}" placeholder="e.g. HCI project meeting" maxlength="60"></label>
          ${issues.map(([k, t]) => `<div class="${k}" style="margin-top:10px">${esc(t)}</div>`).join("")}
          ${solo() ? "" : `<div class="small" style="margin-top:10px">Booker: <b>${esc(bookerName())}</b>${isBooker() && bookerName() !== "You" ? " (you)" : ""} · <button class="link" id="c-booker">Change booker</button></div>`}
          <div class="row" style="margin-top:16px">
            <button class="btn" id="c-cancel">Back</button>
            <span class="spacer"></span>
            <button class="btn primary" id="c-book" ${blocking ? "disabled" : ""}>Confirm booking</button>
          </div>
        </div>
      </div>
    </div>`;
  const back = () => { plan.title = $("#c-title", root).value; plan.view = "group"; save(); render(); };
  $("#c-back", root).addEventListener("click", back);
  $("#c-cancel", root).addEventListener("click", back);
  $("#c-title", root).addEventListener("change", (e) => { plan.title = e.target.value; save(); });
  $("#c-book", root).addEventListener("click", () => book(room));
  $("#c-booker", root)?.addEventListener("click", openInvite);
}


function book(room) {
  const sel = plan.sel; if (!sel) return;
  if (!isBooker()) { toast(`Only ${bookerName()} can book for this group`); return; }
  if (!roomStatus(room, sel.day, sel.start, sel.end).free) { toast("Part of that time is no longer open"); render(); return; }
  plan.title = $("#c-title", root).value.trim();
  const b = store.addBooking({
    roomId: room.id, date: sel.day, start: sel.start, end: sel.end,
    title: plan.title || "Group meeting", people: plan.members.length,
    members: plan.members.length > 1 ? plan.members.map((m) => m.name) : null, source: "group",
  });
  resetPlan();
  thankYou(b, room);
}

// Start fresh: clear the group, everyone's availability, the booker, filters and the highlight.
// Keeps only your name so you don't have to type it again. Bookings are not touched.
function resetPlan() {
  const keepName = myName();
  plan = newPlan();
  if (keepName) plan.members[0].name = keepName;
  filterOpen = false; filterQuery = "";
  save(); render();
}
function confirmReset() {
  closePopover();
  openModal(`
    <div class="modal-head"><h2 style="flex:1">Reset group booking?</h2><button class="btn sm" data-x aria-label="Close">✕</button></div>
    <div class="modal-body">
      <p>This clears the group, everyone's availability and your filters. Your bookings stay in My bookings.</p>
      <div class="row"><span class="spacer"></span><button class="btn" data-x>Cancel</button><button class="btn primary" id="reset-yes">Reset</button></div>
    </div>`, { label: "Reset group booking", onMount: (m) => {
    m.classList.add("small-modal");
    $("#reset-yes", m).addEventListener("click", () => { closeModal(); resetPlan(); toast("Group booking reset"); });
  } });
}

function thankYou(b, room) {
  const link = `${baseUrl()}#invite/${encode({ t: b.title, r: b.roomId, d: b.date, s: b.start, e: b.end, m: b.members || [] })}`;
  const colors = ["#4E2A84", "#E39B2D", "#2E8B57", "#B8433A", "#4D6FA8", "#8E5BA8"];
  const confetti = Array.from({ length: 28 }, (_, i) =>
    `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${(i % 7) * 0.08}s;--r:${(i * 53) % 360}deg"></i>`).join("");
  openModal(`
    <div class="thanks">
      <div class="confetti" aria-hidden="true">${confetti}</div>
      <button class="btn sm thanks-x" data-x aria-label="Close">✕</button>
      <div class="muted">${esc(dayLabel(b.date, { full: true }))}</div>
      <h2>Thank you for booking</h2>
      <div class="thanks-room">${esc(room.name)}</div>
      <div class="thanks-time">${rangeLabel(b.start, b.end)}</div>
      <p class="small muted">${esc(b.title)} · check in when you arrive (in My bookings).</p>
      <div class="row" style="justify-content:center;margin-top:14px">
        <button class="btn primary sm" id="t-copy">Copy link for your group</button>
        <button class="btn sm" id="t-ics">Add to calendar</button>
        <a class="btn sm" href="#mine" data-x>My bookings</a>
      </div>
    </div>`, { label: "Booking confirmed", onMount: (m) => {
    m.classList.add("thanks-modal");
    $("#t-copy", m).addEventListener("click", () => copyText(link));
    $("#t-ics", m).addEventListener("click", () => downloadIcs(b, room));
  } });
}
