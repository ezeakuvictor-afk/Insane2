// ---- Property: build houses, list them for rent, serve quick notices ----
// Size is shown as text: bedrooms and bathrooms as emoji, floor area in m², plus a size bar.
let pTier = 2, pAmen = [], pNote = "", sNote = "";
const YOU = { name: "You", tag: "Self-built", price: 1, rent: 1, repair: 1 };
const tierOf = id => PROP.tiers.find(t => t.id === id);
const amenOf = id => PROP.amenities.find(a => a.id === id);
const propCost = (t, am) => t.cost * (1 + am.reduce((s, id) => s + amenOf(id).cost, 0));
const propRent = (t, am) => t.rent * (1 + am.reduce((s, id) => s + amenOf(id).rent, 0));
const specText = t => "🛏️".repeat(t.beds) + (t.baths ? " " + "🚿".repeat(t.baths) : "") + " · " + t.sqm + " m²";
function propFix() { G.props = G.props || []; G.props.forEach(p => { if (!p.builder) p.builder = YOU; if (!p.furn) p.furn = []; if (p.forSale === undefined) p.forSale = null; }); }
function pTierSet(i) { pTier = i; pNote = ""; render(); }
function pAmenToggle(id) { pAmen = pAmen.includes(id) ? pAmen.filter(x => x !== id) : [...pAmen, id]; render(); }

function propBuild() {
  const t = PROP.tiers[pTier], cost = propCost(t, pAmen); pNote = "";
  if (isFrozen()) { pNote = "Your account is frozen (" + frzLabel() + " left)."; render(); return; }
  if (cost > G.balance) { pNote = "You can’t afford this yet."; render(); return; }
  G.balance -= cost;
  const name = t.name + " #" + (G.props.length + 1);
  tx("Built " + name, -cost, "property");
  G.props.push({ id: newId(), tier: t.id, name, amen: pAmen.slice(), rent: propRent(t, pAmen), readyAt: G.t + t.hours * 60, built: false, tenant: null, listed: false, forSale: null, builder: YOU, furn: [], seed: rnd(1, 2e9) });
  pAmen = []; save(); render();
}
function propTick() {
  let ch = false;
  for (const p of G.props) if (!p.built && G.t >= p.readyAt) { p.built = true; ch = true; mail("Property", "Your " + p.name + " is finished and ready for tenants. List it for rent from the Property app."); }
  return ch;
}
// Occupied houses sometimes need repairs.
function propDaily() {
  if (G.sale && Math.random() < .5) G.sale[rnd(0, G.sale.length - 1)] = newListing();
  for (const p of G.props) if (p.tenant && Math.random() < PROP.repairChance * (p.builder ? p.builder.repair : 1)) {
    const c = tierOf(p.tier).cost * (0.01 + Math.random() * 0.02);
    G.balance -= c; tx("Repairs: " + p.name, -c, "property");
    mail("Property", "A repair was needed at your " + p.name + ". It cost " + money(c) + ".");
  }
}
function listProp(id) {
  const p = G.props.find(x => x.id === id); if (!p || !p.built || p.tenant || p.listed || p.forSale || G.homeId === p.id) return;
  const am = p.amen.map(a => amenOf(a).name);
  const l = { id: newId(), type: "rent", title: p.name + " for rent", price: String(p.rent), desc: specText(tierOf(p.tier)) + (am.length ? " · " + am.join(", ") : ""), by: G.name, mine: true, pid: p.id };
  G.listings.unshift(l); p.listed = l.id; pubListing(l);   // real players see it in Classifieds
  save(); render();
}
function unlistProp(id) {
  const p = G.props.find(x => x.id === id); if (!p) return;
  if (p.listed) delAd(p.listed); else { p.listed = false; save(); render(); }
}
// A quick notice: the tenant leaves tonight after paying the day's rent, and it shows up on Glimpse.
function giveNotice(pid) {
  const p = G.props.find(x => x.id === pid), tn = G.tenants.find(x => x.pid === pid); if (!p || !tn || tn.notice) return;
  tn.notice = true;
  eventPost("📜", "Quick notice served", G.name + " served " + tn.name + " a quick notice to vacate the " + p.name + ".");
  mail(tn.name, "Understood. I’ll be out by tonight, but this is very short notice.");
  save(); render();
}
function propVacate(tn) { const p = G.props.find(x => x.id === tn.pid); if (p) { p.tenant = null; p.listed = false; } }

function propHTML() {
  const t = PROP.tiers[pTier], cost = propCost(t, pAmen), rent = propRent(t, pAmen), can = cost <= G.balance;
  const list = G.props.map(p => {
    const tt = tierOf(p.tier), tn = G.tenants.find(x => x.pid === p.id);
    const am = p.amen.length ? " · " + p.amen.map(a => amenOf(a).name).join(", ") : "";
    let status, btn = "";
    if (!p.built) status = `🏗️ Under construction · ready in about ${Math.max(1, Math.ceil((p.readyAt - G.t) / 60))} min`;
    else if (G.homeId === p.id) { status = "🏠 Your home. Rent: ₦0. Electricity about " + money(elecDay()) + "/day."; btn = `<button onclick="enterHouse('${p.id}')">🛋️ Go inside</button> <button class="alt" onclick="moveToFamily()">Move back to family home</button>`; }
    else if (p.forSale) { status = `🏷️ On the player market for ${money(p.forSale.price)}. You’ll be paid when it sells.`; btn = `<button class="alt" onclick="cancelSale('${p.id}')">Take it off the market</button>`; }
    else if (tn) { status = `✅ Occupied by ${esc(tn.name)} · ${money(tn.rent)}/day${tn.notice ? " · ⚠️ notice served, leaving tonight" : ""}`; btn = tn.notice ? "" : `<button class="alt" onclick="giveNotice('${p.id}')">📜 Quick notice</button>`; }
    else if (p.listed) { status = "📢 Listed in Classifieds, waiting for offers"; btn = `<button class="alt" onclick="unlistProp('${p.id}')">Take down listing</button> <button class="alt" onclick="sellToggle('${p.id}')">💰 Sell</button>`; }
    else { status = "🔑 Vacant"; btn = `<button onclick="enterHouse('${p.id}')">🛋️ Furnish</button> <button onclick="moveIn('${p.id}')">🏠 Move in</button> <button class="alt" onclick="listProp('${p.id}')">List for rent (${money(p.rent)}/day)</button> <button class="alt" onclick="sellToggle('${p.id}')">💰 Sell</button>`; }
    return `<div class="msg"><b>${esc(p.name)}</b><div class="mu">${specText(tt)}${esc(am)}</div><div class="mu">Built by ${esc(p.builder ? p.builder.name : "You")} · 🛋️ ${(p.furn || []).length} furniture</div><div style="margin:4px 0">${status}</div>${btn}${sellOpen === p.id ? sellPanel(p) : ""}</div>`;
  }).join("") || '<div class="mu">You don’t own any property yet.</div>';
  const tiers = PROP.tiers.map((x, i) => `<button class="${i === pTier ? "" : "alt"} lk" onclick="pTierSet(${i})">${esc(x.name)}</button>`).join("");
  const ams = PROP.amenities.map(a => `<button class="${pAmen.includes(a.id) ? "" : "alt"} lk" onclick="pAmenToggle('${a.id}')">${esc(a.name)}</button>`).join("");
  return '<button class="back" onclick="openApp(null)">‹ Home</button><h2>Property</h2>' + frzBanner() + rentedHTML()
    + `<h2>Your properties</h2>${list}${sellNote && !sellOpen ? `<div class="neg">${esc(sellNote)}</div>` : ""}${saleHTML()}<h2 style="margin-top:14px">Build new</h2><div class="chips">${tiers}</div>
    <div class="msg"><b>${esc(t.name)}</b><div style="font-size:20px;margin:4px 0">${specText(t)}</div>
      <div class="bar" style="max-width:100%"><i style="width:${Math.max(4, t.sqm / 4.2)}%"></i></div>
      <div class="mu" style="margin:4px 0">${t.sqm} m² · builds in about ${t.hours} min</div>
      <div class="chips">${ams}</div>
      <div class="row"><span>Cost</span><b>${money(cost)}</b></div>
      <div class="row"><span>Rent</span><b class="pos">${money(rent)}/day</b></div>
      <div class="row"><span class="mu">Pays for itself in</span><span class="mu">about ${Math.round(cost / rent)} days</span></div>
      <button style="width:100%;margin-top:8px" ${can ? "" : "disabled"} onclick="propBuild()">${can ? "Start building" : "Needs " + money(cost)}</button>${pNote ? `<div class="neg">${esc(pNote)}</div>` : ""}</div>`;
}

function sellPanel(p) {
  const on = online();
  return `<div class="msg" style="margin-top:8px"><div class="row"><span>Quick sale to the bank</span><b>${money(quickPrice(p))}</b></div><div class="mu">The bank pays 85% of the house value plus 60% of your furniture, right now.</div><button style="width:100%;margin:6px 0" onclick="sellBank('${p.id}')">Sell to the bank</button>
    <div class="row" style="margin-top:6px"><span>Sell to a player</span><span class="mu">worth about ${money(askPrice(p))}</span></div><input id="sprice" type="number" min="1" placeholder="Your price (₦)" value="${esc(sellPrice)}" oninput="sellPrice=this.value">
    <button class="alt" style="width:100%;margin-top:6px" ${on ? "" : "disabled"} onclick="sellList('${p.id}')">${on ? "List for players" : "Multiplayer offline"}</button>${sellNote ? `<div class="${sellNote === "Listing…" ? "mu" : "neg"}">${esc(sellNote)}</div>` : ""}</div>`;
}

// ---- Buying houses. Prices depend on who built them; every house is sold empty. ----
function newListing(t) {
  t = t || pick(PROP.tiers); const b = pick(PROP.builders);
  const am = PROP.amenities.slice().sort(() => Math.random() - .5).slice(0, rnd(0, 2)).map(a => a.id);
  return { id: newId(), seed: rnd(1, 2e9), tier: t.id, amen: am, builder: b, price: Math.round(propCost(t, am) * b.price * (0.94 + Math.random() * .14)) };
}
function saleFix() { if (!G.sale) G.sale = [...PROP.tiers.map(t => newListing(t)), newListing(), newListing()]; }
function residence() {
  const p = G.homeId && G.props.find(x => x.id === G.homeId);
  if (p) return { tier: p.tier, amen: p.amen, prop: p, name: p.name };
  const c = cls(); return { tier: c.home, amen: c.homeAmen || [], prop: null, name: tierOf(c.home).name };
}
function buyHouse(id) {
  const l = G.sale.find(x => x.id === id); if (!l) return; sNote = "";
  if (isFrozen()) { sNote = "Your account is frozen (" + frzLabel() + " left)."; render(); return; }
  if (l.price > G.balance) { sNote = "You can’t afford that yet."; render(); return; }
  const t = tierOf(l.tier), name = t.name + " #" + (G.props.length + 1);
  G.balance -= l.price; tx("Bought " + name + " (built by " + l.builder.name + ")", -l.price, "property");
  G.props.push({ id: newId(), tier: l.tier, name, amen: l.amen.slice(), builder: l.builder, rent: propRent(t, l.amen) * l.builder.rent, readyAt: G.t, built: true, tenant: null, listed: false, forSale: null, furn: [], seed: l.seed || rnd(1, 2e9) });
  G.sale = G.sale.filter(x => x.id !== id);
  mail("Property", "You bought a " + t.name + " built by " + l.builder.name + ". It’s empty, so you’ll need to furnish it yourself.");
  save(); render();
}
function moveIn(id) {
  const p = G.props.find(x => x.id === id); if (!p || !p.built || p.tenant || p.forSale) return;
  if (p.listed) { G.listings = G.listings.filter(l => l.id !== p.listed); p.listed = false; }
  G.homeId = id; mail("Property", "You moved into your " + p.name + ". You no longer pay rent."); save(); render();
}
function moveToFamily() { G.homeId = null; mail("Property", "You moved back in with your family. Rent is part of your daily bills again."); save(); render(); }
function saleHTML() {
  return `<h2 style="margin-top:14px">Houses for sale</h2><div class="mu" style="margin-bottom:6px">Every house is sold empty. The price depends on who built it.</div>`
    + G.sale.map(l => {
      const t = tierOf(l.tier), am = l.amen.map(a => amenOf(a).name), can = l.price <= G.balance;
      return `<div class="msg"><b>${esc(t.name)}</b> <span class="badge" style="background:#6b7280">${esc(l.builder.tag)}</span><div class="mu">${specText(t)}${am.length ? " · " + esc(am.join(", ")) : ""}</div><div class="mu">Built by ${esc(l.builder.name)}</div><div class="row"><b>${money(l.price)}</b><span class="mu">rent about ${money(propRent(t, l.amen) * l.builder.rent)}/day</span></div><button ${can ? "" : "disabled"} onclick="buyHouse('${l.id}')">${can ? "Buy" : "Needs " + money(l.price)}</button></div>`;
    }).join("") + (sNote ? `<div class="neg">${esc(sNote)}</div>` : "");
}
