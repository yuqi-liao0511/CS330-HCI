import { roomById } from "./data.js";
import { store } from "./store.js";
import { $, $$, esc, decode, dayLabel, rangeLabel, buildingName, downloadIcs } from "./util.js";
import { mountGroup, refreshGroup, loadSharedPlan } from "./group.js";
import { mountQuick, refreshQuick } from "./quick.js";
import { mountMine, refreshMine, activeCount } from "./mine.js";

const views = { group: "#view-group", quick: "#view-quick", mine: "#view-mine" };
const mounted = {};
let current = null;

function show(tab) {
  if (!views[tab]) tab = "group";
  current = tab;
  for (const [k, sel] of Object.entries(views)) {
    $(sel).hidden = k !== tab;
    $(`[data-tab="${k}"]`).setAttribute("aria-selected", String(k === tab));
  }
  if (!mounted[tab]) {
    mounted[tab] = true;
    ({ group: mountGroup, quick: mountQuick, mine: mountMine })[tab]($(views[tab]));
  } else refresh();
}
// Group booking manages its own rendering, so background refreshes skip it (no lost clicks or typing).
function refresh(includeGroup = true) {
  if (current !== "group" || includeGroup) ({ group: refreshGroup, quick: refreshQuick, mine: refreshMine })[current]?.();
  const n = activeCount(), c = $("#mine-count");
  c.hidden = !n; c.textContent = n;
}

function route() {
  const h = location.hash.slice(1);
  if (h.startsWith("plan/")) {
    show("group");
    loadSharedPlan(h.slice(5));
    history.replaceState(null, "", "#group");
    return;
  }
  if (h.startsWith("invite/")) {
    showInvite(h.slice(7));
    show(current || "group");
    return;
  }
  show(h || current || "group");
}

function showInvite(data) {
  const inv = decode(data);
  const room = inv && roomById(inv.r);
  const box = $("#invite-banner");
  if (!room) { box.innerHTML = ""; return; }
  const b = { id: "invite-" + inv.r + inv.d + inv.s, title: inv.t, date: inv.d, start: inv.s, end: inv.e };
  box.innerHTML = `<div class="invite" role="region" aria-label="Invitation">
    <div style="flex:1;min-width:240px">
      <div style="opacity:.8" class="small">You're invited</div>
      <h2>${esc(inv.t || "Group meeting")}</h2>
      <div>${esc(room.name)}, ${esc(buildingName(room.b))} · ${esc(dayLabel(inv.d, { full: true }))}, ${rangeLabel(inv.s, inv.e)}</div>
      <div class="small" style="opacity:.9;margin-top:4px">How to get there: ${esc(room.dir)}</div>
      ${inv.m?.length ? `<div class="small" style="opacity:.8;margin-top:4px">With ${esc(inv.m.join(", "))}</div>` : ""}
    </div>
    <button class="btn" id="inv-ics">Add to calendar</button>
    <button class="btn ghost" id="inv-x" style="color:#fff">Dismiss</button>
  </div>`;
  $("#inv-ics").addEventListener("click", () => downloadIcs(b, room));
  $("#inv-x").addEventListener("click", () => { box.innerHTML = ""; history.replaceState(null, "", "#" + (current || "group")); });
}

$$("[data-tab]").forEach((b) => b.addEventListener("click", () => {
  const t = b.dataset.tab;
  if (location.hash.startsWith("#invite/")) show(t); else location.hash = "#" + t;
}));
// arrow-key navigation between tabs
$(".tabs").addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const tabs = $$("[data-tab]"); const i = tabs.indexOf(document.activeElement);
  const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; next.focus(); next.click();
});
window.addEventListener("hashchange", route);
store.subscribe(() => refresh(false));
setInterval(() => { if (!document.hidden) refresh(false); }, 30000);
route();
refresh();
