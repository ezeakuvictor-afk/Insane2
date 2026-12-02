// ---- Random floor plans. The same seed always gives the same house, so a house you buy looks the same to its new owner. ----
// Each plan has an optional band of rooms along the top (bedrooms and bathrooms, each with a door gap into the hall) and an open
// living area below with the front door in the bottom wall. Furniture is placed along walls and checked so every tile is reachable.
const LAYOUT_PLANS = {
  room:    { beds: 0, baths: 0, W: [7, 8],   H: [6, 7],   open: true,  bed: true },
  studio:  { beds: 0, baths: 1, W: [9, 11],  H: [7, 8],   open: true,  bed: true },
  flat1:   { beds: 1, baths: 1, W: [11, 13], H: [8, 9],   open: true },
  flat2:   { beds: 2, baths: 1, W: [12, 14], H: [9, 10],  open: false },
  duplex:  { beds: 3, baths: 2, W: [15, 17], H: [10, 11], open: false },
  mansion: { beds: 4, baths: 2, W: [20, 22], H: [12, 13], open: false }
};
const LAYOUT_CACHE = new Map();
function rngSeed(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Returns { map, zones } for this tier and seed, or null (callers then use the old fixed plan).
function layoutFor(tier, seed) {
  if (!seed || !LAYOUT_PLANS[tier]) return null;
  const key = tier + ":" + seed;
  if (!LAYOUT_CACHE.has(key)) {
    const R = rngSeed(seed); let L = null;
    for (let i = 0; i < 60 && !L; i++) L = tryLayout(LAYOUT_PLANS[tier], R);
    if (LAYOUT_CACHE.size > 40) LAYOUT_CACHE.clear();
    LAYOUT_CACHE.set(key, L);
  }
  return LAYOUT_CACHE.get(key);
}

function tryLayout(P, R) {
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1)), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const F = INT.furniture;
  // --- rooms in the top band
  const rooms = [];
  for (let i = 0; i < P.beds; i++) rooms.push({ type: "bed", w: ri(3, 4) });
  for (let i = 0; i < P.baths; i++) rooms.push({ type: "bath", w: ri(2, 3) });
  shuffle(rooms);
  const hasBand = rooms.length > 0, bh = ri(3, 4), bandW = hasBand ? 1 + rooms.reduce((s, r) => s + r.w + 1, 0) : 0;
  const W = hasBand ? (P.open ? Math.max(ri(P.W[0], P.W[1]), bandW + 3) : bandW) : ri(P.W[0], P.W[1]);
  let H = ri(P.H[0], P.H[1]); if (hasBand) H = Math.max(H, bh + 2 + 4 + 1);
  const bx0 = hasBand && W > bandW && R() < .5 ? W - bandW : 0;
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (y === 0 || y === H - 1 || x === 0 || x === W - 1) ? "#" : "."));
  const inBand = (x, y) => hasBand && x >= bx0 && x < bx0 + bandW && y <= bh + 1;
  const reserved = new Set(), key = (x, y) => y * W + x, zones = [];
  if (hasBand) {
    for (let y = 0; y <= bh + 1; y++) for (let x = bx0; x < bx0 + bandW; x++) if (y === 0 || y === bh + 1 || x === bx0 || x === bx0 + bandW - 1) g[y][x] = "#"; else g[y][x] = ".";
    let x = bx0;
    for (const r of rooms) {
      r.x0 = x + 1; r.x1 = x + r.w; x += r.w + 1; for (let y = 0; y <= bh + 1; y++) g[y][x] = "#";
      const dx = r.x0 + Math.floor(R() * r.w); g[bh + 1][dx] = "."; r.door = dx;
      reserved.add(key(dx, bh)); reserved.add(key(dx, bh + 2));
      zones.push({ x: r.x0, y: 1, w: r.w, d: bh, floor: r.type === "bed" ? "carpet" : "tile" });
    }
    // the bottom wall of the band must not stop short of the right-hand wall when the band is right-aligned
  }
  // --- front door
  const fx = ri(2, W - 3); g[H - 1][fx] = "D"; reserved.add(key(fx, H - 2)); reserved.add(key(fx, H - 3));
  const start = [fx, H - 2];
  // --- furniture
  const occ = new Set(), placed = [];
  const isFloor = (x, y) => y >= 0 && y < H && x >= 0 && x < W && g[y][x] === ".";
  const touches = (ch, x, y) => { const d = F[ch]; for (let j = -1; j <= d.d; j++) for (let i = -1; i <= d.w; i++) { if (i >= 0 && i < d.w && j >= 0 && j < d.d) continue; const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= W || b >= H || g[b][a] === "#") return true; } return false; };
  const fits = (ch, x, y) => { const d = F[ch]; for (let j = 0; j < d.d; j++) for (let i = 0; i < d.w; i++) { if (!isFloor(x + i, y + j) || occ.has(key(x + i, y + j)) || reserved.has(key(x + i, y + j))) return false; } return true; };
  const put = (ch, x, y) => { const d = F[ch]; for (let j = 0; j < d.d; j++) for (let i = 0; i < d.w; i++) occ.add(key(x + i, y + j)); g[y][x] = ch; placed.push({ ch, x, y }); };
  // try to place one item inside a list of candidate anchor cells
  const putIn = (ch, cells, wall) => { for (const [x, y] of shuffle(cells.slice())) if (fits(ch, x, y) && (!wall || touches(ch, x, y))) { put(ch, x, y); return [x, y]; } return null; };
  const rect = (x0, y0, x1, y1) => { const c = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) c.push([x, y]); return c; };

  for (const r of rooms) {
    const cells = rect(r.x0, 1, r.x1, bh);
    if (r.type === "bed") {
      const bed = r.w >= 4 && R() < .5 ? "d" : "b";
      if (!putIn(bed, cells, true) || !putIn("w", cells, true)) return null;
      if (r.w >= 4 && R() < .4) putIn("p", cells, true);
    } else if (!putIn("z", cells, true) || !putIn("h", cells, true)) return null;
  }
  // public cells: everything that isn't inside a band room
  const pub = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (g[y][x] === "." && !inBand(x, y)) pub.push([x, y]);
  if (pub.length < 12) return null;
  if (P.bed) { if (!putIn(R() < .5 ? "d" : "b", pub, true) || !putIn("w", pub, true)) return null; }
  // kitchen cluster: fridge, cooker, counter side by side, tiled floor
  const fr = putIn("f", pub, true); if (!fr) return null;
  const near = shuffle(pub.filter(([x, y]) => Math.abs(x - fr[0]) + Math.abs(y - fr[1]) <= 2));
  const co = putIn("c", near, true) || putIn("c", pub, true); if (!co) return null;
  const ct = putIn("k", near, true) || putIn("k", pub, true); if (!ct) return null;
  const kx = [fr, co, ct].map(p => p[0]), ky = [fr, co, ct].map(p => p[1]);
  const zx = Math.max(1, Math.min(...kx) - 1), zy = Math.max(1, Math.min(...ky) - 1);
  zones.push({ x: zx, y: zy, w: Math.min(Math.max(...kx) - Math.min(...kx) + 3, W - 1 - zx), d: Math.min(Math.max(...ky) - Math.min(...ky) + 3, H - 1 - zy), floor: "tile" });
  if (!putIn("v", pub, true) || !putIn("s", pub, false)) return null;
  if (!P.open || R() < .6) putIn("e", pub, false);
  if (R() < .6) putIn("p", pub, true);
  // --- every free tile reachable from the front door, and every piece of furniture reachable
  const seen = new Set([key(start[0], start[1])]), q = [start];
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = q[i][0] + dx, b = q[i][1] + dy; if (isFloor(a, b) && !occ.has(key(a, b)) && !seen.has(key(a, b))) { seen.add(key(a, b)); q.push([a, b]); } }
  let free = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isFloor(x, y) && !occ.has(key(x, y))) free++;
  if (seen.size !== free) return null;
  for (const p of placed) { const d = F[p.ch]; let ok = false; for (let j = -1; j <= d.d && !ok; j++) for (let i = -1; i <= d.w && !ok; i++) { if (i >= 0 && i < d.w && j >= 0 && j < d.d) continue; if (i !== -1 && i !== d.w && j !== -1 && j !== d.d) continue; if (seen.has(key(p.x + i, p.y + j))) ok = true; } if (!ok) return null; }
  return { map: g.map(r => r.join("")), zones };
}
