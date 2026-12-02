// Market: NPC stocks follow a random walk; meme coins use a constant-product pool, so big trades move the price.
let mkFilter = "all", mkSel = null, mkForm = false, cName = "", cSym = "", cEmoji = "🐸", cSeed = String(Math.round(50 * RATE)), cErr = "";
const px = a => a.type === "coin" && !a.shared ? a.C / a.N : a.price;
const fp = p => { const v = p * RATE; return "₦" + (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 1 ? v.toFixed(2) : v.toPrecision(3)); };
const chg = a => (px(a) / a.hist[0] - 1) * 100;
function histFor(p) { const h = []; for (let i = 0; i < 30; i++) { h.unshift(p); p *= 1 + (Math.random() - .5) * .04; } return h; }
function newCoin(name, sym, emoji, seed, owner) {
  const a = { id: newId(), type: "coin", name, sym, emoji, C: seed, N: 1e6, k: seed * 1e6, hype: owner === "me" ? .4 : rnd(20, 70) / 100, owner, born: G ? G.t : 0, shillAt: 0 };
  a.hist = histFor(px(a)); return a;
}
function makeMarket() {
  const m = STOCKS.map(([name, sym, emoji, p]) => ({ id: newId(), type: "stock", name, sym, emoji, price: p, drift: .0003, vol: .006, hist: histFor(p) }));
  for (const c of COIN_POOL.slice().sort(() => Math.random() - .5).slice(0, 3)) m.push(newCoin(c[0], c[1], c[2], rnd(200, 3000), "npc"));
  return m;
}
function stepMarket() {
  syncMarket();   // stocks and NPC coins are the same for every player: see shared.js
  for (const a of G.mkt) {   // only coins a player launched run their own little simulation
    if (a.owner !== "me") continue;
    const base = a.rugged ? .02 : Math.min(.9, .3 + G.ig.followers / 400);
    a.hype = Math.max(0, Math.min(1, a.hype + (base - a.hype) * .05 + (Math.random() - .5) * .12));
    const flow = (a.hype - .5 + (Math.random() - .5) * .3) * a.C * .03;
    if (flow > 0) { a.C += flow; a.N = a.k / a.C; } else { const q = -flow / (a.C / a.N); a.N += q; a.C = a.k / a.N; }
    a.hist.push(px(a)); if (a.hist.length > 40) a.hist.shift();
  }
}
function trade(id, side, v) {
  const a = G.mkt.find(x => x.id === id); if (!a || isFrozen()) return;
  const h = G.hold[id] = G.hold[id] || { q: 0, cost: 0 };
  if (side === "buy") {
    if (G.balance < v) return;
    let q; if (a.type === "coin" && !a.shared) { a.C += v; const n2 = a.k / a.C; q = a.N - n2; a.N = n2; } else q = v / a.price;
    G.balance -= v; h.q += q; h.cost += v; tx("Bought " + a.sym, -v, a.type === "coin" ? "coins" : "market");
  } else {
    const q = h.q * v; if (q <= 0) return; let got;
    if (a.type === "coin" && !a.shared) { a.N += q; const c2 = a.k / a.N; got = a.C - c2; a.C = c2; } else got = q * a.price;
    G.balance += got; h.cost *= (1 - v); h.q -= q; tx("Sold " + a.sym, got, a.type === "coin" ? "coins" : "market");
    if (h.q < 1e-9) delete G.hold[id];
  }
  if (!a.shared) { a.hist.push(px(a)); if (a.hist.length > 40) a.hist.shift(); }
  save(); render();
}
function createCoin() {
  const name = cName.trim(), sym = cSym.trim().toUpperCase(), seed = Math.round((+cSeed / RATE) * 100) / 100;
  cErr = isFrozen() ? "Your account is frozen (" + frzLabel() + " left)." : !name ? "Give your coin a name." : !/^[A-Z]{2,5}$/.test(sym) ? "Ticker must be 2 to 5 letters." : G.mkt.some(a => a.sym === sym) ? "That ticker is taken." : !(seed >= 49.99) ? "Seed must be at least " + money(50) + "." : seed > G.balance ? "You don’t have that much money." : "";
  if (cErr) { render(); return; }
  const a = newCoin(name, sym, cEmoji, seed, "me"); G.mkt.push(a); G.hold[a.id] = { q: 200000, cost: 0 };
  G.balance -= seed; tx("Launched $" + sym, -seed, "coins"); newsPost(G.name + " launches $" + sym + ", a new meme coin", a.id);
  cName = cSym = ""; cSeed = String(Math.round(50 * RATE)); mkForm = false; mkSel = a.id; save(); render(); toTop();
}
function shill(id) {
  const a = G.mkt.find(x => x.id === id); if (!a || G.t < a.shillAt) return;
  a.hype = Math.min(1, a.hype + .25); a.shillAt = G.t + 60;
  const p = { id: newId(), created: Date.now(), pic: a.emoji, g: GRAD[0], cap: "$" + a.sym + " to the moon! Get in early 🚀", likes: 0, coms: [] };
  G.ig.posts.unshift(p); pubPost(p); const k = G.stats.Looks + G.stats.Charisma;
  for (let j = 0; j < 3; j++) G.q.push({ at: G.t + rnd(5, 90), k: "ig", id: p.id, l: rnd(1, Math.max(2, Math.round(k / 6))), f: rnd(0, 2), c: null });
  save(); render();
}
function spark(h, big) {
  const mn = Math.min(...h), mx = Math.max(...h), r = (mx - mn) || 1;
  const pts = h.map((v, i) => (i * 100 / (h.length - 1)).toFixed(1) + "," + (28 - (v - mn) / r * 26).toFixed(1)).join(" ");
  return `<svg class="spark ${big ? "big" : ""}" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${h[h.length - 1] >= h[0] ? "var(--good)" : "var(--bad)"}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function detailHTML() {
  const a = G.mkt.find(x => x.id === mkSel); if (!a) { mkSel = null; return marketHTML(); }
  const h = G.hold[a.id], c = chg(a), val = h ? h.q * px(a) : 0, pl = h ? val - h.cost : 0;
  return '<button class="back" onclick="mkSel=null;render();toTop()">‹ Market</button>' + `<h1 style="font-size:20px;margin:0">${a.emoji} ${esc(a.name)} <span class="mu">${a.sym}</span></h1>
    <div class="big">${fp(px(a))}</div><div class="${c >= 0 ? "pos" : "neg"}">${c >= 0 ? "+" : ""}${c.toFixed(1)}% recently</div>${spark(a.hist, true)}${frzBanner()}
    ${a.type === "coin" && !a.shared ? `<div class="mu">Pool liquidity ${money(a.C)} · hype ${Math.round(a.hype * 100)}%${a.rugged ? " · RUGGED 💀" : ""}</div>` : ""}
    <div class="msg"><div class="row"><span>You hold</span><b>${h ? h.q.toLocaleString("en-US", { maximumFractionDigits: 2 }) : 0}</b></div><div class="row"><span>Value</span><b>${money(val)}</b></div><div class="row"><span>Profit/loss</span><b class="${pl >= 0 ? "pos" : "neg"}">${money(pl)}</b></div></div>
    <h2>Buy</h2><div class="chips">${[10, 50, 100, 500].map(x => `<button ${G.balance < x ? "disabled" : ""} onclick="trade('${a.id}','buy',${x})">${money(x)}</button>`).join("")}</div>
    <h2>Sell</h2><div class="chips">${[[.25, "25%"], [.5, "50%"], [1, "All"]].map(([f, l]) => `<button class="alt" ${h ? "" : "disabled"} onclick="trade('${a.id}','sell',${f})">${l}</button>`).join("")}</div>
    ${a.owner === "me" ? `<button style="width:100%" onclick="shill('${a.id}')" ${G.t < a.shillAt ? "disabled" : ""}>📣 Shill on Glimpse</button><div class="mu">Posts about your coin on Glimpse and boosts hype. Once an hour.</div>` : ""}`;
}
function formHTML() {
  return '<button class="back" onclick="mkForm=false;render()">‹ Market</button>' + `<h2>Create a meme coin</h2><div class="msg">
    <input placeholder="Coin name (e.g. Moon Cat)" value="${esc(cName)}" oninput="cName=this.value">
    <input style="margin-top:6px" placeholder="Ticker (2-5 letters)" maxlength="5" value="${esc(cSym)}" oninput="cSym=this.value">
    <div class="chips">${COIN_EMOJI.map(e => `<button class="${e === cEmoji ? "" : "alt"}" onclick="cEmoji='${e}';render()">${e}</button>`).join("")}</div>
    <input type="number" placeholder="Seed amount in ₦ (min ${money(50)})" value="${esc(cSeed)}" oninput="cSeed=this.value">
    <div class="mu" style="margin:6px 0">Your seed money backs the coin and you keep 20% of the supply. Dump it and the price crashes. Hype from your Glimpse followers draws buyers.</div>
    ${cErr ? `<div class="neg">${esc(cErr)}</div>` : ""}<button style="width:100%;margin-top:6px" onclick="createCoin()">Launch coin</button></div>`;
}
function marketHTML() {
  if (mkSel) return detailHTML();
  if (mkForm) return formHTML();
  const val = Object.entries(G.hold).reduce((s, [id, h]) => { const a = G.mkt.find(x => x.id === id); return s + (a ? h.q * px(a) : 0); }, 0);
  const chips = [["all", "All"], ["stock", "Stocks"], ["coin", "Coins"]].map(([k, l]) => `<button class="${mkFilter === k ? "" : "alt"}" onclick="mkFilter='${k}';render()">${l}</button>`).join("");
  const rows = G.mkt.filter(a => mkFilter === "all" || a.type === mkFilter).map(a => { const c = chg(a); return `<button class="msg thr" onclick="mkSel='${a.id}';render();toTop()"><span>${a.emoji} <b>${a.sym}</b>${a.owner === "me" ? " ⭐" : ""}${a.rugged ? " 💀" : ""}<br><span class="mu">${esc(a.name)}</span></span>${spark(a.hist)}<span style="text-align:right"><b>${fp(px(a))}</b><br><span class="${c >= 0 ? "pos" : "neg"}">${c >= 0 ? "+" : ""}${c.toFixed(1)}%</span></span></button>`; }).join("");
  return '<button class="back" onclick="openApp(null)">‹ Home</button>' + `<h2>Market</h2><div class="msg"><span class="mu">Your investments</span><div class="big" style="font-size:24px">${money(val)}</div></div><div class="chips">${chips}</div><button style="width:100%" onclick="mkForm=true;cErr='';render()">🪙 Create a meme coin</button><div style="margin-top:8px">${rows}</div>`;
}
