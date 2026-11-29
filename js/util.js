import { DAY_START, SLOT_MIN, SLOTS, BUILDINGS, ROOM_TYPES } from "./data.js";
import { store } from "./store.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- time ----------
export function now() { return new Date(Date.now() + (store.get().prefs.timeOffset || 0)); }
export function dateKey(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function parseKey(key) { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); }
export function addDays(key, n) { const d = parseKey(key); d.setDate(d.getDate() + n); return dateKey(d); }
export function todayKey() { return dateKey(now()); }
export function nextDays(n) { const out = []; for (let i = 0; i < n; i++) out.push(addDays(todayKey(), i)); return out; }
export function dayLabel(key, opts = {}) {
  const d = parseKey(key);
  const t = todayKey();
  if (!opts.full) {
    if (key === t) return "Today";
    if (key === addDays(t, 1)) return "Tomorrow";
  }
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
export function shortDay(key) {
  const d = parseKey(key);
  return { wd: d.toLocaleDateString(undefined, { weekday: "short" }), md: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) };
}
export function slotMinutes(slot) { return DAY_START * 60 + slot * SLOT_MIN; }
export function slotTime(slot, compact = false) {
  const m = slotMinutes(slot);
  if (m >= 24 * 60) return "midnight";
  let h = Math.floor(m / 60) % 24; const mm = m % 60;
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (compact) return mm ? `${h12}:${String(mm).padStart(2, "0")}` : `${h12}${ap === "PM" ? "p" : "a"}`;
  return `${h12}:${String(mm).padStart(2, "0")} ${ap}`;
}
export function rangeLabel(start, end) { return `${slotTime(start)} – ${slotTime(end)}`; }
export function slotDate(key, slot) { const d = parseKey(key); d.setMinutes(slotMinutes(slot)); return d; }
export function durationLabel(slots) {
  const m = slots * SLOT_MIN, h = Math.floor(m / 60), r = m % 60;
  return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`;
}
// Index of the slot containing "now" for a given day; -1 if the day is in the future; SLOTS if past.
export function currentSlot(key) {
  const t = todayKey();
  if (key > t) return -1;
  if (key < t) return SLOTS;
  const n = now(); const mins = n.getHours() * 60 + n.getMinutes() - DAY_START * 60;
  if (mins < 0) return -1;
  return Math.min(SLOTS, Math.floor(mins / SLOT_MIN));
}
export function isPastSlot(key, slot) {
  const c = currentSlot(key);
  return c === SLOTS || (c >= 0 && slot < c);
}

// ---------- rooms ----------
export function buildingName(id) { return BUILDINGS[id]?.name ?? id; }
export function typeName(t) { return ROOM_TYPES[t] ?? t; }
export function busySlots(roomId, key, ignoreBookingId) {
  return store.busyFor(roomId, key, ignoreBookingId);
}
export function isFree(roomId, key, start, end, ignoreBookingId) {
  const busy = busySlots(roomId, key, ignoreBookingId);
  for (let s = start; s < end; s++) if (busy.has(s)) return false;
  return true;
}
export function freeUntil(roomId, key, from) {
  const busy = busySlots(roomId, key);
  let s = from;
  while (s < SLOTS && !busy.has(s)) s++;
  return s;
}
export function roomPhoto(room) {
  const c = BUILDINGS[room.b].color;
  const table = room.cap > 12
    ? `<rect x="60" y="85" width="280" height="22" rx="4" fill="#fff" opacity=".85"/>` + [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${80 + i * 48}" cy="${120}" r="9" fill="#fff" opacity=".7"/>`).join("")
    : `<rect x="130" y="80" width="140" height="40" rx="6" fill="#fff" opacity=".85"/>` + [0, 1, 2].map((i) => `<circle cx="${150 + i * 50}" cy="72" r="9" fill="#fff" opacity=".7"/><circle cx="${150 + i * 50}" cy="130" r="9" fill="#fff" opacity=".7"/>`).join("");
  const screen = room.amen.includes("screen") ? `<rect x="160" y="18" width="80" height="40" rx="3" fill="#1F1A2E" opacity=".75"/>` : "";
  const board = room.amen.includes("whiteboard") ? `<rect x="20" y="20" width="80" height="44" rx="2" fill="#fff" opacity=".9"/>` : "";
  const win = room.amen.includes("light") ? `<rect x="300" y="15" width="80" height="55" rx="2" fill="#CFE8F7" opacity=".9"/>` : "";
  return `<svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="150" fill="${c}"/><rect y="110" width="400" height="40" fill="#000" opacity=".12"/>${win}${board}${screen}${table}</svg>`;
}

// ---------- ui ----------
let toastTimer;
export function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
let lastFocus = null;
export function openModal(html, { onMount, label = "Dialog" } = {}) {
  closeModal();
  lastFocus = document.activeElement;
  const root = $("#modal-root");
  root.innerHTML = `<div class="backdrop" data-close><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div></div>`;
  const bd = root.firstElementChild;
  bd.addEventListener("mousedown", (e) => { if (e.target === bd) closeModal(); });
  bd.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) closeModal(); });
  document.addEventListener("keydown", escClose);
  onMount?.(bd.querySelector(".modal"));
  bd.querySelector("button, input, select")?.focus();
}
function escClose(e) { if (e.key === "Escape") closeModal(); }
export function closeModal() {
  const root = $("#modal-root");
  if (!root.firstElementChild) return;
  root.innerHTML = "";
  document.removeEventListener("keydown", escClose);
  lastFocus?.focus?.();
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Link copied"); }
  catch {
    // Clipboard blocked (some embedded browsers): show the link so it can be copied by hand.
    openModal(`<div class="modal-head"><h2 style="flex:1">Copy this link</h2><button class="btn sm" data-x aria-label="Close">✕</button></div>
      <div class="modal-body"><input type="text" readonly value="${esc(text)}" aria-label="Link" style="width:100%"><p class="small muted">Select the link and copy it.</p></div>`,
      { label: "Copy link", onMount: (m) => setTimeout(() => m.querySelector("input").select(), 50) });
  }
}
const COLORS = ["#4E2A84", "#2E8B57", "#C47A1C", "#2E7D8C", "#B8433A", "#4D6FA8", "#8E5BA8", "#6B6680"];
export const colorFor = (i) => COLORS[i % COLORS.length];
export const initials = (name) => name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";

// ---------- sharing ----------
export function encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = ""; bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decode(str) {
  try {
    const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}
export function baseUrl() { return location.href.split("#")[0]; }

export function downloadIcs(b, room) {
  const fmt = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = slotDate(b.date, b.start), end = slotDate(b.date, b.end);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Room Finder prototype//EN", "BEGIN:VEVENT",
    `UID:${b.id}@roomfinder`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${(b.title || "Group meeting").replace(/[,;]/g, " ")}`,
    `LOCATION:${room.name}, ${buildingName(room.b)}`,
    `DESCRIPTION:${room.dir.replace(/[,;]/g, " ")}`,
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "room-booking.ics"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
