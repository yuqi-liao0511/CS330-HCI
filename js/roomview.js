import { SLOTS, AMENITIES, BUILDINGS, walkMinutes } from "./data.js";
import { store } from "./store.js";
import {
  $, esc, openModal, closeModal, dayLabel, addDays, todayKey, slotTime, rangeLabel, durationLabel,
  isPastSlot, busySlots, buildingName, typeName, roomPhoto,
} from "./util.js";

// Renders a day schedule strip; supports drag-to-select a free range.

// Renders a day schedule strip; supports click and drag selection.
export function scheduleStrip(container, { roomId, date, sel, onChange, ignoreBookingId, readOnly = false, highlight = null }) {
  const busy = busySlots(roomId, date, ignoreBookingId);
  const mine = store.mineFor(roomId, date);

  const cls = (s) => {
    const c = ["slot"];
    if ((s + 1) % 2 === 0) c.push("hour");
    if (isPastSlot(date, s)) c.push("past");
    else if (mine.has(s) && busy.has(s)) c.push("mine");
    else if (busy.has(s)) c.push("busy");

    const r = sel || highlight;
    if (r && s >= r.start && s < r.end) c.push("sel");
    return c.join(" ");
  };

  const title = (s) =>
    `${slotTime(s)} · ${isPastSlot(date, s) ? "past" : mine.has(s) ? "your booking" : busy.has(s) ? "booked" : "free"}`;

  container.innerHTML = `
    <div class="sched" role="group" aria-label="Schedule for ${esc(dayLabel(date, { full: true }))}">
      ${Array.from({ length: SLOTS }, (_, s) =>
        `<div class="${cls(s)}" data-s="${s}" title="${title(s)}"></div>`
      ).join("")}
    </div>
    <div class="hours">
      ${Array.from({ length: SLOTS / 2 }, (_, h) =>
        `<span>${h % 2 === 0 ? slotTime(h * 2, true) : ""}</span>`
      ).join("")}
    </div>`;

  if (readOnly) return;

  const strip = container.querySelector(".sched");
  const ok = (s) => s >= 0 && s < SLOTS && !busy.has(s) && !isPastSlot(date, s);

  let anchor = null;
  let moved = false;

  const paint = (r) => {
    strip.querySelectorAll(".slot").forEach((el) => {
      const s = +el.dataset.s;
      el.classList.toggle("sel", s >= r.start && s < r.end);
    });
  };

  const slotAt = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".slot");
    return el && strip.contains(el) ? +el.dataset.s : null;
  };

  const rangeFrom = (a, b) => {
    const direction = b >= a ? 1 : -1;
    let start = a;
    let end = a + 1;

    for (let s = a + direction; direction > 0 ? s <= b : s >= b; s += direction) {
      if (!ok(s)) break;
      start = Math.min(start, s);
      end = Math.max(end, s + 1);
    }

    return { start, end };
  };

  const clickSlot = (s) => {
    if (!ok(s)) return;

    let next;

    if (!sel) {
      // First click: select exactly 30 minutes.
      next = { start: s, end: s + 1 };
    } else if (s >= sel.start && s < sel.end) {
      // Clicking a selected slot removes it.
      if (sel.start === sel.end - 1) {
        next = null;
      } else if (s === sel.start) {
        next = { start: sel.start + 1, end: sel.end };
      } else {
        // Keep the continuous portion before the clicked slot.
        next = { start: sel.start, end: s };
      }
    } else if (s === sel.end && ok(s)) {
      // Click the next adjacent slot to extend.
      next = { start: sel.start, end: sel.end + 1 };
    } else if (s === sel.start - 1 && ok(s)) {
      // Click the previous adjacent slot to extend.
      next = { start: s, end: sel.end };
    } else {
      // A non-adjacent click starts a new selection.
      next = { start: s, end: s + 1 };
    }

    onChange?.(next);
  };

  strip.addEventListener("pointerdown", (e) => {
    const s = slotAt(e);
    if (s == null || !ok(s)) return;

    anchor = s;
    moved = false;
    strip.setPointerCapture(e.pointerId);
    paint({ start: s, end: s + 1 });
    e.preventDefault();
  });

  strip.addEventListener("pointermove", (e) => {
    if (anchor == null) return;

    const s = slotAt(e);
    if (s == null) return;

    if (s !== anchor) moved = true;

    if (moved) {
      paint(rangeFrom(anchor, s));
    }
  });

  strip.addEventListener("pointerup", (e) => {
    if (anchor == null) return;

    const start = anchor;
    const end = slotAt(e) ?? anchor;
    const wasDragged = moved;

    anchor = null;
    moved = false;

    if (wasDragged) {
      onChange?.(rangeFrom(start, end));
    } else {
      clickSlot(start);
    }
  });

  strip.addEventListener("pointercancel", () => {
    anchor = null;
    moved = false;
    paint(sel || { start: -1, end: -1 });
  });
}

// Full room detail pop-up with booking.
export function openRoom(room, opts = {}) {
  const st = {
    date: opts.date || todayKey(),
    sel: opts.sel ? { ...opts.sel } : null,
    title: opts.title || "",
  };
  const from = store.get().prefs.from;
  const render = (modal) => {
    const walk = walkMinutes(from, room.b);
    const len = st.sel ? st.sel.end - st.sel.start : 0;
    const issues = [];
    if (st.sel && len / 2 > room.maxH) issues.push(["bad", `This room can be booked for up to ${room.maxH} hours at a time. Pick a shorter time.`]);
    if (st.sel) {
      const busy = busySlots(room.id, st.date);
      for (let s = st.sel.start; s < st.sel.end; s++) if (busy.has(s) || isPastSlot(st.date, s)) { issues.push(["bad", "Part of this time is already booked or has passed."]); break; }
    }
    if (opts.groupSize && opts.groupSize > room.cap) issues.push(["warn", `Your group has ${opts.groupSize} people; this room seats ${room.cap}.`]);
    if (room.access !== "All students") issues.push(["warn", `Booking limited to: ${room.access}.`]);
    const blocking = issues.some(([k]) => k === "bad");
    modal.innerHTML = `
      <div class="modal-head">
        <div style="flex:1">
          <h2>${esc(room.name)}</h2>
          <div class="muted small">${esc(buildingName(room.b))} · ${esc(room.floor)} · ${walk} min walk from ${esc(BUILDINGS[from].name)}</div>
        </div>
        <button class="btn sm" data-x aria-label="Close">✕</button>
      </div>
      <div class="modal-body">
        <div class="photo" role="img" aria-label="Illustration of ${esc(room.name)}">${roomPhoto(room)}</div>
        <div class="facts">
          <div class="fact"><b>Seats</b>${room.cap}</div>
          <div class="fact"><b>Type</b>${esc(typeName(room.type))}</div>
          <div class="fact"><b>Max booking</b>${room.maxH} hours</div>
          <div class="fact"><b>Who can book</b>${esc(room.access)}</div>
          <div class="fact" style="grid-column:1/-1"><b>Technology</b>${esc(room.tech)}</div>
          <div class="fact" style="grid-column:1/-1"><b>Features</b><span class="chips" style="margin-top:4px">${room.amen.map((a) => `<span class="tag">${esc(AMENITIES[a])}</span>`).join("")}</span></div>
        </div>
        <div class="fact"><b>How to get there</b>${esc(room.dir)}</div>
        <div>
          <div class="row" style="margin-bottom:8px">
            <h3>${esc(dayLabel(st.date, { full: false }))}${dayLabel(st.date) !== dayLabel(st.date, { full: true }) ? ` <span class="muted small">${esc(dayLabel(st.date, { full: true }))}</span>` : ""}</h3>
            <span class="spacer"></span>
            ${opts.dayNav ? `<button class="btn sm" data-day="-1" ${st.date <= todayKey() ? "disabled" : ""} aria-label="Previous day">‹ Prev day</button><button class="btn sm" data-day="1" aria-label="Next day">Next day ›</button>` : ""}
          </div>
          <div id="room-sched"></div>
          <div class="legend" style="margin-top:8px">
            <span><span class="sw" style="background:var(--green-soft)"></span>Free</span>
            <span><span class="sw" style="background:repeating-linear-gradient(45deg,#D8D4E2 0 3px,#EFEDF4 3px 6px)"></span>Booked</span>
            <span><span class="sw" style="background:var(--purple-2)"></span>Yours</span>
            <span><span class="sw" style="background:var(--amber)"></span>Selected</span>
            <span class="spacer"></span><span>Click to add/remove 30 minutes · Drag to select a range</span>
          </div>
        </div>
        ${issues.map(([k, t]) => `<div class="${k}">${esc(t)}</div>`).join("")}
        <div class="card" style="box-shadow:none;background:var(--purple-soft);border:0">
          <div class="row" style="align-items:flex-end">
            <label class="field" style="flex:1;min-width:200px">Event name (shown to your group)
              <input type="text" id="ev-title" value="${esc(st.title)}" placeholder="e.g. HCI project meeting" maxlength="60">
            </label>
            <div style="min-width:180px">
              <div class="small muted">${st.sel ? esc(dayLabel(st.date)) : "No time selected"}</div>
              <div style="font-weight:700">${st.sel ? `${rangeLabel(st.sel.start, st.sel.end)} <span class="muted small">(${durationLabel(len)})</span>` : "Drag on the schedule"}</div>
            </div>
            <button class="btn primary" id="do-book" ${!st.sel || blocking ? "disabled" : ""}>${opts.bookLabel || "Book this room"}</button>
          </div>
        </div>
      </div>`;
    scheduleStrip(modal.querySelector("#room-sched"), {
      roomId: room.id, date: st.date, sel: st.sel,
      onChange: (r) => { st.sel = r; st.title = $("#ev-title", modal).value; render(modal); },
    });
    modal.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => {
      st.title = $("#ev-title", modal).value;
      st.date = addDays(st.date, +b.dataset.day); st.sel = null; render(modal);
    }));
    modal.querySelector("#do-book").addEventListener("click", () => {
      const title = $("#ev-title", modal).value.trim();
      const booking = store.addBooking({
        roomId: room.id, date: st.date, start: st.sel.start, end: st.sel.end,
        title: title || opts.defaultTitle || "Room booking", people: opts.groupSize || null, members: opts.members || null,
        source: opts.source || "quick",
      });
      closeModal();
      opts.onBooked?.(booking);
    });
  };
  openModal("", { label: room.name, onMount: render });
}
