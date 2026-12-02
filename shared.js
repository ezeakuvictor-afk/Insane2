// SHARED WORLD. Everything in this file is worked out from the real-world clock and fixed seeds, never from Math.random(),
// so every player's phone computes exactly the same stock prices, market news, Glimpse feed, stories and classifieds.
// Nothing here needs the database. Posts and listings written BY players (real people) live in Firestore: see realworld.js.
const MIN = 60000, HIST_STEP = 3 * MIN, HIST_N = 40;
function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function r01(key) { let h = h32(String(key)); h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const rint = (key, a, b) => a + Math.floor(r01(key) * (b - a + 1));
const rpick = (key, arr) => arr[Math.floor(r01(key) * arr.length)];
function vnoise(key, x) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return (r01(key + ":" + i) * (1 - s) + r01(key + ":" + (i + 1)) * s) * 2 - 1; }

// ---- Market: price is a pure function of (symbol, real time) ----
function wprice(sym, base, vol, ms, eco) {
  const m = ms / MIN;
  const e = vnoise(sym + "a", m / 7) * .012 + vnoise(sym + "b", m / 45) * .03 + vnoise(sym + "c", m / 360) * .06 + vnoise(sym + "d", m / 2880) * .12 + vnoise(sym + "e", m / 20000) * .25;
  return base * Math.exp(e * vol + (eco ? (economy(ms).idx - .5) * 1.2 * eco : 0));   // stocks ride the economy; coins mostly follow hype
}
function sharedAssetDefs() {
  const d = STOCKS.map(([name, sym, emoji, p]) => ({ id: "s_" + sym, type: "stock", name, sym, emoji, base: p, vol: 1, eco: 1 }));
  for (const [name, sym, emoji] of COIN_POOL) d.push({ id: "c_" + sym, type: "coin", name, sym, emoji, base: rint(sym + "base", 200, 3000) / 1e6, vol: 3.2, eco: .15 });
  return d;
}
function sharedAsset(d, now) {
  const hist = []; for (let i = HIST_N - 1; i >= 0; i--) hist.push(wprice(d.sym, d.base, d.vol, now - i * HIST_STEP, d.eco));
  const a = { id: d.id, type: d.type, name: d.name, sym: d.sym, emoji: d.emoji, shared: true, price: hist[HIST_N - 1], hist };
  if (d.type === "coin") { a.owner = "npc"; a.hype = Math.max(0, Math.min(1, .5 + vnoise(d.sym + "h", now / MIN / 90) * .5)); }
  return a;
}
// Rebuilds the shared part of G.mkt. Coins a player launched themselves (owner "me") are kept as they are.
function syncMarket() {
  const now = Date.now();
  if (G.mktV !== 2) {   // one-time move from the old per-player market: carry holdings over by ticker
    const old = G.mkt || [], map = {};
    for (const a of old) if (a.owner !== "me") map[a.id] = (a.type === "stock" ? "s_" : "c_") + a.sym;
    const hold = {}, defs = {}; for (const d of sharedAssetDefs()) defs[d.id] = d;
    for (const [id, h] of Object.entries(G.hold || {})) {
      const nid = map[id] || id, t = hold[nid]; let q = h.q;
      const o = old.find(a => a.id === id), d = defs[nid];
      if (o && d && map[id]) { const oldPx = o.type === "coin" ? o.C / o.N : o.price, newPx = wprice(d.sym, d.base, d.vol, now, d.eco); if (oldPx > 0 && newPx > 0) q = h.q * oldPx / newPx; }   // keep what the holding is worth today
      if (t) { t.q += q; t.cost += h.cost; } else hold[nid] = { q, cost: h.cost };
    }
    G.hold = hold; G.mkt = old.filter(a => a.owner === "me"); G.mktV = 2;
    for (const k of Object.keys(G.hold)) if (!/^[sc]_/.test(k) && !G.mkt.some(a => a.id === k)) delete G.hold[k];
  }
  const mine = (G.mkt || []).filter(a => a.owner === "me");
  G.mkt = sharedAssetDefs().map(d => sharedAsset(d, now)).concat(mine);
}

// ---- Market news: one headline per real hour, same for everyone ----
function sharedNews() {
  const now = Date.now(), H = 3600e3, out = [], cur = Math.floor(now / H);
  const defs = sharedAssetDefs();
  for (let k = 0; k < 6; k++) {
    const slot = cur - k, created = slot * H + rint("nw" + slot, 60, 3500) * 1000; if (created > now) continue;
    let best = null, bp = 0, bs = -1;
    for (const d of defs) {
      const p = (wprice(d.sym, d.base, d.vol, created, d.eco) / wprice(d.sym, d.base, d.vol, created - H, d.eco) - 1) * 100, s = Math.abs(p) / (d.type === "coin" ? 12 : 2.5);
      if (s > bs) { best = d; bp = p; bs = s; }
    }
    const x = Math.abs(bp).toFixed(1), up = bp > 0, coin = best.type === "coin", n = coin ? "$" + best.sym : best.name + " (" + best.sym + ")", key = "nt" + slot;
    const T = coin ? (up ? [n + " pumps " + x + "% as the hype train rolls on", n + " rips " + x + "% higher as traders pile in"] : [n + " drops " + x + "% as holders cash out", n + " sinks " + x + "%. Is the party over?"])
      : (up ? [n + " climbs " + x + "% as investors cheer", n + " surges " + x + "% on strong buzz"] : [n + " slides " + x + "% on profit worries", n + " falls " + x + "% as sellers take control"]);
    const id = "nw" + slot, L = (G.ig && G.ig.liked) || {};
    out.push({ id, created, news: true, h: rpick(key, T), aid: best.id, likes: rint(id + "l", 0, 40) + (L[id] ? 1 : 0), liked: !!L[id], coms: [] });
  }
  return out;
}

// ---- Glimpse: NPC posts and stories are one deterministic post every 20 real minutes ----
const SLOT_POST = 20 * MIN;
function ambientLikes() { return 0; }   // no NPC audience: only real players like and comment
function ambientComs() { return []; }
function sharedPosts() { return []; }
function sharedStories() { return []; }

// Classifieds are real players only (see realworld.js).
function sharedAds() { return []; }
