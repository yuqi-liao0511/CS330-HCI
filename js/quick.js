// Prototype 2: quick find. Closest open rooms right now → room schedule → book → check in (My bookings).
import { SLOTS, ROOMS, BUILDINGS, AMENITIES, walkMinutes, roomById } from "./data.js";
import { store } from "./store.js";
import {
  $, $$, esc, todayKey, addDays, currentSlot, slotTime, busySlots, freeUntil, buildingName, typeName,
  openModal, closeModal, toast,
} from "./util.js";
import { openRoom } from "./roomview.js";

const SIZES = [["any", "Any size"], ["2", "2+"], ["4", "4+"], ["8", "8+"], ["15", "15+"]];
const FEATURES = ["screen", "whiteboard", "soundproof", "outlets"];
const st = { size: "any", feats: [], building: null };
let root;

export function mountQuick(el) { root = el; render(); }
export function refreshQuick() { if (root && !root.hidden) render(); }

function when() {
  let key = todayKey(), slot = currentSlot(key), label = "right now";
  if (slot < 0) { slot = 0; label = `when buildings open at ${slotTime(0)}`; }
  if (slot >= SLOTS) { key = addDays(key, 1); slot = 0; label = `tomorrow at ${slotTime(0)}`; }
  return { key, slot, label };
}

function render() {
  const from = store.get().prefs.from;
  const w = when();
  const rows = ROOMS.map((room) => {
    const busy = busySlots(room.id, w.key);
    const open = !busy.has(w.slot);
    let nextFree = w.slot; while (nextFree < SLOTS && busy.has(nextFree)) nextFree++;
    return { room, walk: walkMinutes(from, room.b), open, until: open ? freeUntil(room.id, w.key, w.slot) : 0, nextFree };
  }).filter(({ room }) =>
    (st.size === "any" || room.cap >= +st.size) &&
    st.feats.every((f) => room.amen.includes(f)) &&
    (!st.building || room.b === st.building),
  ).sort((a, b) => a.walk - b.walk || b.until - a.until);
  const open = rows.filter((r) => r.open), busy = rows.filter((r) => !r.open);

  root.innerHTML = `
    <div class="quick-head">
      <div>
        <h1>Quick find</h1>
        <p class="lede">Open rooms closest to you, ${esc(w.label)}.</p>
      </div>
      <div class="row">
        <label class="small muted" style="display:flex;gap:6px;align-items:center">I'm at
          <select id="q-from">${Object.entries(BUILDINGS).map(([id, b]) => `<option value="${id}" ${id === from ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
        <button class="btn" id="q-map">Show map</button>
      </div>
    </div>
    <div class="row" style="margin:16px 0 18px;gap:16px">
      <div class="chips" role="group" aria-label="Group size">${SIZES.map(([v, l]) => `<button class="chip" data-size="${v}" aria-pressed="${st.size === v}">${l}</button>`).join("")}</div>
      <div class="chips" role="group" aria-label="Features">${FEATURES.map((f) => `<button class="chip" data-feat="${f}" aria-pressed="${st.feats.includes(f)}">${esc(AMENITIES[f])}</button>`).join("")}</div>
      ${st.building ? `<button class="chip" id="q-bld" aria-pressed="true">${esc(buildingName(st.building))} ✕</button>` : ""}
    </div>
    <h2 style="margin-bottom:10px">${open.length} open room${open.length === 1 ? "" : "s"}</h2>
    <div class="stack" style="gap:10px">${open.map((r, i) => row(r, i + 1)).join("") || `<div class="card empty">No open rooms match. Try removing a filter.</div>`}</div>
    ${busy.length ? `<details class="others" style="margin-top:16px"><summary>Booked right now (${busy.length})</summary>
      <div class="stack" style="gap:10px;margin-top:8px">${busy.map((r) => row(r)).join("")}</div></details>` : ""}`;

  $("#q-from", root).addEventListener("change", (e) => { store.update((s) => { s.prefs.from = e.target.value; }); render(); });
  $("#q-map", root).addEventListener("click", () => showMap(open, from));
  $$("[data-size]", root).forEach((b) => b.addEventListener("click", () => { st.size = b.dataset.size; render(); }));
  $$("[data-feat]", root).forEach((b) => b.addEventListener("click", () => {
    const f = b.dataset.feat; st.feats = st.feats.includes(f) ? st.feats.filter((x) => x !== f) : [...st.feats, f]; render();
  }));
  $("#q-bld", root)?.addEventListener("click", () => { st.building = null; render(); });
  $$("[data-room]", root).forEach((b) => b.addEventListener("click", () => {
    const room = roomById(b.dataset.room);
    const busy = busySlots(room.id, w.key);
    let start = w.slot; while (start < SLOTS && busy.has(start)) start++;
    const end = start < SLOTS ? Math.min(freeUntil(room.id, w.key, start), start + 2, start + room.maxH * 2) : null;
    openRoom(room, {
      date: w.key, sel: start < SLOTS && end > start ? { start, end } : null, dayNav: true, source: "quick",
      onBooked: (bk) => { toast(`Booked ${room.name}`); location.hash = "#mine"; },
    });
  }));
}

function row({ room, walk, open, until, nextFree }, n) {
  return `<button class="room-card ${open ? "" : "dim"}" data-room="${room.id}">
    <span class="thumb" style="background:${BUILDINGS[room.b].color}">${n ? n : esc(room.b.slice(0, 4).toUpperCase())}</span>
    <span>
      <span class="room-name">${esc(room.name)}</span>
      <span class="room-meta">· ${esc(buildingName(room.b))} · ${esc(room.floor)} · seats ${room.cap}</span>
      <span class="chips" style="margin-top:6px">
        ${open ? `<span class="tag green">Free until ${slotTime(until)}</span>` : nextFree < SLOTS ? `<span class="tag amber">Free at ${slotTime(nextFree)}</span>` : `<span class="tag red">Booked for the day</span>`}
        <span class="tag gray">Max ${room.maxH} h</span>
        ${room.amen.slice(0, 3).map((a) => `<span class="tag">${esc(AMENITIES[a])}</span>`).join("")}
      </span>
    </span>
    <span class="walk"><b>${walk} min</b>walk</span>
  </button>`;
}

function showMap(open, from) {
  const X = (x) => (x + 620) * 0.72, Y = (y) => (1180 - y) * 0.4;
  const perB = {};
  open.forEach((r) => { perB[r.room.b] = (perB[r.room.b] || 0) + 1; });
  const blds = Object.entries(BUILDINGS).map(([id, b]) => {
    const n = perB[id] || 0, cx = X(b.x), cy = Y(b.y), here = id === from;
    return `<g class="mb" data-b="${id}" style="cursor:pointer" tabindex="0" role="button" aria-label="${esc(b.name)}: ${n} open rooms">
      <rect x="${cx - 52}" y="${cy - 16}" width="104" height="32" rx="6" fill="${here ? "#4E2A84" : "#fff"}" stroke="${n ? "#2E8B57" : "#C9C4D6"}" stroke-width="${n ? 2.5 : 1.5}"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${here ? "#fff" : "#1F1A2E"}">${esc(b.name.replace(" University Center", "").replace("Technological Institute", "Tech").replace(" Library", " Lib."))}</text>
      ${n ? `<circle cx="${cx + 50}" cy="${cy - 15}" r="11" fill="#2E8B57"/><text x="${cx + 50}" y="${cy - 11}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">${n}</text>` : ""}
    </g>`;
  }).join("");
  openModal(`
    <div class="modal-head"><div style="flex:1"><h2>Open rooms on the map</h2><div class="muted small">Green number = open rooms in that building. Purple = where you are. Select a building to see its rooms.</div></div>
      <button class="btn sm" data-x aria-label="Close">✕</button></div>
    <div class="modal-body map">
      <svg viewBox="0 0 760 780" role="group" aria-label="Campus map (not to scale)">
        <rect x="0" y="0" width="760" height="780" fill="#F4F7F2"/>
        <path d="M690 0 C 720 200, 670 500, 720 780 L 760 780 L 760 0 Z" fill="#CFE3F2"/>
        <text x="728" y="390" font-size="14" fill="#4D6FA8" transform="rotate(90 728 390)" text-anchor="middle">Lake Michigan</text>
        <path d="M120 0 L 130 780" stroke="#E2E0E8" stroke-width="14"/>
        <path d="M0 420 L 690 380" stroke="#E2E0E8" stroke-width="10"/>
        ${blds}
        <text x="14" y="768" font-size="12" fill="#6B6680">Schematic, not to scale. North is up.</text>
      </svg>
    </div>`, {
    label: "Campus map",
    onMount: (m) => $$(".mb", m).forEach((g) => {
      const pick = () => { st.building = g.dataset.b; closeModal(); render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    }),
  });
}
