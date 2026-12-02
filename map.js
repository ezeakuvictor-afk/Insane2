// ---- World map: a big top-down map of the whole world. You can't walk on it, it just shows how vast it is.
// Every player's houses appear on it as little squares with the owner's name. Houses are shared through Firestore (plots/{uid}). ----
const WW = 200, WH = 200, PITCH = 8, MAPV = 2;   // a square world
const DIST = [
  { n: "Golden Coast", x: 0, y: 0, w: 66, h: 55, c: "#f3e3a0", t: ["mansion"] },
  { n: "Palm Estates", x: 67, y: 0, w: 66, h: 55, c: "#c4e3ac", t: ["duplex"] },
  { n: "Maple Heights", x: 134, y: 0, w: 66, h: 55, c: "#b6d7ee", t: ["flat1", "flat2"] },
  { n: "Old Market", x: 0, y: 62, w: 60, h: 138, c: "#eec6a0", t: ["studio"] },
  { n: "Downtown", x: 64, y: 62, w: 72, h: 138, c: "#d9d9df", t: [] },
  { n: "Mud Flats", x: 140, y: 62, w: 60, h: 138, c: "#d6c4ad", t: ["room"] }
];
const ROADS = [[0, 55, 200, 7], [60, 62, 4, 138], [136, 62, 4, 138], [66, 0, 1, 55], [133, 0, 1, 55]];
const HS = { room: 3, studio: 3.4, flat1: 3.8, flat2: 4, duplex: 4.4, mansion: 5 };
const HC = { room: "#9c6b4e", studio: "#c98a4b", flat1: "#4f86c6", flat2: "#3b6fb0", duplex: "#3f9d5a", mansion: "#a455c9" };
// Landmarks are squares too. The Party House is the biggest building on the map.
const LAND = [
  { n: "Mama Put Corner", x: 68, y: 76, w: 15, h: 11, c: "#e0a458", k: "eat", i: 0 }, { n: "The Terrace Grill", x: 85, y: 76, w: 15, h: 11, c: "#7fb3d5", k: "eat", i: 1 },
  { n: "Skyline Lounge", x: 102, y: 76, w: 15, h: 11, c: "#9b8bd1", k: "eat", i: 2 }, { n: "Party House", x: 80, y: 96, w: 46, h: 32, c: "#ff5ea8", k: "party" },
  { n: "First Virtual Bank", x: 68, y: 136, w: 18, h: 13, c: "#334155", k: "bank" }, { n: "Town Hall", x: 92, y: 136, w: 24, h: 15, c: "#94a3b8", k: "hall" },
  { n: "University", x: 94, y: 154, w: 38, h: 32, c: "#e7c36a", k: "uni" }, { n: "Unity Park", x: 68, y: 160, w: 22, h: 20, c: "#6fbf73", k: "park" }
];
let MP = null, mapPlots = [], mapAt = 0, mapSig = "", mapBusy = false;

function myHouses() {
  const out = G.props.map(p => ({ id: p.id, t: p.tier, n: p.name }));
  if (!G.homeId || !G.props.some(p => p.id === G.homeId)) out.unshift({ id: "home", t: cls().home, n: tierOf(cls().home).name });
  return out;
}
function slotPos(key, tier, taken) {
  const d = DIST.find(x => x.t.includes(tier)) || DIST[2], cols = Math.floor((d.w - 4) / PITCH), rows = Math.floor((d.h - 14) / PITCH), n = cols * rows;
  let i = h32(key) % n;
  for (let k = 0; k < n; k++, i = (i + 1) % n) { const x = d.x + 2 + ((i % cols) + .5) * PITCH, y = d.y + 12 + (Math.floor(i / cols) + .5) * PITCH; if (!taken.has(x + "," + y)) return { x, y }; }
  return { x: d.x + d.w / 2, y: d.y + d.h / 2 };
}
// Every house gets a permanent spot in the district for its size. Positions are published so every player sees the same map.
async function mapSync() {
  if (mapBusy || !window.cloud || !window.UID || !G) return; mapBusy = true; mapAt = Date.now();
  try {
    const hs = myHouses(); G.mapPos = G.mapPos || {}; if (G.mapV !== MAPV) { G.mapPos = {}; G.mapV = MAPV; save(); }   // new square map: everyone gets fresh spots
    if (MP || !mapPlots.length || hs.some(h => !G.mapPos[h.id])) mapPlots = await window.cloud.fetchPlots();
    const taken = new Set(); mapPlots.forEach(p => { if (p.uid !== window.UID) (p.houses || []).forEach(h => { if (h.v === MAPV) taken.add(h.x + "," + h.y); }); });
    hs.forEach(h => { if (!G.mapPos[h.id]) { G.mapPos[h.id] = slotPos(window.UID + h.id, h.t, taken); save(); } taken.add(G.mapPos[h.id].x + "," + G.mapPos[h.id].y); });
    const doc = { uid: window.UID, name: G.name.slice(0, 24), houses: hs.map(h => ({ v: MAPV, id: h.id, t: h.t, n: String(h.n).slice(0, 30), x: G.mapPos[h.id].x, y: G.mapPos[h.id].y })).slice(0, 40), updatedAt: Date.now() };
    const sig = JSON.stringify([doc.name, doc.houses]);
    if (sig !== mapSig) { await window.cloud.publishPlots(doc); mapSig = sig; const i = mapPlots.findIndex(p => p.uid === doc.uid); if (i < 0) mapPlots.push(doc); else mapPlots[i] = doc; }
    mapDraw();
  } catch (e) {} finally { mapBusy = false; }
}
function mapTick() { if (G && Date.now() - mapAt > (MP ? 20000 : 90000)) mapSync(); }

// Everyone's houses: other players from the database, yours straight from your own game so new houses show at once.
function allHouses() {
  const out = [], me = window.UID;
  mapPlots.forEach(p => { if (p.uid !== me) (p.houses || []).forEach(h => { if (h.v === MAPV) out.push({ ...h, owner: p.name || "Player", mine: false }); }); });
  if (G && G.mapPos) myHouses().forEach(h => { const q = G.mapPos[h.id]; if (q) out.push({ id: h.id, t: h.t, n: h.n, x: q.x, y: q.y, owner: G.name, mine: true }); });
  return out;
}
const mapMsg = html => { const e = document.getElementById("inMsg"); if (e) e.innerHTML = html; };
function mapFit() { return Math.min(MP.cw / WW, MP.ch / WH) * .96; }
function mapClamp() { const s = MP; s.scale = Math.max(mapFit(), Math.min(30, s.scale)); s.cx = Math.max(0, Math.min(WW, s.cx)); s.cy = Math.max(0, Math.min(WH, s.cy)); }
function mapZoom(d) { if (!MP) return; MP.scale *= d > 0 ? 1.4 : 1 / 1.4; mapClamp(); mapDraw(); }
function mapResize() {
  const cv = document.getElementById("inCv"); if (!cv || !MP || !cv.getContext) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  MP.cw = r.width || 360; MP.ch = r.height || 420; cv.width = Math.round(MP.cw * dpr); cv.height = Math.round(MP.ch * dpr);
  MP.ctx = cv.getContext("2d"); MP.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (!MP.init) { MP.scale = mapFit(); MP.init = true; } mapClamp(); mapDraw();
}
function mapDraw() {
  const s = MP; if (!s || !s.ctx) return; const c = s.ctx, S = s.scale, X = x => (x - s.cx) * S + s.cw / 2, Y = y => (y - s.cy) * S + s.ch / 2;
  c.fillStyle = "#6fb6df"; c.fillRect(0, 0, s.cw, s.ch);
  c.fillStyle = "#b7d98f"; c.fillRect(X(0), Y(0), WW * S, WH * S); c.lineWidth = 2; c.strokeStyle = "#3d7a4a"; c.strokeRect(X(0), Y(0), WW * S, WH * S);
  for (const d of DIST) { c.fillStyle = d.c; c.fillRect(X(d.x), Y(d.y), d.w * S, d.h * S); }
  c.fillStyle = "#8d949c"; for (const r of ROADS) c.fillRect(X(r[0]), Y(r[1]), r[2] * S, r[3] * S);
  c.textAlign = "center"; c.fillStyle = "rgba(0,0,0,.4)"; c.font = "bold " + Math.max(9, Math.min(15, 3.4 * S)) + "px sans-serif";
  for (const d of DIST) c.fillText(d.n.toUpperCase(), X(d.x + d.w / 2), Y(d.y + 7));
  const boxes = [];   // label rectangles already placed, so names never pile on top of each other
  const label = (txt, cx, bottom, fs, force) => {
    c.font = "bold " + fs + "px sans-serif"; const w = c.measureText(txt).width, r = [cx - w / 2 - 1, bottom - fs, cx + w / 2 + 1, bottom + 1];
    if (!force && boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return; boxes.push(r);
    c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,.9)"; c.strokeText(txt, cx, bottom); c.fillStyle = "#111"; c.fillText(txt, cx, bottom);
  };
  for (const l of LAND) {
    c.fillStyle = l.c; c.fillRect(X(l.x), Y(l.y), l.w * S, l.h * S); c.lineWidth = s.sel === l ? 3 : 1; c.strokeStyle = s.sel === l ? "#fff" : "rgba(0,0,0,.35)"; c.strokeRect(X(l.x), Y(l.y), l.w * S, l.h * S);
    if (l.k === "party" || l.k === "uni") { c.font = Math.min(l.w * S * .4, l.h * S * .6) + "px sans-serif"; c.fillStyle = "#000"; c.fillText(l.k === "uni" ? "🎓" : "🎉", X(l.x + l.w / 2), Y(l.y + l.h / 2) + l.h * S * .2); }
  }
  for (const l of LAND) label((l.k === "eat" ? "🍽️ " + EV.restaurants[l.i].name : l.n), X(l.x + l.w / 2), Y(l.y) - 3, Math.max(8, Math.min(12, 1.6 * S)), l.k === "party");
  const hs = allHouses(), owners = new Set(hs.map(h => h.owner)).size;
  hs.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0));   // your own names are placed first
  for (const h of hs) {
    const z = (HS[h.t] || 3) * S; if (X(h.x) < -30 || X(h.x) > s.cw + 30 || Y(h.y) < -30 || Y(h.y) > s.ch + 30) continue;
    c.fillStyle = HC[h.t] || "#888"; c.fillRect(X(h.x) - z / 2, Y(h.y) - z / 2, z, z);
    c.lineWidth = h.mine || s.sel === h ? 2 : 1; c.strokeStyle = h.mine ? "#facc15" : s.sel === h ? "#fff" : "rgba(0,0,0,.4)"; c.strokeRect(X(h.x) - z / 2, Y(h.y) - z / 2, z, z);
    label(h.owner.slice(0, S > 4 ? 14 : 8), X(h.x), Y(h.y) - z / 2 - 2, Math.max(7, Math.min(11, S * 1.4)), h.mine);   // the owner's name sits on top of the square
  }
  const hud = document.getElementById("inHud"); if (hud) hud.textContent = "🏠 " + hs.length + "\n👥 " + owners;
}
function mapTap(px, py) {
  const s = MP, S = s.scale, wx = (px - s.cw / 2) / S + s.cx, wy = (py - s.ch / 2) / S + s.cy;
  let hit = null, best = 1e9;
  for (const h of allHouses()) { const r = Math.max((HS[h.t] || 3) / 2 + .6, 9 / S), d = Math.hypot(h.x - wx, h.y - wy); if (d <= r && d < best) { best = d; hit = { ...h, house: true }; } }
  if (!hit) { const l = LAND.find(l => wx >= l.x && wx <= l.x + l.w && wy >= l.y && wy <= l.y + l.h); if (l) hit = l; }
  s.sel = hit;
  if (!hit) mapMsg("Drag to explore, pinch or +/− to zoom. Tap a building or a house.");
  else if (hit.house) mapMsg("🏠 <b>" + esc(hit.owner) + "</b>" + (hit.mine ? " (you)" : "") + "<br><span class='mu'>" + esc(hit.n) + " · " + esc(tierOf(hit.t).name) + "</span>");
  else if (hit.k === "eat") mapMsg("🍽️ <b>" + esc(EV.restaurants[hit.i].name) + "</b> <button onclick='mapDine(" + hit.i + ")'>Open menu</button>");
  else if (hit.k === "party") mapMsg("🎉 <b>Party House</b> · entry " + money(8) + " a night. Everyone inside walks around together. <button onclick='venueEnter(\"party\")'>Go inside</button>");
  else if (hit.k === "uni") mapMsg("🎓 <b>University</b> · free to enter, no classes, just one big social centre. <button onclick='venueEnter(\"uni\")'>Go inside</button>");
  else mapMsg("📍 <b>" + esc(hit.n) + "</b>");
  mapDraw();
}
function mapDine(i) { closeMap(); go("phone"); openApp("dine"); dineGo(i); }
function openMap() {
  MP = { cw: 360, ch: 420, scale: 1, cx: WW / 2, cy: WH / 2, sel: null, init: false };
  document.getElementById("inside").classList.remove("hidden");
  document.getElementById("inTitle").textContent = "🗺️ World map";
  const fb = document.getElementById("inFurnBtn"); if (fb) fb.style.display = "none"; venueUI(false);
  mapMsg("Drag to explore, pinch or +/− to zoom. Tap a building or a house.");
  mapResize(); mapSync();
}
function closeMap() { MP = null; document.getElementById("inside").classList.add("hidden"); render(); }
(() => {
  const cv = document.getElementById("inCv"); if (!cv || !cv.addEventListener) return;
  cv.style.touchAction = "none"; const P = new Map(); let moved = 0, pd = 0;
  const dist = () => { const a = [...P.values()]; return a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0; };
  cv.addEventListener("pointerdown", e => { if (!MP) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pd = dist(); });
  cv.addEventListener("pointermove", e => {
    if (!MP || !P.has(e.pointerId)) return; const o = P.get(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 1) { MP.cx -= (e.clientX - o[0]) / MP.scale; MP.cy -= (e.clientY - o[1]) / MP.scale; moved += Math.abs(e.clientX - o[0]) + Math.abs(e.clientY - o[1]); }
    else { const d = dist(); if (pd && d) MP.scale *= d / pd; pd = d; moved += 99; }
    mapClamp(); mapDraw();
  });
  const up = e => { if (!MP) return; const was = P.size === 1 && P.has(e.pointerId); P.delete(e.pointerId); pd = 0; if (was && moved < 8) { const r = cv.getBoundingClientRect(); mapTap((e.clientX - r.left) * MP.cw / r.width, (e.clientY - r.top) * MP.ch / r.height); } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", e => { P.delete(e.pointerId); });
  if (typeof window.addEventListener === "function") window.addEventListener("resize", mapResize);
})();
