// My bookings: current, upcoming and past. Check in, extend, leave early, cancel.
import { SLOTS, roomById } from "./data.js";
import { store } from "./store.js";
import {
  $$, esc, now, dayLabel, slotDate, slotTime, rangeLabel, durationLabel, buildingName, currentSlot,
  isFree, toast, copyText, encode, baseUrl, downloadIcs,
} from "./util.js";

let root;
export function mountMine(el) { root = el; render(); }
export function refreshMine() { if (root && !root.hidden) render(); }

export function graceMinutes(b) {
  const mins = (b.end - b.start) * 30;
  return Math.max(10, Math.min(30, Math.round(mins / 8)));
}
export function statusOf(b) {
  const t = now().getTime();
  const start = slotDate(b.date, b.start).getTime();
  const end = slotDate(b.date, b.endedAtSlot ?? b.end).getTime();
  const grace = graceMinutes(b) * 60000;
  if (b.cancelled) return "cancelled";
  if (b.released) return "released";
  if (b.endedAtSlot != null) return "left";
  if (!b.checkedInAt && t > start + grace) return "missed";
  if (t >= end) return "done";
  if (b.checkedInAt) return "active";
  if (t >= start - 10 * 60000) return "checkin";
  return "upcoming";
}
export function activeCount() {
  return store.get().bookings.filter((b) => ["upcoming", "checkin", "active"].includes(statusOf(b))).length;
}

function render() {
  // release missed bookings so the room frees up
  store.get().bookings.forEach((b) => { if (statusOf(b) === "missed") store.patchBooking(b.id, { released: true }); });
  const all = [...store.get().bookings].sort((a, b) => slotDate(a.date, a.start) - slotDate(b.date, b.start));
  const groups = { now: [], upcoming: [], past: [] };
  all.forEach((b) => {
    const s = statusOf(b);
    if (s === "active" || s === "checkin") groups.now.push(b);
    else if (s === "upcoming") groups.upcoming.push(b);
    else groups.past.push(b);
  });
  groups.past.reverse();
  const offset = store.get().prefs.timeOffset;
  root.innerHTML = `
    <div class="section-head"><div><h1>My bookings</h1><p class="lede">Check in when you arrive, extend if you need more time, or release the room if you finish early.</p></div></div>
    ${offset ? `<div class="warn" style="margin-bottom:16px">Demo time is on: it's ${esc(now().toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }))} in this prototype. <button class="link" id="m-real">Back to real time</button></div>` : ""}
    ${section("Now", groups.now, "Nothing happening right now.")}
    ${section("Upcoming", groups.upcoming, "No upcoming bookings. Use Group booking or Quick find to book a room.")}
    ${section("Past", groups.past, "No past bookings yet.")}`;
  wire();
}

function section(title, list, empty) {
  return `<h2 style="margin:22px 0 10px">${title}</h2>
    <div class="stack">${list.map(item).join("") || `<div class="card empty">${empty}</div>`}</div>`;
}

function item(b) {
  const room = roomById(b.roomId), s = statusOf(b);
  const when = `${esc(dayLabel(b.date))}, ${rangeLabel(b.start, b.endedAtSlot ?? b.end)}`;
  const head = `<div><div class="small muted">${esc(b.title)}${b.members?.length ? ` · ${b.members.length} people` : ""}</div>
    <h3>${esc(room.name)} <span class="muted small" style="font-weight:500">· ${esc(buildingName(room.b))}, ${esc(room.floor)}</span></h3>
    <div>${when}</div></div>`;
  const shareBtns = `<button class="btn sm" data-share="${b.id}">Copy group link</button><button class="btn sm" data-ics="${b.id}">Add to calendar</button>`;
  if (s === "active") {
    const end = slotDate(b.date, b.end).getTime();
    const left = Math.max(0, Math.round((end - now().getTime()) / 60000));
    const nextFree = b.end < SLOTS && isFree(b.roomId, b.date, b.end, b.end + 1, b.id);
    const canExtend = nextFree && (b.end + 1 - b.start) / 2 <= room.maxH;
    return `<div class="card status-live">
      <div class="booking">${head}<div style="text-align:right"><div class="big">${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</div><div class="small">left · yours until ${slotTime(b.end)}</div></div></div>
      <div class="row" style="margin-top:12px">
        <span class="tag green">✓ Checked in</span>
        <span class="spacer"></span>
        <button class="btn sm primary" data-extend="${b.id}" ${canExtend ? "" : "disabled"} title="${canExtend ? "" : !nextFree ? "The room is booked right after you" : `Max ${room.maxH} h for this room`}">Extend 30 min</button>
        <button class="btn sm" data-leave="${b.id}">Leave early</button>
        ${shareBtns}
      </div>
      ${!canExtend ? `<p class="small muted" style="margin-top:8px">${!nextFree ? "Can't extend: the room is booked right after you." : `Can't extend: this room's limit is ${room.maxH} hours.`}</p>` : ""}
    </div>`;
  }
  if (s === "checkin") {
    const deadline = new Date(slotDate(b.date, b.start).getTime() + graceMinutes(b) * 60000);
    return `<div class="card" style="border:2px solid var(--purple)">
      <div class="booking">${head}<button class="btn primary" data-checkin="${b.id}" style="padding:12px 20px">I'm here · Check in</button></div>
      <div class="warn" style="margin-top:12px">Check in by <b>${esc(deadline.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</b> or the room is released. Longer bookings get a longer grace period (${graceMinutes(b)} min for ${durationLabel(b.end - b.start)}).</div>
      <p class="small" style="margin-top:10px">${esc(room.dir)}</p>
      <div class="row" style="margin-top:10px">${shareBtns}<span class="spacer"></span><button class="btn sm danger" data-cancel="${b.id}">Cancel booking</button></div>
    </div>`;
  }
  if (s === "upcoming") {
    const opens = new Date(slotDate(b.date, b.start).getTime() - 10 * 60000);
    return `<div class="card">
      <div class="booking">${head}<span class="tag">Check-in opens ${esc(opens.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</span></div>
      <p class="small" style="margin-top:10px">${esc(room.dir)}</p>
      <div class="row" style="margin-top:10px">${shareBtns}<span class="spacer"></span>
        <button class="link small" data-demo="${b.id}" title="For testing the prototype">Demo: skip to start time</button>
        <button class="btn sm danger" data-cancel="${b.id}">Cancel booking</button></div>
    </div>`;
  }
  const label = { cancelled: ["gray", "Cancelled"], released: ["red", "Released: no one checked in"], left: ["gray", "Left early, room released"], done: ["green", "Completed"], missed: ["red", "Released: no one checked in"] }[s];
  return `<div class="card" style="opacity:.85"><div class="booking">${head}<span class="tag ${label[0]}">${label[1]}</span></div></div>`;
}

function wire() {
  const find = (id) => store.get().bookings.find((b) => b.id === id);
  $$("[data-checkin]", root).forEach((el) => el.addEventListener("click", () => { store.patchBooking(el.dataset.checkin, { checkedInAt: now().getTime() }); toast("Checked in. The room is yours."); }));
  $$("[data-extend]", root).forEach((el) => el.addEventListener("click", () => { const b = find(el.dataset.extend); store.patchBooking(b.id, { end: b.end + 1 }); toast(`Extended until ${slotTime(b.end + 1)}`); }));
  $$("[data-leave]", root).forEach((el) => el.addEventListener("click", () => {
    const b = find(el.dataset.leave);
    const c = Math.max(b.start + 1, Math.min(b.end, currentSlot(b.date) + 1));
    store.patchBooking(b.id, { endedAtSlot: c }); toast("Room released. Thanks for freeing it up!");
  }));
  $$("[data-cancel]", root).forEach((el) => el.addEventListener("click", () => {
    if (confirmInline(el)) { store.patchBooking(el.dataset.cancel, { cancelled: true }); toast("Booking cancelled"); }
  }));
  $$("[data-share]", root).forEach((el) => el.addEventListener("click", () => {
    const b = find(el.dataset.share);
    copyText(`${baseUrl()}#invite/${encode({ t: b.title, r: b.roomId, d: b.date, s: b.start, e: b.end, m: b.members || [] })}`);
  }));
  $$("[data-ics]", root).forEach((el) => el.addEventListener("click", () => { const b = find(el.dataset.ics); downloadIcs(b, roomById(b.roomId)); }));
  $$("[data-demo]", root).forEach((el) => el.addEventListener("click", () => {
    const b = find(el.dataset.demo);
    const target = slotDate(b.date, b.start).getTime() + 60000;
    store.update((s) => { s.prefs.timeOffset = target - Date.now(); });
    toast("Demo time moved to the start of your booking");
  }));
  root.querySelector("#m-real")?.addEventListener("click", () => store.update((s) => { s.prefs.timeOffset = 0; }));
}

// Two-step confirm without a browser dialog: first click arms the button.
function confirmInline(el) {
  if (el.dataset.armed) return true;
  el.dataset.armed = "1"; el.textContent = "Tap again to cancel";
  setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = "Cancel booking"; } }, 3000);
  return false;
}
