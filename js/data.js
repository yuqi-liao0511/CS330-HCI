// Sample data for the prototype. Buildings are real campus names; room numbers,
// features, schedules and walking times are made up for testing.

export const DAY_START = 8;          // 8:00 AM
export const DAY_END = 24;           // midnight
export const SLOT_MIN = 30;          // 30-minute slots
export const SLOTS = (DAY_END - DAY_START) * 60 / SLOT_MIN; // 32

export const BUILDINGS = {
  main:      { name: "Main Library",              x: 0,    y: 0,    color: "#4E2A84" },
  deering:   { name: "Deering Library",           x: -180, y: 180,  color: "#7A5C3E" },
  harris:    { name: "Harris Hall",               x: -330, y: 60,   color: "#5B7A99" },
  kresge:    { name: "Kresge Hall",               x: -320, y: 330,  color: "#3F7D6E" },
  norris:    { name: "Norris University Center",  x: -120, y: -420, color: "#B8433A" },
  wirtz:     { name: "Wirtz Center",              x: 180,  y: -700, color: "#8E5BA8" },
  annenberg: { name: "Annenberg Hall",            x: -250, y: 820,  color: "#4D6FA8" },
  mudd:      { name: "Mudd Library",              x: 230,  y: 980,  color: "#2E7D8C" },
  tech:      { name: "Technological Institute",   x: 60,   y: 1060, color: "#C47A1C" },
  shepard:   { name: "Shepard Hall",              x: -520, y: 1100, color: "#6B6680" },
};

export const ROOM_TYPES = {
  study: "Study room",
  classroom: "Classroom",
  event: "Event space",
  kitchen: "Kitchen",
  practice: "Practice room",
};

export const AMENITIES = {
  screen: "Screen (HDMI)",
  whiteboard: "Whiteboard",
  soundproof: "Soundproof",
  outlets: "Power outlets",
  light: "Natural light",
  accessible: "Step-free access",
};

const R = (id, b, name, floor, type, cap, amen, maxH, dir, tech, access = "All students") =>
  ({ id, b, name, floor, type, cap, amen, maxH, dir, tech, access });

export const ROOMS = [
  R("mudd-2124", "mudd", "Mudd 2124", "2nd floor", "study", 6, ["screen", "whiteboard", "outlets", "accessible"], 6,
    "Take the stairs to floor 2. Walk past the lounge; the room is on the right.", "65-inch TV with HDMI and USB-C, wall whiteboard"),
  R("mudd-2210", "mudd", "Mudd 2210", "2nd floor", "study", 4, ["whiteboard", "outlets", "light"], 6,
    "Floor 2, north side, last door before the windows.", "Rolling whiteboard"),
  R("mudd-3120", "mudd", "Mudd 3120", "3rd floor", "study", 8, ["screen", "whiteboard", "soundproof", "outlets"], 6,
    "Elevator to floor 3, turn left, glass door at the end of the hall.", "75-inch TV, webcam and speakerphone"),
  R("main-1s01", "main", "Main 1South-01", "1st floor", "study", 4, ["whiteboard", "outlets", "accessible"], 3,
    "From the 1South entrance, turn right toward the windows.", "Wall whiteboard"),
  R("main-2w10", "main", "Main 2West-10", "2nd floor", "study", 6, ["screen", "outlets", "light"], 3,
    "Stairs to 2West, room is beside the printers.", "55-inch TV with HDMI"),
  R("main-5e04", "main", "Main 5East-04", "5th floor", "study", 2, ["light", "soundproof"], 3,
    "Quiet floor. Elevator to 5, east tower, lake-facing side.", "No screen"),
  R("main-cr1", "main", "Main Collaboration Room 1", "1st floor", "study", 10, ["screen", "whiteboard", "outlets", "accessible"], 3,
    "First floor, past the help desk on the left.", "Two TVs, wireless screen sharing"),
  R("deering-208", "deering", "Deering 208", "2nd floor", "classroom", 20, ["whiteboard", "light"], 4,
    "Main stairs to floor 2, second door on the left.", "Chalkboard and whiteboard"),
  R("tech-l211", "tech", "Tech L211", "Lower level", "classroom", 30, ["screen", "whiteboard", "outlets"], 4,
    "Enter from Sheridan side, go down one level, follow signs for L-wing.", "Projector with HDMI, two whiteboards"),
  R("tech-m128", "tech", "Tech M128", "1st floor", "study", 6, ["whiteboard", "outlets"], 3,
    "M-wing, ground floor, next to the vending machines.", "Wall whiteboard"),
  R("norris-202", "norris", "Norris 202", "2nd floor", "event", 40, ["screen", "outlets", "accessible"], 4,
    "Escalator to floor 2, room faces the lake.", "Projector, microphone and speakers", "Registered student orgs"),
  R("norris-b", "norris", "Norris Meeting Room B", "1st floor", "study", 8, ["screen", "whiteboard", "outlets", "accessible"], 3,
    "Ground floor, behind the food court.", "50-inch TV with HDMI"),
  R("norris-kitchen", "norris", "Norris Demo Kitchen", "Lower level", "kitchen", 15, ["outlets", "accessible"], 3,
    "Lower level, end of the hall past the games room.", "Two stoves, oven, sink", "Registered student orgs"),
  R("kresge-2350", "kresge", "Kresge 2-350", "2nd floor", "classroom", 24, ["screen", "whiteboard"], 3,
    "Floor 2, west wing.", "Projector with HDMI"),
  R("harris-l07", "harris", "Harris L07", "Lower level", "classroom", 35, ["screen", "whiteboard", "accessible"], 3,
    "Lower level, ramp entrance on the north side.", "Projector, document camera"),
  R("annenberg-g15", "annenberg", "Annenberg G15", "Ground floor", "study", 6, ["screen", "whiteboard", "outlets"], 3,
    "Ground floor, near the main stairs.", "55-inch TV with HDMI"),
  R("wirtz-p3", "wirtz", "Wirtz Practice Room 3", "1st floor", "practice", 4, ["soundproof"], 2,
    "Practice wing, third door.", "Upright piano, mirror", "School of Communication students"),
  R("wirtz-studio-b", "wirtz", "Wirtz Rehearsal Studio B", "2nd floor", "practice", 15, ["soundproof", "light"], 3,
    "Stairs to floor 2, studio at the end of the hall.", "Sound system, mirrors"),
  R("shepard-basement", "shepard", "Shepard Hall Basement", "Basement", "event", 50, ["screen", "outlets", "accessible"], 4,
    "Basement level, use the elevator by the front desk.", "Projector, folding tables", "Student orgs"),
  R("shepard-lounge", "shepard", "Shepard Lounge", "1st floor", "study", 8, ["light", "outlets"], 3,
    "First floor lounge off the main entrance.", "No screen"),
];

export const roomById = (id) => ROOMS.find((r) => r.id === id);

// Walking time in minutes between two buildings (approximate).
export function walkMinutes(fromId, toId) {
  const a = BUILDINGS[fromId], b = BUILDINGS[toId];
  if (!a || !b) return 0;
  const meters = Math.hypot(a.x - b.x, a.y - b.y) * 1.25;
  return Math.max(1, Math.round(meters / 80));
}

// Deterministic "other people's bookings" per room and date.
const BUSY = { mudd: 0.55, wirtz: 0.6, main: 0.45, norris: 0.35, tech: 0.35 };
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const cache = new Map();
export function sampleBusy(roomId, dateKey) {
  const key = roomId + "|" + dateKey;
  if (cache.has(key)) return cache.get(key);
  const room = roomById(roomId);
  const p = BUSY[room.b] ?? 0.28;
  const rand = rng(hash(key));
  const busy = new Set();
  let i = 0;
  while (i < SLOTS) {
    if (rand() < p * 0.35) {
      const len = 2 + Math.floor(rand() * 5);
      for (let k = 0; k < len && i + k < SLOTS; k++) busy.add(i + k);
      i += len + 1 + Math.floor(rand() * 3);
    } else {
      i += 1;
    }
  }
  cache.set(key, busy);
  return busy;
}
