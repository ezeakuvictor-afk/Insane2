// ---- Multiplayer: sell houses (to the bank or to other players), send money to real players,
// an inbox that pays you even while you're offline, and a rich list. ----
let wTab = "houses", wList = null, wTop = null, wNote = "", wBusy = false;
let sellOpen = null, sellPrice = "", sellNote = "", sellBusy = false;
let inboxAt = 0, inboxBusy = false, profAt = 0;

const online = () => !!(window.cloud && window.UID);
const houseValue = p => propCost(tierOf(p.tier), p.amen) * ((p.builder && p.builder.price) || 1);
const furnValue = p => (p.furn || []).reduce((s, f) => s + (INT.furniture[f.k] ? INT.furniture[f.k].price * .6 : 0), 0);
const quickPrice = p => houseValue(p) * .85 + furnValue(p);   // the bank pays 85% of the house plus 60% of the furniture
const askPrice = p => houseValue(p) + furnValue(p);           // what we suggest asking from players
const netWorth = () => G.balance + portfolio() + G.props.filter(p => p.built).reduce((s, p) => s + houseValue(p) + furnValue(p), 0);

function canSell(p) {
  if (!p.built) return "It’s still under construction.";
  if (p.forSale) return "It’s already listed for players.";
  if (G.homeId === p.id) return "You live there. Move out first.";
  if (G.tenants.some(t => t.pid === p.id)) return "Tenants live there. Serve a quick notice first.";
  return "";
}
// Remove a house from the player's list (and its rental ad, if any).
function dropProp(p) {
  if (p.listed) { G.listings = G.listings.filter(l => l.id !== p.listed); G.q = G.q.filter(e => !(e.k === "ad" && e.id === p.listed)); p.listed = false; }
  G.props = G.props.filter(x => x !== p);
}

// ---- Selling ----
function sellToggle(pid) {
  const p = G.props.find(x => x.id === pid); if (!p) return;
  sellOpen = sellOpen === pid ? null : pid; sellNote = "";
  if (sellOpen) sellPrice = String(Math.round(askPrice(p) * RATE));
  render();
}
function sellBank(pid) {
  const p = G.props.find(x => x.id === pid); if (!p) return;
  const why = canSell(p); if (why) { sellNote = why; render(); return; }
  const amt = quickPrice(p);
  if (!confirm("Sell " + p.name + " to the bank for " + money(amt) + "?")) return;
  const name = p.name; dropProp(p);
  G.balance += amt; tx("Sold " + name + " to the bank", amt, "property");
  mail("Property", "You sold your " + name + " to the bank for " + money(amt) + ". The furniture went with it.");
  sellOpen = null; sellNote = ""; save(); render();
}
async function sellList(pid) {
  const p = G.props.find(x => x.id === pid); if (!p || sellBusy) return;
  const why = canSell(p); if (why) { sellNote = why; render(); return; }
  if (!online()) { sellNote = "Multiplayer is offline. Check your connection."; render(); return; }
  const price = (parseFloat(sellPrice) || 0) / RATE;
  if (!(price > 0) || price > 4e7) { sellNote = "Enter a price."; render(); return; }
  sellBusy = true; sellNote = "Listing…"; render();
  try {
    const t = tierOf(p.tier), bname = p.builder ? p.builder.name : "You";
    const house = { tier: p.tier, amen: p.amen, builder: bname, seed: p.seed || null, furn: (p.furn || []).map(f => ({ k: f.k, x: f.x, y: f.y })) };
    const lid = await window.cloud.listHouse({ seller: window.UID, sellerName: String(G.name).slice(0, 24), price, tier: p.tier, tierName: t.name, amen: p.amen.slice(), builder: bname, furnCount: house.furn.length, name: p.name, pid: p.id, status: "open", house: JSON.stringify(house), createdAt: Date.now() });
    if (p.listed) { G.listings = G.listings.filter(l => l.id !== p.listed); G.q = G.q.filter(e => !(e.k === "ad" && e.id === p.listed)); p.listed = false; }
    p.forSale = { lid, price };
    mail("Property", "Your " + p.name + " is on the player market for " + money(price) + ". You’ll be paid when someone buys it, even if you’re offline.");
    sellOpen = null; sellNote = ""; wList = null; save(); cloudPush(true);
  } catch (e) { sellNote = "Couldn’t list it. Try again."; }
  sellBusy = false; render();
}
async function cancelSale(pid) {
  const p = G.props.find(x => x.id === pid); if (!p || !p.forSale || sellBusy) return;
  sellBusy = true;
  try {
    const r = await window.cloud.cancelListing(window.UID, p.forSale.lid);
    if (r === "sold") { sellNote = "Someone just bought it! Your money is on its way."; inboxAt = 0; }
    else { p.forSale = null; sellNote = ""; wList = null; save(); }
  } catch (e) { sellNote = "Couldn’t take it down. Try again."; }
  sellBusy = false; render();
}

// ---- Buying from other players ----
// A listing comes from another player's phone, so rebuild the house from known data only.
function cleanHouse(raw) {
  let h; try { h = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { return null; }
  if (!h || !tierOf(h.tier) || !INT.tierLayout[h.tier]) return null;
  const amen = (Array.isArray(h.amen) ? h.amen : []).filter((a, i, arr) => amenOf(a) && arr.indexOf(a) === i);
  const builder = PROP.builders.find(b => b.name === h.builder) || YOU;
  const seed = Number.isInteger(h.seed) && h.seed > 0 && h.seed < 2147483648 ? h.seed : null;
  const s = makeScene(INT.tierLayout[h.tier], [], layoutFor(h.tier, seed)), furn = [];
  for (const f of (Array.isArray(h.furn) ? h.furn : []).slice(0, 40)) {
    const def = f && INT.furniture[f.k];
    if (!def || !Number.isInteger(f.x) || !Number.isInteger(f.y) || furnBlock(s, def, f.x, f.y)) continue;
    addFurn(s, f.k, f.x, f.y); furn.push({ k: f.k, x: f.x, y: f.y });
  }
  return { tier: h.tier, amen, builder, furn, seed };
}
async function wRefresh() {
  if (!online()) { wNote = "Multiplayer is offline. Check your connection."; wList = []; render(); return; }
  wBusy = true; render();
  try { wList = await window.cloud.openHouses(); wNote = ""; } catch (e) { wNote = "Couldn’t load the market. Try again."; wList = wList || []; }
  wBusy = false; render();
}
async function wTopLoad() {
  if (!online()) { wNote = "Multiplayer is offline. Check your connection."; wTop = []; render(); return; }
  wBusy = true; render();
  try { wTop = await window.cloud.topPlayers(); wNote = ""; } catch (e) { wNote = "Couldn’t load the rich list. Try again."; wTop = wTop || []; }
  wBusy = false; render();
}
async function buyFromPlayer(lid) {
  const l = (wList || []).find(x => x.id === lid); if (!l || wBusy) return;
  if (isFrozen()) { wNote = "Your account is frozen (" + frzLabel() + " left)."; render(); return; }
  if (!(l.price <= G.balance)) { wNote = "You can’t afford that yet."; render(); return; }
  const h = cleanHouse(l.house); if (!h) { wNote = "That listing is broken."; render(); return; }
  wBusy = true; wNote = "Buying…"; render();
  try {
    const d = await window.cloud.buyHouse(window.UID, String(G.name).slice(0, 24), lid), got = cleanHouse(d.house) || h, t = tierOf(got.tier);
    const name = t.name + " #" + (G.props.length + 1);
    G.balance -= d.price; tx("Bought " + name + " from " + (d.sellerName || "a player"), -d.price, "property");
    G.props.push({ id: newId(), tier: got.tier, name, amen: got.amen, builder: got.builder, rent: propRent(t, got.amen) * got.builder.rent, readyAt: G.t, built: true, tenant: null, listed: false, forSale: null, furn: got.furn, seed: got.seed });
    mail("Property", "You bought a " + t.name + " from " + (d.sellerName || "a player") + ". Furniture included: " + got.furn.length + " item" + (got.furn.length === 1 ? "" : "s") + ".");
    wList = wList.filter(x => x.id !== lid); wNote = "✅ It’s yours. Find it in the Property app.";
    save(); cloudPush(true);
  } catch (e) { wNote = "Someone else got there first."; wList = wList.filter(x => x.id !== lid); }
  wBusy = false; render();
}

// ---- Money from other players, and payouts for houses sold ----
async function inboxPull() {
  if (inboxBusy) return; inboxBusy = true;
  try {
    const items = await window.cloud.pullInbox(window.UID); let ch = false;
    for (const it of items) {
      const amt = +it.amount, from = String(it.from || "A player").slice(0, 40); if (!(amt > 0)) continue;
      if (it.kind === "sale") {
        const p = G.props.find(x => x.forSale && x.forSale.lid === it.lid && x.id !== G.homeId); if (!p) continue;   // only pay for a house that is really listed
        const name = p.name; dropProp(p);
        G.balance += amt; tx("Sold " + name + " to " + from, amt, "property");
        mail("Property", "Your " + name + " sold to " + from + " for " + money(amt) + ".");
        window.cloud.deleteListing(it.lid).catch(() => {});
      } else {
        G.balance += amt; tx("Money from " + from, amt, "friends");
        mail("Bank", from + " sent you " + money(amt) + ".");
      }
      ch = true;
    }
    if (ch) { save(); cloudPush(true); render(); }
  } catch (e) { /* try again in a bit */ }
  inboxBusy = false;
}
// Called every second by the game loop; does its work every 15 seconds.
function worldTick() {
  if (!online() || !G) return;
  const now = Date.now();
  if (now - inboxAt > 15000) { inboxAt = now; inboxPull(); }
  if (G.claimed && now - profAt > 90000) { profAt = now; pubProfile().catch(() => {}); }
  if (appOpen === "world" && !wBusy && now - actAt > 30000) wActLoad();   // keep the player list fresh while it is open
  rentTick();
  realTick();
}
async function sendReal(acct, amt) {
  const r = xCache[acct];
  if (!r || !r.uid) xNote = "Account not found.";
  else if (r.uid === window.UID) xNote = "That’s your own account.";
  else if (!(amt > 0) || amt > 9e7) xNote = "Enter an amount.";
  else if (isFrozen()) xNote = "Your account is frozen (" + frzLabel() + " left).";
  else if (amt > G.balance) xNote = "You don’t have that much.";
  else if (!online()) xNote = "Multiplayer is offline. Check your connection.";
  else {
    xNote = "Sending…"; render();
    try {
      await window.cloud.sendMoney(window.UID, r.uid, amt, String(G.name).slice(0, 24));
      G.balance -= amt; tx("Sent to " + r.name, -amt, "friends");
      xNote = "✅ Sent " + money(amt) + " to " + r.name; xAcct = xAmt = ""; save(); cloudPush(true);
    } catch (e) { xNote = "Couldn’t send. Try again."; }
  }
  render();
}

// ---- World app ----
const ACTIVE_MS = 10 * 60000;   // "active" = seen playing in the last 10 minutes
let wAct = null, actAt = 0;
const tms = v => v && v.toMillis ? v.toMillis() : +v || 0;
let wRef = 0;
async function wActLoad() {
  if (wBusy) return; actAt = Date.now();
  if (!online()) { wNote = "Multiplayer is offline. Check your connection."; wAct = wAct || []; render(); return; }
  wBusy = true; render();
  try {
    const all = await window.cloud.recentPlayers();
    // "now" is the newest server timestamp (your own profile refreshes every 90 s), so nobody's phone clock matters
    wRef = Math.max(0, ...all.map(p => tms(p.updatedAt)));
    wAct = all.filter(p => tms(p.updatedAt) >= wRef - ACTIVE_MS); wNote = "";
  } catch (e) { wNote = "Couldn’t load the player list: " + rWhy(e) + "."; wAct = wAct || []; }
  wBusy = false; render();
}
function worldOpen() { wNote = ""; wAct = null; wActLoad(); }
function worldHTML() {
  const back = '<button class="back" onclick="openApp(null)">‹ Home</button>';
  const note = wNote ? `<div class="neg" style="margin:6px 0">${esc(wNote)}</div>` : "";
  const now = wRef, list = wAct || [];
  const ago = t => { const m = Math.max(0, Math.round((now - t) / 60000)); return m < 1 ? "just now" : m + " min ago"; };
  const rows = list.map(p => `<div class="row"><span>🟢 ${esc(p.name || "Player")}${p.handle ? ` <span class="mu">@${esc(p.handle)}</span>` : ""}${p.uid === window.UID ? " (you)" : ""}</span><span class="mu">${ago(tms(p.updatedAt))}</span></div>`).join("");
  return back + "<h2>World</h2>" + `<div class="msg"><span class="mu">Active players now</span><div class="big" style="font-size:28px">👥 ${wAct === null ? "…" : list.length}</div></div>`
    + `<button class="alt" style="width:100%" ${wBusy ? "disabled" : ""} onclick="wActLoad()">${wBusy ? "Loading…" : "↻ Refresh"}</button>${note}<div style="margin-top:8px">${rows || (wAct === null ? "" : '<div class="mu">Nobody else is active right now.</div>')}</div>`;
}
