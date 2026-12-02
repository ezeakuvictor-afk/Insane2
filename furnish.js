// ---- Furnishing: bought and self-built houses come empty. Buy furniture, place it, move it, sell it back. ----
let furnOn = false;
const TMPF = { def: { boxes: [] } };

function furnToggle() {
  if (!IN) return;
  if (!IN.prop) { inSay("Your family’s furniture stays as it is. Buy a house to furnish it yourself."); return; }
  furnOn = !furnOn; if (!furnOn) furnCancel(); IN.sel = null; IN.pick = null; furnUI(); inResize();
}
function furnUI() {
  const el = document.getElementById("inFurn"), btn = document.getElementById("inFurnBtn");
  if (btn) btn.textContent = furnOn ? "✔ Done" : "🛋️ Furnish";
  if (!el) return;
  el.classList.toggle("hidden", !furnOn);
  if (!furnOn || !IN) return;
  const s = IN;
  let top;
  if (s.sel) { const d = INT.furniture[s.sel]; top = `<b>${esc(d.name)}</b>: tap an empty floor tile to place it${s.moving ? " (moving)" : " (" + money(d.price) + ")"} <button class="alt" onclick="furnCancel()">Cancel</button>`; }
  else if (s.pick) { const d = s.pick.def; top = `<b>${esc(d.name)}</b> <button onclick="furnMove()">Move</button> <button class="alt" onclick="furnSell()">Sell back ${money(d.price * .6)}</button> <button class="alt" onclick="furnCancel()">Cancel</button>`; }
  else top = "Pick something to buy. Tap furniture in the room to move it or sell it back.";
  el.innerHTML = `<div class="mu" style="margin-bottom:6px">${top}</div><div class="fgrid">${Object.entries(INT.furniture).map(([k, d]) => `<button class="alt" ${G.balance < d.price ? "disabled" : ""} onclick="furnPick('${k}')"><b>${esc(d.name)}</b><br><span class="mu">${d.w}×${d.d} · ${money(d.price)}</span></button>`).join("")}</div>`;
}
function furnPick(k) { if (!IN || !furnOn) return; furnCancel(); IN.sel = k; IN.moving = false; IN.pick = null; furnUI(); inSay("Tap an empty floor tile to place the " + INT.furniture[k].name + "."); }
function furnCancel() {
  const s = IN; if (!s) return;
  if (s.moving && s.moveFrom) { const m = s.moveFrom; addFurn(s, m.k, m.x, m.y); s.prop.furn.push({ k: m.k, x: m.x, y: m.y }); }
  s.sel = null; s.pick = null; s.moving = false; s.moveFrom = null; furnUI();
}

function addFurn(s, k, x, y) {
  const def = INT.furniture[k], f = mkFurn(def, x, y, k); s.furn.push(f);
  for (let j = 0; j < def.d; j++) for (let i = 0; i < def.w; i++) s.cells[y + j][x + i].f = f;
  return f;
}
function removeFurn(s, f) {
  s.furn = s.furn.filter(z => z !== f);
  for (let j = 0; j < f.d; j++) for (let i = 0; i < f.w; i++) s.cells[f.y + j][f.x + i].f = null;
  if (s.prop) s.prop.furn = s.prop.furn.filter(it => !(it.k === f.k && it.x === f.x && it.y === f.y));
}
// how many floor tiles can still be reached from the front door
function reachCount(s) {
  const st = s.start; if (!walkAt(s, st[0], st[1])) return 0;
  const seen = new Set([st[1] * s.W + st[0]]), q = [st];
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of DIRS) { const nx = q[i][0] + dx, ny = q[i][1] + dy, k = ny * s.W + nx; if (walkAt(s, nx, ny) && !seen.has(k)) { seen.add(k); q.push([nx, ny]); } }
  return seen.size;
}
// Why can't this go here? Returns "" when it can.
function furnBlock(s, def, x, y) {
  const tiles = []; for (let j = 0; j < def.d; j++) for (let i = 0; i < def.w; i++) tiles.push([x + i, y + j]);
  for (const [tx, ty] of tiles) { const c = s.cells[ty] && s.cells[ty][tx]; if (!c || c.t !== "floor" || c.f) return "That doesn’t fit there."; }
  if ([s.me, ...s.guests].some(b => tiles.some(t => t[0] === Math.floor(b.x) && t[1] === Math.floor(b.y)))) return "Someone is standing there.";
  const before = reachCount(s);
  tiles.forEach(t => { s.cells[t[1]][t[0]].f = TMPF; });
  const after = reachCount(s);
  tiles.forEach(t => { s.cells[t[1]][t[0]].f = null; });
  return after < before - tiles.length ? "That would block the way." : "";
}
function furnPlace(x, y) {
  const s = IN, k = s.sel, def = INT.furniture[k], why = furnBlock(s, def, x, y);
  if (why) { inSay(why); return false; }
  if (!s.moving) {
    if (isFrozen()) { inSay("🧊 Your account is frozen (" + frzLabel() + " left)."); return false; }
    if (G.balance < def.price) { inSay("You can’t afford that."); return false; }
    G.balance -= def.price; tx("Furniture: " + def.name, -def.price, "furniture");
  }
  s.prop.furn.push({ k, x, y }); addFurn(s, k, x, y);
  s.sel = null; s.moving = false; s.moveFrom = null; furnUI(); inSay(def.name + " placed."); save(); return true;
}
function furnMove() {
  const s = IN, f = s && s.pick; if (!f) return;
  s.moveFrom = { k: f.k, x: f.x, y: f.y }; removeFurn(s, f); s.sel = f.k; s.moving = true; s.pick = null; furnUI(); inSay("Tap where to put the " + f.def.name + ".");
}
function furnSell() {
  const s = IN, f = s && s.pick; if (!f) return;
  const back = f.def.price * .6; G.balance += back; tx("Sold back: " + f.def.name, back, "furniture");
  removeFurn(s, f); s.pick = null; furnUI(); inSay("Sold back for " + money(back) + "."); save();
}
// While furnishing: tapping a free tile places the chosen item; tapping furniture selects it. Returns true if the tap was used.
function furnTap(sx, sy) {
  const s = IN, [tx, ty, f] = pickTile(sx, sy);
  if (s.sel) { if (f) { inSay("Pick an empty floor tile."); return true; } furnPlace(tx, ty); return true; }
  if (f && s.prop) { s.pick = f; furnUI(); inSay(f.def.name + " selected."); return true; }
  return false;
}
