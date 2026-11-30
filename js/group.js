// Prototype 1: group booking. Optional group availability → pick a time once → filtered rooms → book → share.
import { SLOTS, ROOMS, BUILDINGS, ROOM_TYPES, AMENITIES, walkMinutes, roomById } from "./data.js";
import { store } from "./store.js";
import {
  $, $$, esc, nextDays, dayLabel, shortDay, slotTime, rangeLabel, durationLabel, isPastSlot, busySlots,
  isFree, freeUntil, buildingName, typeName, colorFor, initials, toast, copyText, encode, decode, baseUrl,
  downloadIcs, todayKey,
} from "./util.js";
import { openRoom } from "./roomview.js";

const ANY_WALK = 25;
const newPlan = () => ({
  step: 1, mode: null, title: "", size: 4,
  days: nextDays(5),
  members: [{ name: "You", avail: [] }], active: 0,
  pick: null, duration: 2,
  filters: { maxWalk: ANY_WALK, size: null, types: [], buildings: [], amen: [], hideRestricted: false, sort: "walk" },
  bookingId: null,
});

let plan;
let root;
let hoverCell = null;

function save() { store.update((s) => { s.draft = plan; }); }
function go(step) { plan.step = step; save(); render(); window.scrollTo({ top: 0 }); }
const groupSize = () => (plan.mode === "group" ? plan.members.length : plan.size) || 1;
const availSet = (m) => new Set(m.avail);
const cellKey = (day, s) => `${day}:${s}`;

export function mountGroup(el) {
  root = el;
  const d = store.get().draft;
  plan = d && d.days ? { ...newPlan(), ...d, filters: { ...newPlan().filters, ...(d.filters || {}) } } : newPlan();
  // drop past days from an old draft
  plan.days = plan.days.filter((k) => k >= todayKey());
  if (!plan.days.length) plan.days = nextDays(5);
  if (plan.pick && plan.pick.day < todayKey()) plan.pick = null;
  render();
}
export function refreshGroup() { if (root && !root.hidden) render(); }

// Load a shared availability link (#plan/...)
export function loadSharedPlan(data) {
  const obj = decode(data);
  if (!obj || !Array.isArray(obj.m)) { toast("That group link could not be read"); return; }
  plan = newPlan();
  plan.mode = "group"; plan.title = obj.t || ""; plan.days = obj.d.filter((k) => k >= todayKey());
  if (!plan.days.length) plan.days = nextDays(5);
  plan.members = obj.m.map((m) => ({ name: m.n, avail: unpack(m.a, obj.d) }));
  plan.active = -1; plan.step = 2;
  save(); render();
  toast("Group availability loaded");
}
function pack(member) {
  const set = availSet(member);
  return plan.days.map((day) => {
    let hex = "";
    for (let g = 0; g < SLOTS; g += 4) {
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

// ---------------------------------------------------------------- render
function render() {
  const steps = [["1", "Plan"], ["2", "Pick a time"], ["3", "Choose a room"], ["4", "Share"]];
  const reachable = (i) => i === 1 || (i === 2 && plan.mode) || (i === 3 && plan.pick) || (i === 4 && plan.bookingId);
  root.innerHTML = `
    <div class="section-head">
      <div>
        <h1>Group booking</h1>
        <p class="lede">Find a time that works for your group, then a room that fits your needs.</p>
      </div>
    </div>
    <nav class="steps" aria-label="Steps">
      ${steps.map(([n, l], i) => {
        const k = i + 1, on = plan.step === k, done = plan.step > k;
        return `<button class="step ${on ? "on" : ""} ${done ? "done" : ""}" data-go="${k}" ${reachable(k) ? "" : 'aria-disabled="true"'} ${on ? 'aria-current="step"' : ""}><b>${done ? "✓" : n}</b>${l}</button>`;
      }).join("")}
    </nav>
    <div id="step-body"></div>`;
  $$("[data-go]", root).forEach((b) => b.addEventListener("click", () => { const k = +b.dataset.go; if (reachable(k)) go(k); }));
  const body = $("#step-body", root);
  ({ 1: step1, 2: step2, 3: step3, 4: step4 })[plan.step](body);
}

// ---------------------------------------------------------------- step 1
function step1(body) {
  const days = nextDays(7);
  body.innerHTML = `
    <div class="stack" style="gap:20px">
      <label class="field" style="max-width:420px">Meeting Title
        <input type="text" id="p-title" value="${esc(plan.title)}" placeholder="e.g. HCI project meeting" maxlength="60">
      </label>
      <div class="choices" role="radiogroup" aria-label="How do you want to pick a time?">
        <button class="choice ${plan.mode === "group" ? "on" : ""}" role="radio" aria-checked="${plan.mode === "group"}" data-mode="group">
          <strong>Find a time with my group</strong>
          <span class="muted">Everyone marks when they're free, and we suggest times that work best. Rooms come next.</span>
        </button>
        <button class="choice ${plan.mode === "solo" ? "on" : ""}" role="radio" aria-checked="${plan.mode === "solo"}" data-mode="solo">
          <strong>I already know the time</strong>
          <span class="muted">Skip group availability and book a room for everyone.</span>
        </button>
      </div>
      <div>
        <div class="small" style="font-weight:700;margin-bottom:6px">Which days? <span class="muted">(up to 5)</span></div>
        <div class="chips">${days.map((k) => `<button class="chip" data-day="${k}" aria-pressed="${plan.days.includes(k)}">${esc(dayLabel(k))}${dayLabel(k).length < 9 && !["Today", "Tomorrow"].includes(dayLabel(k)) ? "" : ""}</button>`).join("")}</div>
      </div>
      ${plan.mode === "solo" ? `<label class="field" style="max-width:200px">How many people?
        <input type="number" id="p-size" min="1" max="60" value="${plan.size}"></label>` : ""}
      <div class="row"><button class="btn primary" id="p-next" ${plan.mode && plan.days.length ? "" : "disabled"}>Next: pick a time →</button>
      ${store.get().draft ? `<button class="btn ghost" id="p-reset">Start over</button>` : ""}</div>
    </div>`;
  const keepTitle = () => { plan.title = $("#p-title", body).value; };
  $$("[data-mode]", body).forEach((b) => b.addEventListener("click", () => { keepTitle(); plan.mode = b.dataset.mode; save(); render(); }));
  $$("[data-day]", body).forEach((b) => b.addEventListener("click", () => {
    keepTitle();
    const k = b.dataset.day;
    if (plan.days.includes(k)) plan.days = plan.days.filter((x) => x !== k);
    else if (plan.days.length < 5) plan.days = [...plan.days, k].sort();
    else toast("Pick up to 5 days");
    if (plan.pick && !plan.days.includes(plan.pick.day)) plan.pick = null;
    save(); render();
  }));
  $("#p-size", body)?.addEventListener("change", (e) => { plan.size = Math.max(1, +e.target.value || 1); save(); });
  $("#p-title", body).addEventListener("change", () => { keepTitle(); save(); });
  $("#p-next", body).addEventListener("click", () => { keepTitle(); go(2); });
  $("#p-reset", body)?.addEventListener("click", () => { plan = newPlan(); save(); render(); });
}

// ---------------------------------------------------------------- step 2
function counts() {
  const map = new Map();
  plan.members.forEach((m, i) => m.avail.forEach((k) => { if (!map.has(k)) map.set(k, []); map.get(k).push(i); }));
  return map;
}
function bestTimes(cnt) {
  const L = plan.duration, total = plan.members.length, out = [];
  for (const day of plan.days) {
    for (let s = 0; s + L <= SLOTS; s++) {
      if (isPastSlot(day, s)) continue;
      let who = null;
      for (let k = s; k < s + L; k++) {
        const here = new Set(cnt.get(cellKey(day, k)) || []);
        who = who ? new Set([...who].filter((x) => here.has(x))) : here;
      }
      if (who.size > 0) out.push({ day, start: s, end: s + L, n: who.size, total });
    }
  }
  out.sort((a, b) => b.n - a.n || a.day.localeCompare(b.day) || a.start - b.start);
  const picked = [];
  for (const o of out) {
    if (picked.some((p) => p.day === o.day && o.start < p.end && p.start < o.end)) continue;
    picked.push(o); if (picked.length === 3) break;
  }
  return picked;
}
function whoCanMake(pick) {
  if (!pick || plan.mode !== "group") return null;
  const yes = [], no = [];
  plan.members.forEach((m) => {
    const set = availSet(m); let ok = true;
    for (let s = pick.start; s < pick.end; s++) if (!set.has(cellKey(pick.day, s))) { ok = false; break; }
    (ok ? yes : no).push(m.name);
  });
  return { yes, no };
}

function gridHtml(id, kind) {
  const cols = plan.days.length;
  let html = `<div class="grid" id="${id}" data-kind="${kind}" style="grid-template-columns:46px repeat(${cols}, minmax(54px,1fr))">`;
  html += `<div></div>` + plan.days.map((d) => { const x = shortDay(d); return `<div class="h">${esc(x.wd)}<br><span class="muted" style="font-weight:500">${esc(x.md)}</span></div>`; }).join("");
  for (let s = 0; s < SLOTS; s++) {
    html += `<div class="t">${s % 2 === 0 ? slotTime(s, true) : ""}</div>`;
    plan.days.forEach((d, i) => { html += `<div class="c ${s % 2 ? "hour" : ""} ${i === 0 ? "first" : ""}" data-d="${d}" data-s="${s}"></div>`; });
  }
  return html + `</div>`;
}

function step2(body) {
  const group = plan.mode === "group";
  const cnt = counts();
  const total = plan.members.length;
  const me = plan.members[plan.active];
  const who = whoCanMake(plan.pick);
  body.innerHTML = `
    ${group && plan.active === -1 ? `<div class="card" style="margin-bottom:16px;border-color:var(--purple)">
      <div class="row"><strong>Who are you?</strong>
      ${plan.members.map((m, i) => `<button class="btn sm" data-iam="${i}">${esc(m.name)}</button>`).join("")}
      <span class="muted">or</span><input type="text" id="iam-new" placeholder="Add your name" style="width:170px"><button class="btn sm primary" id="iam-add">Add me</button></div></div>` : ""}
    <div class="${group ? "avail-layout" : ""}">
      <div class="card">
        <div class="row" style="gap:28px;align-items:flex-start">
          ${group ? `<div style="flex:1;min-width:300px">
            <h3>${me ? `${esc(me.name === "You" ? "Your" : me.name + "'s")} availability` : "Your availability"}</h3>
            <p class="small muted" style="margin:4px 0 10px">Drag to mark when you're free. Drag again to erase.</p>
            <div class="grid-wrap">${gridHtml("g-mine", "mine")}</div>
          </div>` : ""}
          <div style="flex:1;min-width:300px">
            <h3>${group ? "Group availability" : "Pick your time"}</h3>
            <p class="small muted" style="margin:4px 0 10px">${group ? "Darker boxes mean more available groupmates. <b>Drag down one day</b> to pick the meeting time." : "Drag down one day to choose when you need the room."}</p>
            <div class="grid-wrap">${gridHtml("g-group", "group")}</div>
            ${group ? `<div class="legend" style="margin-top:8px"><span>0/${total}</span>${Array.from({ length: total + 1 }, (_, i) => `<span class="sw" style="background:${heat(i, total)}"></span>`).join("")}<span>${total}/${total} available</span><span class="spacer"></span><span><span class="sw" style="background:var(--amber)"></span>Picked</span></div>` : ""}
          </div>
        </div>
      </div>
      ${group ? `<aside class="stack">
        <div class="card">
          <h3>Group (${total})</h3>
          <div class="stack" style="gap:2px;margin:10px 0">
            ${plan.members.map((m, i) => `<div class="member ${i === plan.active ? "on" : ""}">
              <span class="avatar" style="background:${colorFor(i)}">${esc(initials(m.name))}</span>
              <span style="flex:1">${esc(m.name)}${i === plan.active ? ' <span class="tag">filling in</span>' : ""}<br><span class="small muted">${m.avail.length ? durationLabel(m.avail.length) + " marked" : "nothing marked yet"}</span></span>
              ${i !== plan.active ? `<button class="btn sm ghost" data-as="${i}" aria-label="Fill in as ${esc(m.name)}">Edit</button>` : ""}
              ${i !== 0 && plan.members.length > 1 ? `<button class="btn sm ghost danger" data-rm="${i}" aria-label="Remove ${esc(m.name)}">✕</button>` : ""}
            </div>`).join("")}
          </div>
          <div class="row"><input type="text" id="m-new" placeholder="Add a groupmate" style="flex:1"><button class="btn sm" id="m-add">Add</button></div>
          <button class="link small" id="m-sample" style="margin-top:10px">Add sample groupmates (for testing)</button>
        </div>
        <div class="card">
          <h3>Invite your group</h3>
          <p class="small muted" style="margin:6px 0 10px">Send this link. Each person adds their times, then shares the updated link back with the group.</p>
          <button class="btn sm" id="m-share">Copy availability link</button>
        </div>
        <div class="card" id="hover-card">
          <h3>Best times</h3>
          <label class="small muted" style="display:flex;gap:6px;align-items:center;margin:6px 0 10px">Meeting length
            <select id="dur">${[1, 2, 3, 4, 6, 8].map((n) => `<option value="${n}" ${plan.duration === n ? "selected" : ""}>${durationLabel(n)}</option>`).join("")}</select></label>
          <div class="stack" style="gap:6px">${bestTimes(cnt).map((b) => `<button class="best" data-best="${b.day}|${b.start}|${b.end}"><b>${b.n}/${b.total} free</b> · ${esc(dayLabel(b.day))}<br><span class="small">${rangeLabel(b.start, b.end)}</span></button>`).join("") || `<p class="small muted">Mark availability to see suggestions.</p>`}</div>
          <div id="hover-info" class="small" style="margin-top:12px;min-height:40px"></div>
        </div>
      </aside>` : ""}
    </div>
    <div class="pickbar" aria-live="polite">
      ${plan.pick ? `<div><b>${esc(dayLabel(plan.pick.day))}, ${rangeLabel(plan.pick.start, plan.pick.end)}</b> <span style="opacity:.75">(${durationLabel(plan.pick.end - plan.pick.start)})</span>
        ${who ? `<div class="small" style="opacity:.85">${who.yes.length} of ${total} available${who.no.length ? ` · missing ${esc(who.no.join(", "))}` : ""}</div>` : ""}</div>`
      : `<div>No time picked yet. ${group ? "Drag down one day on the group grid, or choose a best time." : "Drag down one day on the grid."}</div>`}
      <span class="spacer"></span>
      ${plan.pick ? `<button class="btn sm ghost" id="pick-clear" style="color:#fff">Clear</button>` : ""}
      <button class="btn primary" id="to-rooms" ${plan.pick ? "" : "disabled"}>Find rooms →</button>
    </div>`;

  paintGrids(cnt);
  if (group) wireMine(cnt);
  wirePick();

  $$("[data-iam]", body).forEach((b) => b.addEventListener("click", () => { plan.active = +b.dataset.iam; save(); render(); }));
  $("#iam-add", body)?.addEventListener("click", () => {
    const n = $("#iam-new", body).value.trim(); if (!n) return;
    plan.members.push({ name: n, avail: [] }); plan.active = plan.members.length - 1; save(); render();
  });
  $$("[data-as]", body).forEach((b) => b.addEventListener("click", () => { plan.active = +b.dataset.as; save(); render(); }));
  $$("[data-rm]", body).forEach((b) => b.addEventListener("click", () => {
    const i = +b.dataset.rm; plan.members.splice(i, 1);
    if (plan.active >= plan.members.length || plan.active === i) plan.active = 0; save(); render();
  }));
  const addMember = () => {
    const n = $("#m-new", body).value.trim(); if (!n) return;
    plan.members.push({ name: n, avail: [] }); save(); render();
  };
  $("#m-add", body)?.addEventListener("click", addMember);
  $("#m-new", body)?.addEventListener("keydown", (e) => { if (e.key === "Enter") addMember(); });
  $("#m-sample", body)?.addEventListener("click", addSamples);
  $("#m-share", body)?.addEventListener("click", () => {
    const url = `${baseUrl()}#plan/${encode({ t: plan.title, d: plan.days, m: plan.members.map((m) => ({ n: m.name, a: pack(m) })) })}`;
    copyText(url);
  });
  $("#dur", body)?.addEventListener("change", (e) => { plan.duration = +e.target.value; save(); render(); });
  $$("[data-best]", body).forEach((b) => b.addEventListener("click", () => {
    const [day, s, e] = b.dataset.best.split("|"); plan.pick = { day, start: +s, end: +e }; save(); render();
  }));
  $("#pick-clear", body)?.addEventListener("click", () => { plan.pick = null; save(); render(); });
  $("#to-rooms", body).addEventListener("click", () => {
    if (plan.filters.size == null || plan.mode === "group") plan.filters.size = groupSize();
    go(3);
  });
}

function heat(n, total) {
  if (!total || !n) return "#fff";
  const a = 0.15 + 0.85 * (n / total);
  return `rgba(78, 42, 132, ${a.toFixed(2)})`;
}
function paintGrids(cnt) {
  const total = plan.members.length;
  const me = plan.members[plan.active];
  const mine = me ? availSet(me) : new Set();
  $$("#g-mine .c", root).forEach((c) => {
    const k = cellKey(c.dataset.d, +c.dataset.s);
    c.classList.toggle("past", isPastSlot(c.dataset.d, +c.dataset.s));
    c.classList.toggle("mine", mine.has(k));
  });
  $$("#g-group .c", root).forEach((c) => {
    const d = c.dataset.d, s = +c.dataset.s, k = cellKey(d, s);
    const n = (cnt.get(k) || []).length;
    c.classList.toggle("past", isPastSlot(d, s));
    c.style.background = plan.mode === "group" ? heat(n, total) : "#fff";
    const p = plan.pick;
    c.classList.toggle("pick", !!p && p.day === d && s >= p.start && s < p.end);
    if (plan.mode === "group") c.title = `${dayLabel(d)} ${slotTime(s)} · ${n}/${total} free`;
  });
}

function cellFrom(e, gridId) {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".c");
  if (!el || !el.closest("#" + gridId)) return null;
  return { d: el.dataset.d, s: +el.dataset.s };
}
function wireMine(cnt) {
  const grid = $("#g-mine", root);
  if (!grid || plan.active < 0) return;
  const me = plan.members[plan.active];
  let anchor = null, value = true, base = null;
  const dayIdx = (d) => plan.days.indexOf(d);
  const apply = (cur) => {
    const set = new Set(base);
    const d0 = Math.min(dayIdx(anchor.d), dayIdx(cur.d)), d1 = Math.max(dayIdx(anchor.d), dayIdx(cur.d));
    const s0 = Math.min(anchor.s, cur.s), s1 = Math.max(anchor.s, cur.s);
    for (let di = d0; di <= d1; di++) for (let s = s0; s <= s1; s++) {
      const day = plan.days[di]; if (isPastSlot(day, s)) continue;
      const k = cellKey(day, s); value ? set.add(k) : set.delete(k);
    }
    return set;
  };
  const show = (set) => $$(".c", grid).forEach((c) => c.classList.toggle("mine", set.has(cellKey(c.dataset.d, +c.dataset.s))));
  grid.addEventListener("pointerdown", (e) => {
    const c = cellFrom(e, "g-mine"); if (!c || isPastSlot(c.d, c.s)) return;
    base = availSet(me); anchor = c; value = !base.has(cellKey(c.d, c.s));
    grid.setPointerCapture(e.pointerId); show(apply(c)); e.preventDefault();
  });
  grid.addEventListener("pointermove", (e) => { if (!anchor) return; const c = cellFrom(e, "g-mine"); if (c) show(apply(c)); });
  grid.addEventListener("pointerup", (e) => {
    if (!anchor) return; const c = cellFrom(e, "g-mine") || anchor;
    me.avail = [...apply(c)]; anchor = null; save(); render();
  });
}
function wirePick() {
  const grid = $("#g-group", root);
  let anchor = null;
  const range = (cur) => ({ day: anchor.d, start: Math.min(anchor.s, cur.s), end: Math.max(anchor.s, cur.s) + 1 });
  const show = (p) => $$(".c", grid).forEach((c) => c.classList.toggle("pick", c.dataset.d === p.day && +c.dataset.s >= p.start && +c.dataset.s < p.end));
  grid.addEventListener("pointerdown", (e) => {
    const c = cellFrom(e, "g-group"); if (!c || isPastSlot(c.d, c.s)) return;
    anchor = c; grid.setPointerCapture(e.pointerId); show(range(c)); e.preventDefault();
  });
  grid.addEventListener("pointermove", (e) => {
    const c = cellFrom(e, "g-group");
    if (anchor) { if (c) show(range({ d: anchor.d, s: c.s })); return; }
    if (plan.mode === "group" && c && (!hoverCell || hoverCell.d !== c.d || hoverCell.s !== c.s)) { hoverCell = c; showHover(c); }
  });
  grid.addEventListener("pointerleave", () => { hoverCell = null; const h = $("#hover-info", root); if (h) h.innerHTML = ""; });
  grid.addEventListener("pointerup", (e) => {
    if (!anchor) return;
    const c = cellFrom(e, "g-group") || anchor;
    let p = range({ d: anchor.d, s: c.s });
    while (p.start < p.end && isPastSlot(p.day, p.start)) p.start++;
    if (p.end - p.start === 1) p.end = Math.min(SLOTS, p.start + plan.duration);
    plan.pick = p; anchor = null; save(); render();
  });
}
function showHover(c) {
  const h = $("#hover-info", root); if (!h) return;
  const k = cellKey(c.d, c.s);
  const yes = [], no = [];
  plan.members.forEach((m) => (m.avail.includes(k) ? yes : no).push(m.name));
  h.innerHTML = `<b>${esc(dayLabel(c.d))} ${slotTime(c.s)}</b><br><span style="color:var(--green)">Free: ${esc(yes.join(", ") || "nobody")}</span><br><span class="muted">Busy: ${esc(no.join(", ") || "nobody")}</span>`;
}
function addSamples() {
  const names = ["Willie", "Pear", "Fiona"].filter((n) => !plan.members.some((m) => m.name === n));
  if (!names.length) { toast("Sample groupmates already added"); return; }
  names.forEach((n, j) => {
    const avail = [];
    plan.days.forEach((day, di) => {
      // a few blocks of free time per day
      const seed = (di * 7 + j * 13 + n.length) % 11;
      const blocks = [[2 + (seed % 4), 3 + (seed % 2)], [12 + ((seed + j) % 6), 4], [22 + (seed % 3), 3 - (j % 2)]];
      blocks.forEach(([s, len], bi) => { if ((di + j + bi) % 4 === 3) return; for (let k = s; k < Math.min(SLOTS, s + len); k++) avail.push(cellKey(day, k)); });
    });
    plan.members.push({ name: n, avail });
  });
  save(); render(); toast("Added sample groupmates");
}

// ---------------------------------------------------------------- step 3
function evaluate(room) {
  const f = plan.filters, p = plan.pick;
  const from = store.get().prefs.from;
  const walk = walkMinutes(from, room.b);
  const reasons = [];
  const len = p.end - p.start;
  let free = isFree(room.id, p.day, p.start, p.end);
  for (let s = p.start; s < p.end; s++) if (isPastSlot(p.day, s)) free = false;
  if (!free) reasons.push("Booked at your time");
  if (len / 2 > room.maxH) reasons.push(`Max ${room.maxH} h booking`);
  if ((f.size || 1) > room.cap) reasons.push(`Seats ${room.cap}`);
  if (f.maxWalk < ANY_WALK && walk > f.maxWalk) reasons.push(`${walk} min walk`);
  if (f.types.length && !f.types.includes(room.type)) reasons.push(typeName(room.type));
  if (f.buildings.length && !f.buildings.includes(room.b)) reasons.push("Other building");
  const missing = f.amen.filter((a) => !room.amen.includes(a));
  if (missing.length) reasons.push("No " + missing.map((a) => AMENITIES[a].toLowerCase()).join(", "));
  if (f.hideRestricted && room.access !== "All students") reasons.push("Restricted access");
  return { room, walk, reasons, free, after: free ? freeUntil(room.id, p.day, p.end) : 0 };
}

function step3(body) {
  const f = plan.filters, p = plan.pick;
  const from = store.get().prefs.from;
  const all = ROOMS.map(evaluate);
  const sorters = {
    walk: (a, b) => a.walk - b.walk || a.room.cap - b.room.cap,
    fit: (a, b) => a.room.cap - b.room.cap || a.walk - b.walk,
    longer: (a, b) => b.after - a.after || a.walk - b.walk,
  };
  const matches = all.filter((x) => !x.reasons.length).sort(sorters[f.sort]);
  const others = all.filter((x) => x.reasons.length).sort((a, b) => a.reasons.length - b.reasons.length || a.walk - b.walk);
  const activeCount = (f.maxWalk < ANY_WALK) + f.types.length + f.buildings.length + f.amen.length + (f.hideRestricted ? 1 : 0);

  body.innerHTML = `
    <div class="rooms-layout">
      <aside class="card filters" aria-label="Filters">
        <div class="row"><h3>Filters</h3><span class="spacer"></span>${activeCount ? `<button class="link small" id="f-clear">Clear (${activeCount})</button>` : ""}</div>
        <fieldset><legend>Starting from</legend>
          <select id="f-from">${Object.entries(BUILDINGS).map(([id, b]) => `<option value="${id}" ${id === from ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>
        </fieldset>
        <fieldset><legend>Distance: ${f.maxWalk >= ANY_WALK ? "any" : `within ${f.maxWalk} min walk`}</legend>
          <input type="range" id="f-walk" min="3" max="${ANY_WALK}" step="1" value="${f.maxWalk}" aria-label="Maximum walking minutes">
          <div class="row small muted"><span>3 min</span><span class="spacer"></span><span>Any</span></div>
        </fieldset>
        <fieldset><legend>Group size</legend>
          <input type="number" id="f-size" min="1" max="60" value="${f.size || groupSize()}" style="width:90px">
        </fieldset>
        <fieldset><legend>Room type</legend>
          ${Object.entries(ROOM_TYPES).map(([k, v]) => `<label class="opt"><input type="checkbox" data-type="${k}" ${f.types.includes(k) ? "checked" : ""}>${esc(v)}</label>`).join("")}
        </fieldset>
        <fieldset><legend>Must have</legend>
          ${Object.entries(AMENITIES).map(([k, v]) => `<label class="opt"><input type="checkbox" data-amen="${k}" ${f.amen.includes(k) ? "checked" : ""}>${esc(v)}</label>`).join("")}
        </fieldset>
        <fieldset><legend>Buildings</legend>
          ${Object.entries(BUILDINGS).map(([k, b]) => `<label class="opt"><input type="checkbox" data-bld="${k}" ${f.buildings.includes(k) ? "checked" : ""}>${esc(b.name)}</label>`).join("")}
        </fieldset>
        <label class="opt"><input type="checkbox" id="f-restr" ${f.hideRestricted ? "checked" : ""}>Only rooms open to all students</label>
      </aside>
      <div>
        <div class="card" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <div><div class="small muted">${esc(plan.title || "Your meeting")}</div>
            <b>${esc(dayLabel(p.day, { full: true }))}, ${rangeLabel(p.start, p.end)}</b> <span class="muted small">(${durationLabel(p.end - p.start)})</span></div>
          <span class="spacer"></span>
          <button class="btn sm" id="chg-time">Change time</button>
        </div>
        <div class="section-head">
          <h2>${matches.length} room${matches.length === 1 ? "" : "s"} free for your whole time</h2>
          <label class="small muted" style="display:flex;gap:6px;align-items:center">Sort
            <select id="f-sort">
              <option value="walk" ${f.sort === "walk" ? "selected" : ""}>Closest first</option>
              <option value="fit" ${f.sort === "fit" ? "selected" : ""}>Best fit for group size</option>
              <option value="longer" ${f.sort === "longer" ? "selected" : ""}>Free longest after</option>
            </select></label>
        </div>
        <div class="stack" style="gap:10px">${matches.map((x) => card(x)).join("") || `<div class="card empty">No rooms match every filter. Try loosening a filter, or check the other rooms below.</div>`}</div>
        <details class="others" ${matches.length ? "" : "open"} style="margin-top:16px">
          <summary>Other rooms (${others.length}) that don't match everything</summary>
          <div class="stack" style="gap:10px;margin-top:8px">${others.map((x) => card(x, true)).join("")}</div>
        </details>
      </div>
    </div>`;

  const set = (fn) => { fn(); save(); render(); };
  $("#f-from", body).addEventListener("change", (e) => { store.update((s) => { s.prefs.from = e.target.value; }); render(); });
  $("#f-walk", body).addEventListener("input", (e) => { $("legend", e.target.parentElement).textContent = `Distance: ${+e.target.value >= ANY_WALK ? "any" : `within ${e.target.value} min walk`}`; });
  $("#f-walk", body).addEventListener("change", (e) => set(() => { f.maxWalk = +e.target.value; }));
  $("#f-size", body).addEventListener("change", (e) => set(() => { f.size = Math.max(1, +e.target.value || 1); }));
  $("#f-sort", body).addEventListener("change", (e) => set(() => { f.sort = e.target.value; }));
  $("#f-restr", body).addEventListener("change", (e) => set(() => { f.hideRestricted = e.target.checked; }));
  const toggle = (arr, v, on) => (on ? [...new Set([...arr, v])] : arr.filter((x) => x !== v));
  $$("[data-type]", body).forEach((c) => c.addEventListener("change", () => set(() => { f.types = toggle(f.types, c.dataset.type, c.checked); })));
  $$("[data-amen]", body).forEach((c) => c.addEventListener("change", () => set(() => { f.amen = toggle(f.amen, c.dataset.amen, c.checked); })));
  $$("[data-bld]", body).forEach((c) => c.addEventListener("change", () => set(() => { f.buildings = toggle(f.buildings, c.dataset.bld, c.checked); })));
  $("#f-clear", body)?.addEventListener("click", () => set(() => { Object.assign(f, { maxWalk: ANY_WALK, types: [], buildings: [], amen: [], hideRestricted: false }); }));
  $("#chg-time", body).addEventListener("click", () => go(2));
  $$("[data-room]", body).forEach((b) => b.addEventListener("click", () => {
    const room = roomById(b.dataset.room);
    openRoom(room, {
      date: p.day, sel: { start: p.start, end: p.end }, groupSize: f.size || groupSize(), title: plan.title,
      defaultTitle: "Group meeting", members: plan.mode === "group" ? plan.members.map((m) => m.name) : null,
      bookLabel: "Book for the group", source: "group",
      onBooked: (bk) => { plan.bookingId = bk.id; plan.title = bk.title; go(4); },
    });
  }));
}

function card(x, dim = false) {
  const { room, walk, reasons, free, after } = x;
  const p = plan.pick;
  const busy = busySlots(room.id, p.day);
  const segs = [];
  let s = 0;
  while (s < SLOTS) { if (busy.has(s)) { const a = s; while (s < SLOTS && busy.has(s)) s++; segs.push([a, s]); } else s++; }
  const pct = (v) => (v / SLOTS) * 100;
  return `<button class="room-card ${dim ? "dim" : ""}" data-room="${room.id}">
    <span class="thumb" style="background:${BUILDINGS[room.b].color}">${esc(room.b.slice(0, 4).toUpperCase())}</span>
    <span>
      <span class="room-name">${esc(room.name)}</span>
      <span class="room-meta">· ${esc(buildingName(room.b))} · ${esc(typeName(room.type))} · seats ${room.cap}</span>
      <span class="chips" style="margin-top:6px">
        ${free ? `<span class="tag green">Free until ${slotTime(after)}</span>` : ""}
        <span class="tag gray">Max ${room.maxH} h</span>
        ${room.amen.slice(0, 3).map((a) => `<span class="tag">${esc(AMENITIES[a])}</span>`).join("")}
        ${reasons.map((r) => `<span class="tag red">${esc(r)}</span>`).join("")}
      </span>
      <span class="dayline" aria-hidden="true">
        ${segs.map(([a, b]) => `<span class="b" style="left:${pct(a)}%;width:${pct(b - a)}%"></span>`).join("")}
        <span class="s" style="left:${pct(p.start)}%;width:${pct(p.end - p.start)}%"></span>
      </span>
    </span>
    <span class="walk"><b>${walk} min</b>walk</span>
  </button>`;
}

// ---------------------------------------------------------------- step 4
function step4(body) {
  const b = store.get().bookings.find((x) => x.id === plan.bookingId);
  if (!b) { plan.bookingId = null; go(3); return; }
  const room = roomById(b.roomId);
  const link = `${baseUrl()}#invite/${encode({ t: b.title, r: b.roomId, d: b.date, s: b.start, e: b.end, m: b.members || [] })}`;
  body.innerHTML = `
    <div class="card status-live" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
      <span class="avatar" style="width:46px;height:46px;background:var(--green);font-size:1.4rem">✓</span>
      <div style="flex:1"><h2>${esc(b.title)} is booked</h2>
        <div>${esc(room.name)} · ${esc(dayLabel(b.date, { full: true }))}, ${rangeLabel(b.start, b.end)}</div></div>
      <a class="btn" href="#mine">View in My bookings</a>
    </div>
    <div class="choices" style="margin-top:16px">
      <div class="card stack">
        <h3>Tell your group</h3>
        <p class="small muted">Anyone with this link sees the event name, room, time and directions.</p>
        <input type="text" readonly value="${esc(link)}" aria-label="Share link" onclick="this.select()">
        <div class="row"><button class="btn primary sm" id="s-copy">Copy link</button><button class="btn sm" id="s-ics">Add to calendar</button></div>
        ${b.members?.length ? `<p class="small muted">Group: ${esc(b.members.join(", "))}</p>` : ""}
      </div>
      <div class="card stack">
        <h3>Getting there</h3>
        <p>${esc(room.name)}, ${esc(room.floor)}, ${esc(buildingName(room.b))}</p>
        <p class="small">${esc(room.dir)}</p>
        <p class="small muted">Check in when you arrive (in My bookings). If nobody checks in during the grace period, the room is released for others.</p>
      </div>
    </div>
    <div class="row" style="margin-top:18px"><button class="btn" id="s-new">Plan another meeting</button></div>`;
  $("#s-copy", body).addEventListener("click", () => copyText(link));
  $("#s-ics", body).addEventListener("click", () => downloadIcs(b, room));
  $("#s-new", body).addEventListener("click", () => { plan = newPlan(); save(); render(); });
}
