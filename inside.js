// ---- Inside your home: a Project Zomboid-style isometric interior. Tile based, tap to walk, tap furniture to use it. ----
// Floor plans and furniture are data (interiors.json). Furniture is drawn from simple coloured boxes, so no 3D models are needed.
let IN = null;
const OUTFITS = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#111827"];
const ZOOMS = [36, 46, 56, 72, 88];
const FLOORS = { grass: ["#7bc67e", "#74be77"], road: ["#6b7280", "#656b77"], wood: ["#c9a26b", "#c19a62"], tile: ["#d5dde0", "#c8d1d5"], carpet: ["#8c9db7", "#8497b2"] };

const mkFurn = (def, x, y, k) => ({ def, k, x, y, w: def.w, d: def.d, top: Math.max(...def.boxes.map(b => b[2] + b[5])), boxes: def.boxes.slice().sort((a, b) => a[2] - b[2] || (a[0] + a[1]) - (b[0] + b[1])) });
// custom = list of {k, x, y} for an owned house (it starts empty); null = use the furniture drawn in the floor plan
function makeScene(key, custom, layout) {
  const L = layout || INT.layouts[key], rows = L.map, H = rows.length, W = Math.max(...rows.map(r => r.length));
  const cells = [], furn = [];
  for (let y = 0; y < H; y++) { cells.push([]); for (let x = 0; x < W; x++) { const ch = rows[y][x] || " "; cells[y].push({ t: ch === " " ? "void" : ch === "#" ? "wall" : ch === "D" ? "door" : "floor", floor: "wood", f: null, ch: custom && INT.furniture[ch] ? "." : ch }); } }
  for (const z of L.zones || []) for (let y = z.y; y < z.y + z.d; y++) for (let x = z.x; x < z.x + z.w; x++) if (cells[y] && cells[y][x]) cells[y][x].floor = z.floor;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const def = INT.furniture[cells[y][x].ch] || (INT.venueFurniture || {})[cells[y][x].ch]; if (!def) continue;   // venueFurniture: Party House and University only, never sold in the furniture shop
    const f = mkFurn(def, x, y, cells[y][x].ch);
    furn.push(f); for (let j = 0; j < def.d; j++) for (let i = 0; i < def.w; i++) cells[y + j][x + i].f = f;
  }
  if (custom) for (const it of custom) { const def = INT.furniture[it.k]; if (!def) continue; const f = mkFurn(def, it.x, it.y, it.k); furn.push(f); for (let j = 0; j < def.d; j++) for (let i = 0; i < def.w; i++) cells[it.y + j][it.x + i].f = f; }
  let door = null; cells.forEach((r, y) => r.forEach((c, x) => { if (c.t === "door") door = [x, y]; }));
  const s = { custom: !!custom, prop: null, sel: null, pick: null, moving: false, moveFrom: null, key, W, H, cells, furn, door, zoom: 2, cw: 360, ch: 420, cam: [0, 0], phase: 0, msg: "", guests: [], act: null, exit: false, last: 0, sleepUntil: 0, hud: 0, me: null, ctx: null };
  const st = [[0, -1], [-1, 0], [1, 0], [0, 1]].map(d => [door[0] + d[0], door[1] + d[1]]).find(p => walkAt(s, p[0], p[1]));
  s.me = { x: st[0] + .5, y: st[1] + .5, path: [], moving: false };
  s.start = st; s.cam = [s.me.x, s.me.y];
  return s;
}
function walkAt(s, x, y) { const c = s.cells[y] && s.cells[y][x]; return !!c && (c.t === "floor" || c.t === "door") && !c.f; }
const isVoid = (s, x, y) => { const c = s.cells[y] && s.cells[y][x]; return !c || c.t === "void"; };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Shortest walk (4 directions). Returns a list of tiles to step on, [] if already there, null if unreachable.
function findPath(s, sx, sy, goal) {
  if (goal(sx, sy)) return [];
  const key = (x, y) => y * s.W + x, prev = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!walkAt(s, nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      if (goal(nx, ny)) { const path = []; let k = key(nx, ny); while (k !== key(sx, sy)) { path.unshift([k % s.W, Math.floor(k / s.W)]); k = prev.get(k); } return path; }
      q.push([nx, ny]);
    }
  }
  return null;
}
function stepMove(a, dt, speed) {
  let left = speed * dt;
  while (a.path.length && left > 0) {
    const cx = a.path[0][0] + .5, cy = a.path[0][1] + .5, dx = cx - a.x, dy = cy - a.y, dist = Math.hypot(dx, dy);
    if (dist <= left) { a.x = cx; a.y = cy; a.path.shift(); left -= dist; } else { a.x += dx / dist * left; a.y += dy / dist * left; left = 0; }
  }
  a.moving = a.path.length > 0;
}

// ---- projection (2:1 isometric) ----
const TW = () => ZOOMS[IN.zoom];
const proj = (x, y, z) => [IN.cw / 2 + (x - IN.cam[0] - (y - IN.cam[1])) * TW() / 2, IN.ch * .55 + (x - IN.cam[0] + (y - IN.cam[1])) * TW() / 4 - (z || 0) * TW() * .55];
function unproj(sx, sy) { const a = (sx - IN.cw / 2) / (TW() / 2), b = (sy - IN.ch * .55) / (TW() / 4); return [IN.cam[0] + (a + b) / 2, IN.cam[1] + (b - a) / 2]; }
// Which tile (and furniture) did the player tap? Tall furniture is hit by tapping its body, not just its base.
function pickTile(sx, sy) {
  const [gx, gy] = unproj(sx, sy);
  for (let k = 2; k >= 1; k--) { const c = IN.cells[Math.floor(gy + k)] && IN.cells[Math.floor(gy + k)][Math.floor(gx + k)]; if (c && c.f && c.f.top > k * .6) return [Math.floor(gx + k), Math.floor(gy + k), c.f]; }
  const tx = Math.floor(gx), ty = Math.floor(gy), c = IN.cells[ty] && IN.cells[ty][tx];
  return [tx, ty, c && c.f ? c.f : null];
}

// ---- drawing ----
function fillPoly(ctx, p, fill) { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
function drawBox(ctx, x, y, z, w, d, h, c) {
  const P = proj;
  fillPoly(ctx, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], c);
  fillPoly(ctx, [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], shade(c, -.2));
  fillPoly(ctx, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], shade(c, .12));
}
// Walls are thin slabs (a fifth of a tile) drawn inside their grid cell. Outer walls sit on the outer edge of the cell.
const WT = .2;
function drawWall(ctx, x, y) {
  const s = IN, front = isVoid(s, x + 1, y) || isVoid(s, x, y + 1), me = s.me;
  const isW = (a, b) => { const c = s.cells[b] && s.cells[b][a]; return !!c && c.t === "wall"; };
  const ox = isVoid(s, x + 1, y) ? 1 - WT : isVoid(s, x - 1, y) ? 0 : .5 - WT / 2, oy = isVoid(s, x, y + 1) ? 1 - WT : isVoid(s, x, y - 1) ? 0 : .5 - WT / 2;
  const hor = isW(x - 1, y) || isW(x + 1, y), ver = isW(x, y - 1) || isW(x, y + 1);
  // walls on the camera side are cut low so you can see in; inner walls fade when you're behind them
  const h = front ? .55 : 2.3, near = Math.abs(x + .5 - me.x) + Math.abs(y + .5 - me.y) <= 3.4 && (x + y + 1) > (me.x + me.y) + .2, col = front ? "#d6c7ad" : "#e9e0cf";
  ctx.globalAlpha = !front && near ? .22 : 1;
  if (hor) { if (ox > 0) drawBox(ctx, x, y + oy, 0, ox, WT, h, col); if (ox + WT < 1) drawBox(ctx, x + ox + WT, y + oy, 0, 1 - ox - WT, WT, h, col); }
  if (ver) { if (oy > 0) drawBox(ctx, x + ox, y, 0, WT, oy, h, col); if (oy + WT < 1) drawBox(ctx, x + ox, y + oy + WT, 0, WT, 1 - oy - WT, h, col); }
  drawBox(ctx, x + ox, y + oy, 0, WT, WT, h, col);
  ctx.globalAlpha = 1;
}
// Wall cells show the floor of the room beside them, so thin walls don't leave dark gaps.
function wallFloor(s, x, y) { for (const [dx, dy] of DIRS) { const c = s.cells[y + dy] && s.cells[y + dy][x + dx]; if (c && c.t === "floor") return c.floor; } return null; }
let picImg = null, picSrc = "";
function myPic() { if (!G || !G.pic) return null; if (picSrc !== G.pic) { picSrc = G.pic; picImg = new Image(); picImg.src = G.pic; } return picImg.complete && picImg.naturalWidth ? picImg : null; }
function drawBubble(ctx, sx, sy, k, bubble) {
  const t = bubble.slice(0, 30), w = Math.min(190, t.length * 5 * k + 14), bx = Math.max(4, Math.min(IN.cw - w - 4, sx - w / 2)), by = sy - 62 * k;
  ctx.fillStyle = "#fff"; ctx.fillRect(bx, by, w, 20 * k); ctx.fillStyle = "#222"; ctx.font = (9.5 * k) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText(t, bx + w / 2, by + 14 * k);
}
// You are your profile picture: a circle that bobs along as it walks.
function drawAvatar(ctx, a, name, color, bubble, pic) {   // pic: another player's picture (or null); left out = your own
  const [sx, sy] = proj(a.x, a.y, 0), k = TW() / 56, r = 15 * k, bob = a.moving ? Math.abs(Math.sin(IN.phase * 10)) * 3 * k : 0, cy = sy - r - 4 * k - bob, img = pic === undefined ? myPic() : pic;
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(sx, sy, 10 * k, 3.6 * k, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(sx, cy, r, 0, 7); ctx.clip();
  if (img) ctx.drawImage(img, sx - r, cy - r, r * 2, r * 2); else { ctx.fillStyle = color; ctx.fillRect(sx - r, cy - r, r * 2, r * 2); ctx.textAlign = "center"; ctx.font = (r * 1.2) + "px sans-serif"; ctx.fillStyle = "#000"; ctx.fillText("😎", sx, cy + r * .42); }
  ctx.restore(); ctx.beginPath(); ctx.arc(sx, cy, r, 0, 7); ctx.lineWidth = 2.5 * k; ctx.strokeStyle = "#fff"; ctx.stroke();
  ctx.textAlign = "center"; ctx.font = (9 * k) + "px sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(name, sx, sy + 12 * k);
  if (bubble) drawBubble(ctx, sx, cy - r + 10 * k, k, bubble);
}
// The emoji that floats above two players who are hugging, kissing...
function drawGesture(ctx, f) {
  const [sx, sy] = proj(f.x, f.y, 0), k = TW() / 56, t = IN.phase, fade = Math.min(1, f.left * 2), pop = Math.min(1, (5 - f.left) * 5);
  const top = sy - 56 * k - 8 * k * (1 - pop) - Math.sin(t * 5) * 2.5 * k;
  ctx.save(); ctx.globalAlpha = fade; ctx.textAlign = "center";
  const sp = f.k === "hug" || f.k === "kiss" ? "❤️" : "✨";
  for (let i = 0; i < 3; i++) { const u = (t * .7 + i / 3) % 1; ctx.globalAlpha = fade * (1 - u); ctx.font = (11 * k) + "px sans-serif"; ctx.fillText(sp, sx + (i - 1) * 16 * k + Math.sin(t * 3 + i * 2) * 4 * k, top - 6 * k - u * 26 * k); }
  ctx.globalAlpha = fade; ctx.font = (30 * k * (.6 + .4 * pop)) + "px sans-serif"; ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 6 * k; ctx.fillText(f.e, sx, top);
  ctx.restore();
}
function drawLabel(ctx, f) {
  if (!f.lbl) return;
  const [sx, sy] = proj(f.x + f.w / 2, f.y + f.d / 2, f.top + .35), k = TW() / 56, w = f.lbl.length * 6 * k + 12;
  ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(sx - w / 2, sy - 12 * k, w, 16 * k); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = (10 * k) + "px sans-serif"; ctx.fillText(f.lbl, sx, sy);
}
function drawPerson(ctx, a, face, name, color, bubble) {
  if (a === IN.me) return drawAvatar(ctx, a, name, color, bubble);
  const [sx, sy] = proj(a.x, a.y, 0), k = TW() / 56, bob = a.moving ? Math.sin(IN.phase * 12) * 1.6 * k : 0;
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(sx, sy, 9 * k, 3.6 * k, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "#2b2b33"; ctx.lineWidth = 3 * k; ctx.beginPath();
  ctx.moveTo(sx - 3 * k, sy - 8 * k + bob); ctx.lineTo(sx - 3 * k, sy); ctx.moveTo(sx + 3 * k, sy - 8 * k - bob); ctx.lineTo(sx + 3 * k, sy); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(sx - 6 * k, sy - 22 * k + bob, 12 * k, 15 * k);
  ctx.textAlign = "center"; ctx.fillStyle = "#000"; ctx.font = (17 * k) + "px sans-serif"; ctx.fillText(face, sx, sy - 22 * k + bob);
  ctx.font = (9 * k) + "px sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(name, sx, sy + 12 * k);
  if (bubble) {
    const t = bubble.slice(0, 30), w = Math.min(190, t.length * 5 * k + 14), bx = Math.max(4, Math.min(IN.cw - w - 4, sx - w / 2)), by = sy - 62 * k;
    ctx.fillStyle = "#fff"; ctx.fillRect(bx, by, w, 20 * k); ctx.fillStyle = "#222"; ctx.font = (9.5 * k) + "px sans-serif"; ctx.fillText(t, bx + w / 2, by + 14 * k);
  }
}
function drawScene(ctx) {
  const s = IN, T = TW();
  ctx.globalAlpha = 1; ctx.fillStyle = "#14171f"; ctx.fillRect(0, 0, s.cw, s.ch);
  for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) {
    const c = s.cells[y][x]; if (c.t === "void") continue;
    const fl = c.t === "wall" ? wallFloor(s, x, y) : c.floor; if (!fl) continue;
    const p = [proj(x, y, 0), proj(x + 1, y, 0), proj(x + 1, y + 1, 0), proj(x, y + 1, 0)];
    if (p[2][1] < -T || p[0][1] > s.ch + T || p[3][0] < -T || p[1][0] > s.cw + T) continue;
    fillPoly(ctx, p, c.t === "door" ? "#6b4423" : FLOORS[fl][(x + y) % 2]);
  }
  const items = [];
  s.cells.forEach((r, y) => r.forEach((c, x) => { if (c.t === "wall") items.push({ k: x + y + 2, fn: () => drawWall(ctx, x, y) }); }));
  for (const f of s.furn) items.push({ k: f.x + f.w + f.y + f.d - .01, fn: () => { for (const b of f.boxes) drawBox(ctx, f.x + b[0], f.y + b[1], b[2], b[3], b[4], b[5], b[6]); drawLabel(ctx, f); } });
  const col = OUTFITS[G.home.outfit % OUTFITS.length];
  const gs = s.venue && typeof gestSpots === "function" ? gestSpots() : { pos: {}, fx: [] };   // people in a hug/kiss are drawn overlapping
  const mp = gs.pos[window.UID], mtxt = s.phase < s.sleepUntil ? "💤 zzz…" : s.phase < (s.sayUntil || 0) ? s.sayTxt : "";
  if (mp) { const m2 = { ...s.me, x: mp.x, y: mp.y, moving: false }; items.push({ k: m2.x + m2.y + 1, fn: () => drawAvatar(ctx, m2, "You", col, mtxt) }); }
  else items.push({ k: s.me.x + s.me.y + 1, fn: () => drawPerson(ctx, s.me, "😎", "You", col, mtxt) });
  for (const g0 of s.crowd || []) if (g0.ok) { const o = gs.pos[g0.uid], g = o ? { ...g0, x: o.x, y: o.y, moving: false } : g0; items.push({ k: g.x + g.y + 1, fn: () => drawAvatar(ctx, g, g.name, OUTFITS[g.outfit % OUTFITS.length], g.bub > 0 ? g.say : "", picOf(g.uid)) }); }   // everyone else is a floating circle with their profile picture too
  for (const g of s.guests) items.push({ k: g.x + g.y + 1, fn: () => drawPerson(ctx, g, g.face, g.name, "#9aa5b1", g.bub > 0 ? g.line : "") });
  items.sort((a, b) => a.k - b.k).forEach(i => i.fn());
  for (const f of gs.fx) drawGesture(ctx, f);
  const sky = skyState();
  if (sky !== "day") { ctx.fillStyle = sky === "night" ? "rgba(15,25,70,.32)" : "rgba(240,140,60,.12)"; ctx.fillRect(0, 0, s.cw, s.ch); }
}

// ---- guests (friends you invited) wander around inside ----
function syncGuests() {
  const s = IN; s.guests = s.guests.filter(g => G.visits.some(v => v.pid === g.pid));
  for (const v of G.visits) {
    let g = s.guests.find(x => x.pid === v.pid);
    if (!g) {
      const p = fbP(v.pid); if (!p) continue;
      const free = []; s.cells.forEach((r, y) => r.forEach((c, x) => { if (walkAt(s, x, y) && c.t === "floor") free.push([x, y, Math.abs(x - s.door[0]) + Math.abs(y - s.door[1])]); }));
      free.sort((a, b) => a[2] - b[2]); const t = free[Math.floor(Math.random() * Math.min(6, free.length))];
      g = { pid: v.pid, x: t[0] + .5, y: t[1] + .5, path: [], moving: false, face: p.face, name: p.n.split(" ")[0], wait: 2, line: "", bub: 0 }; s.guests.push(g);
    }
    if (g.line !== v.line) { g.line = v.line; g.bub = 6; }
  }
}
function wander(s, g) {
  const tx = Math.floor(g.x) + rnd(-4, 4), ty = Math.floor(g.y) + rnd(-3, 3);
  if (!walkAt(s, tx, ty)) return;
  const p = findPath(s, Math.floor(g.x), Math.floor(g.y), (x, y) => x === tx && y === ty); if (p && p.length <= 9) g.path = p;
}

// ---- using furniture ----
// Info messages in a home, the University and the Party House slide in from the left as a solid card, then slide away again.
let toastT = null;
function inSay(t) {
  if (IN) IN.msg = t;
  const m = document.getElementById("inMsg"); if (m) m.textContent = "";   // the plain line under the bar is only used by the map now
  const e = document.getElementById("inToast"); if (!e || !t) return;
  e.textContent = t; e.classList.remove("show"); void e.offsetWidth; e.classList.add("show");   // the reflow restarts the slide when a new message arrives
  clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("show"), Math.min(7000, 2600 + String(t).length * 45));
}
function inToastHide() { clearTimeout(toastT); const e = document.getElementById("inToast"); if (e) e.classList.remove("show"); }
function doAct(f) {
  const a = f.def.act, cd = G.home.cd, ready = k => (cd[k] || 0) <= G.t, set = (k, m) => { cd[k] = G.t + m; };
  const stat = (k, v) => { G.stats[k] = Math.max(0, Math.min(100, G.stats[k] + v)); };
  if (!a) return;
  if (IN && IN.house && !IN.house.mine && a !== "sofa" && a !== "tv") return inSay("That’s " + IN.house.hostName + "’s. Make yourself comfortable on the sofa.");
  if (a === "sleep") {
    if (!ready("sleep")) return inSay("😴 You’re not tired yet.");
    set("sleep", 720); stat("Health", 4); stat("Happiness", 2); IN.sleepUntil = IN.phase + 4; inSay("😴 You slept well. Health +4, Happiness +2.");
  } else if (a === "snack" || a === "cook") {
    const cost = a === "cook" ? 3 : 2;
    if (!ready(a)) return inSay("You’re not hungry right now.");
    if (isFrozen()) return inSay("🧊 Your account is frozen (" + frzLabel() + " left).");
    if (G.balance < cost) return inSay("You can’t afford groceries right now.");
    G.balance -= cost; tx(a === "cook" ? "Cooked a meal at home" : "Snack at home", -cost, "food"); set(a, 180); stat("Happiness", a === "cook" ? 3 : 2);
    inSay((a === "cook" ? "🍳 You cooked a meal. Happiness +3" : "🥪 Snack time. Happiness +2") + " (" + money(cost) + ")");
  } else if (a === "tv" || a === "sofa") {
    if (!ready(a)) return inSay("You’ve relaxed enough for now.");
    set(a, 60); stat("Happiness", 1); inSay(a === "tv" ? "📺 You watched some TV. Happiness +1." : "🛋️ You relaxed on the sofa. Happiness +1.");
  } else if (a === "shower") {
    if (!ready(a)) return inSay("You’re already fresh.");
    set(a, 360); stat("Health", 1); inSay("🚿 Fresh and clean. Health +1.");
  } else if (a === "toilet") inSay("🚽 Nature called.");
  else if (a === "outfit") { G.home.outfit = (G.home.outfit + 1) % OUTFITS.length; inSay("👕 You changed outfit."); }
  save();
}

// ---- input, loop, enter/exit ----
function inTap(sx, sy) {
  const s = IN, [tx, ty, f] = pickTile(sx, sy), me = s.me, mx = Math.floor(me.x), my = Math.floor(me.y);
  s.act = null; s.exit = false; s.gwant = null;
  if (s.venue && typeof VN !== "undefined" && VN) {
    if (VN.busy > 0) return;   // mid-hug: stay put
    const gp = gPick(sx, sy); if (gp) return gTapPlayer(gp);   // tapping another player offers a hug, kiss...
    if (typeof gHide === "function") gHide();
  }
  if (furnOn && furnTap(sx, sy)) return;
  if (f) {
    const near = (x, y) => walkAt(s, x, y) && DIRS.some(d => { const c = s.cells[y + d[1]] && s.cells[y + d[1]][x + d[0]]; return c && c.f === f; });
    const p = findPath(s, mx, my, near); if (p === null) return inSay("You can’t get to that.");
    me.path = p; s.act = f;
  } else {
    if (!walkAt(s, tx, ty)) return;
    const p = findPath(s, mx, my, (x, y) => x === tx && y === ty); if (p === null) return inSay("You can’t get there.");
    me.path = p; s.exit = s.cells[ty][tx].t === "door";
  }
}
function inClick(e) {
  if (!IN) return;
  const r = e.currentTarget.getBoundingClientRect();
  inTap((e.clientX - r.left) * IN.cw / r.width, (e.clientY - r.top) * IN.ch / r.height);
}
function inUpdate(dt) {
  const s = IN, me = s.me; s.phase += dt;
  stepMove(me, dt, 3.4);
  if (s.venue) venueTick(dt);
  if (!me.moving) {
    if (s.act) { const f = s.act; s.act = null; doAct(f); if (!IN) return; }
    else if (s.exit) { s.exit = false; exitHome(); return; }
  }
  if (!s.venue) syncGuests();
  for (const g of s.guests) { stepMove(g, dt, 1.6); g.bub = Math.max(0, g.bub - dt); if (!g.path.length) { g.wait -= dt; if (g.wait <= 0) { g.wait = 3 + Math.random() * 6; wander(s, g); } } }
  const k = Math.min(1, dt * 6); s.cam[0] += (me.x - s.cam[0]) * k; s.cam[1] += (me.y - s.cam[1]) * k;
  if ((s.hud = (s.hud + 1) % 20) === 0) { const e = document.getElementById("inHud"); if (e) e.textContent = s.venue ? venueHud() : fmt(G.t) + "\n❤️ " + G.stats.Health + " · 🙂 " + G.stats.Happiness + (G.visits.length ? " · 👥 " + G.visits.length : ""); }
}
function inLoop(ts) {
  if (!IN) return;
  if (!G) { exitHome(); return; }
  const dt = Math.min(.05, ((ts - IN.last) / 1000) || 0); IN.last = ts;
  inUpdate(dt); if (!IN) return;
  if (IN.ctx) drawScene(IN.ctx);
  IN.raf = requestAnimationFrame(inLoop);
}
function inResize() {
  const cv = document.getElementById("inCv"); if (!cv || !IN || !cv.getContext) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  IN.cw = r.width || 360; IN.ch = r.height || 420; cv.width = Math.round(IN.cw * dpr); cv.height = Math.round(IN.ch * dpr);
  IN.ctx = cv.getContext("2d"); IN.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function inZoom(d) { if (MP) { mapZoom(d); return; } if (IN) IN.zoom = Math.max(0, Math.min(ZOOMS.length - 1, IN.zoom + d)); }
function openInside(R) {
  IN = makeScene(INT.tierLayout[R.tier], R.prop ? R.prop.furn : null, layoutFor(R.tier, R.prop ? R.prop.seed : G.home.seed)); IN.prop = R.prop || null; furnOn = false;
  document.getElementById("inside").classList.remove("hidden");
  document.getElementById("inTitle").textContent = (R.prop && G.homeId !== R.prop.id ? "" : "Your home · ") + R.name;
  const fb0 = document.getElementById("inFurnBtn"); if (fb0) fb0.style.display = ""; venueUI(false);
  const ph0 = document.getElementById("inPhone"); if (ph0) ph0.classList.remove("hidden");   // your own home has the phone button too
  furnUI(); inResize(); syncGuests();
  inSay(R.prop && !R.prop.furn.length ? "It’s empty! Tap 🛋️ Furnish to buy furniture." : "Tap the floor to walk. Tap furniture to use it.");
  IN.raf = requestAnimationFrame(inLoop);
}
function enterHome() { openInside(residence()); }
function enterHouse(pid) {
  const p = G.props.find(x => x.id === pid); if (!p || !p.built) return;
  if (p.forSale) { plNote = "It’s on the player market. Take it off first."; render(); return; }
  if (G.tenants.some(t => t.pid === pid)) { plNote = "Tenants live there right now."; render(); return; }
  openInside({ tier: p.tier, prop: p, name: p.name });
}
function exitHome() {
  if (MP) { closeMap(); return; }
  if (!IN) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(IN.raf);
  const wasVenue = !!IN.venue; if (wasVenue) venueLeave();
  IN = null; furnOn = false; inToastHide(); document.getElementById("inside").classList.add("hidden"); document.body.classList.remove("vp");
  if (wasVenue) { openMap(); return; }   // leaving the Party House or University puts you back on the map
  render();
}
(() => {
  const cv = document.getElementById("inCv");
  if (cv && cv.addEventListener) cv.addEventListener("pointerdown", inClick);
  if (typeof window.addEventListener === "function") window.addEventListener("resize", inResize);
})();
