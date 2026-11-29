import { sampleBusy } from "./data.js";

const KEY = "roomfinder-v1";
const fresh = () => ({ bookings: [], prefs: { from: "main", timeOffset: 0 }, draft: null });

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    return { ...fresh(), ...s, prefs: { ...fresh().prefs, ...(s.prefs || {}) } };
  } catch { return fresh(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable: keep in memory */ }
}

export const store = {
  get: () => state,
  update(fn) { fn(state); save(); listeners.forEach((l) => l(state)); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  addBooking(b) {
    const id = "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const booking = { id, createdAt: Date.now(), checkedInAt: null, cancelled: false, endedAtSlot: null, ...b };
    this.update((s) => s.bookings.push(booking));
    return booking;
  },
  patchBooking(id, patch) {
    this.update((s) => { const b = s.bookings.find((x) => x.id === id); if (b) Object.assign(b, patch); });
  },

  // Slots taken in a room on a date: sample bookings plus this user's active bookings.
  busyFor(roomId, key, ignoreId) {
    const busy = new Set(sampleBusy(roomId, key));
    for (const b of state.bookings) {
      if (b.roomId !== roomId || b.date !== key || b.id === ignoreId || b.cancelled || b.released) continue;
      const end = b.endedAtSlot ?? b.end;
      for (let s = b.start; s < end; s++) busy.add(s);
    }
    return busy;
  },
  mineFor(roomId, key) {
    const mine = new Set();
    for (const b of state.bookings) {
      if (b.roomId !== roomId || b.date !== key || b.cancelled || b.released) continue;
      const end = b.endedAtSlot ?? b.end;
      for (let s = b.start; s < end; s++) mine.add(s);
    }
    return mine;
  },
};
