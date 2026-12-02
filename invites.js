// ---- House invitations: a host invites a friend over from any distance. The guest gets a floating Accept / Decline box (like gestures),
// pays a transport fare that depends on how far apart the two houses are on the map, and walks into the host's house as a shared floor. ----
// The fare is money that leaves the game (a sink), so it takes cash out of circulation. It scales with the economy: pricier in a boom, cheaper in a slump.
// Tune it in finance.json > fare: perUnit (dollars per map unit), min (dollars), ecoSwing (how much the economy index moves it).
// Flow: host taps "Invite to my home" in a friend's chat > the host's house opens as a shared floor > invites/{host_guest} is written >
// the guest's phone shows the box (live listener) > Accept checks the host is still inside, marks it accepted, charges the fare and enters the house.
let invIn = [], invOut = [], invUnsub = [], invSeen = new Set(), invSentIds = new Set();
let invPick = null, invNote = "", invMsg = "", invErr = "", invBusy = false, invTimer = null;
const INV_TTL = 15 * 60000;

function invStart() {
  invStop(); if (!window.cloud || !window.UID) return;
  const err = e => { invErr = rWhy(e); };
  invUnsub = [window.cloud.watchInvites("guest", window.UID, invGot, err), window.cloud.watchInvites("host", window.UID, invSent, err)];
}
function invStop() {
  invUnsub.forEach(u => { try { u(); } catch (e) {} }); invUnsub = []; invIn = []; invOut = []; invMsg = ""; invErr = "";
  try { invShow(); } catch (e) {}
}
const invHosting = () => !!(window.UID && VN && IN && IN.house && IN.house.mine && IN.venue === "h_" + window.UID);

// ---- Where houses are and what the ride costs ----
const myPos = (id, tier) => (G.mapPos && G.mapPos[id]) || slotPos(window.UID + id, tier, new Set());   // same spot map.js would hand out
function invHouses() {   // houses I can open to guests: the one I live in, plus built, unrented, unlisted ones
  const out = [];
  for (const h of myHouses()) {
    if (h.id === "home") { out.push({ ...h, fam: true, pos: myPos("home", h.t) }); continue; }
    const p = G.props.find(x => x.id === h.id);
    if (!p || !p.built || p.forSale || G.tenants.some(t => t.pid === p.id)) continue;
    out.push({ ...h, prop: p, pos: myPos(p.id, p.tier) });
  }
  return out;
}
function visitData(h) {   // what a guest needs to rebuild the house (same data a house sale uses)
  if (h.fam) return { tier: h.t, fam: true, seed: G.home.seed };
  const p = h.prop; return { tier: p.tier, amen: p.amen.slice(), seed: p.seed || null, furn: (p.furn || []).map(f => ({ k: f.k, x: f.x, y: f.y })) };
}
// An invite comes from another player's phone, so rebuild the house from known data only.
function cleanVisit(raw) {
  let h; try { h = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { return null; }
  if (!h || !tierOf(h.tier) || !INT.tierLayout[h.tier]) return null;
  if (h.fam) { const seed = Number.isInteger(h.seed) && h.seed > 0 && h.seed < 2147483648 ? h.seed : null; return { tier: h.tier, fam: true, seed, furn: null }; }
  const c = cleanHouse(h); return c ? { tier: c.tier, fam: false, seed: c.seed, furn: c.furn } : null;
}
function invFare(q) {
  const R = residence(), a = myPos(R.prop ? R.prop.id : "home", R.tier), F = FIN.fare || { perUnit: .04, min: .4, ecoSwing: .3 };
  const hx = Number.isFinite(+q.hx) ? +q.hx : WW / 2, hy = Number.isFinite(+q.hy) ? +q.hy : WH / 2, dist = Math.hypot(a.x - hx, a.y - hy);
  const mult = 1 - F.ecoSwing + economy().idx * 2 * F.ecoSwing;   // economy .5 = normal price
  return { dist: Math.round(dist), fare: Math.round(Math.max(F.min, dist * F.perUnit) * mult * 100) / 100 };
}

// ---- Host: invite a friend ----
function invPickToggle(pid) { invPick = invPick === pid ? null : pid; invNote = ""; render(); }
function invChatHTML(p) {
  if (!p || !p.real) return "";
  const hs = invHouses(); if (!hs.length) return "";
  const note = invNote ? `<div class="${invNote.startsWith("✅") ? "pos" : "neg"}" style="margin-top:6px">${esc(invNote)}</div>` : "";
  const btn = hs.length === 1 ? `<button class="alt" style="width:100%" onclick="invSend('${p.id}','${esc(hs[0].id)}')">🏠 Invite to my home</button>`
    : `<button class="alt" style="width:100%" onclick="invPickToggle('${p.id}')">🏠 Invite to my home</button>` + (invPick === p.id ? `<div class="chips">${hs.map(h => `<button class="lk" onclick="invSend('${p.id}','${esc(h.id)}')">${esc(h.n)}${h.id === "home" || (G.homeId === h.id) ? " 🏠" : ""}</button>`).join("")}</div>` : "");
  return `<div style="margin-top:8px">${btn}<div class="mu" style="margin-top:4px">They pay the transport fare, so the farther apart your houses are, the more it costs them. Your house stays open while you’re inside.</div>${note}</div>`;
}
async function invSend(pid, hid) {
  const p = fbP(pid), h = invHouses().find(x => x.id === hid);
  if (!p || !p.real || invBusy) return;
  if (!h) { invNote = "That house isn’t available right now."; render(); return; }
  if (!window.cloud || !window.UID) { invNote = "Multiplayer is offline. Check your connection."; render(); return; }
  invBusy = true; invPick = null; invNote = "";
  if (!(invHosting() && IN.house.hid === h.id)) {   // open the house first, so the invite is only ever valid while the host is inside
    invLeaveAll();
    venueEnterHouse({ host: window.UID, hostName: String(G.name).slice(0, 24), title: "🏠 " + h.n, mine: true, hid: h.id }, visitData(h), "Your house is open. Friends you invite show up here. Stay inside while they travel.");
  }
  try {
    const id = await window.cloud.sendInvite({ host: window.UID, guest: p.uid, hostName: String(G.name).slice(0, 24), hname: String(h.n).slice(0, 40), hid: String(h.id).slice(0, 40), tier: h.t, hx: h.pos.x, hy: h.pos.y, house: JSON.stringify(visitData(h)), status: "pending", at: Date.now() });
    invSentIds.add(id); inSay("✅ Invite sent to " + p.n + ". Stay inside until they arrive.");
  } catch (e) { inSay("⚠️ Couldn’t send the invite: " + rWhy(e) + "."); }
  invBusy = false;
}
// Leaves whatever scene is open (map, home, a shared floor) without opening the map afterwards.
function invLeaveAll() {
  MP = null;
  if (IN) { if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(IN.raf); if (IN.venue) venueLeave(); IN = null; furnOn = false; }
  document.body.classList.remove("vp"); render();
}
// Called by venueLeave: when the host walks out, their unanswered invites are withdrawn.
function invOnLeave(v) {
  if (!window.cloud || !window.UID || v.id !== "h_" + window.UID) return;
  const ids = new Set(invOut.map(d => d.id)); invSentIds.forEach(i => ids.add(i)); invSentIds.clear();
  ids.forEach(id => window.cloud.deleteInvite(id).catch(() => {}));
}
// Host side: the guest answered.
function invSent(docs) {
  invOut = docs;
  for (const d of docs) {
    if (!G || !invHosting()) { window.cloud.deleteInvite(d.id).catch(() => {}); continue; }   // leftovers from a house I'm no longer in
    if (d.status === "pending") continue;
    const key = d.id + ":" + d.at + ":" + d.status; if (invSeen.has(key)) continue; invSeen.add(key);
    const who = (G.fb.people.find(p => p.uid === d.guest) || {}).n || "Your friend";
    invToast(d.status === "accepted" ? "✅ " + who + " accepted and is on the way to your house." : "🙅 " + who + " can’t make it.");
    window.cloud.deleteInvite(d.id).catch(() => {});
  }
}

// ---- Guest: the floating box ----
function invGot(docs) {
  if (!G) return;
  invIn = docs.filter(d => d.status === "pending" && Date.now() - (d.at || 0) < INV_TTL).sort((a, b) => a.at - b.at);
  for (const d of invIn) { const k = d.id + ":" + d.at; if (!invSeen.has(k)) { invSeen.add(k); mail("Friendzy", d.hostName + " invited you to their place."); } }
  invShow();
}
function invToast(t) { invMsg = t; invShow(); clearTimeout(invTimer); invTimer = setTimeout(() => { invMsg = ""; invShow(); }, 7000); }
function invShow() {
  const e = document.getElementById("invBox"); if (!e) return;
  const q = G && !G.dead ? invIn[0] : null; let html = "";
  if (q) {
    const f = invFare(q);
    html = `<div class="gt">🏠 ${esc(q.hostName)} invites you to ${esc(q.hname)}</div><div class="mu2">${f.dist} blocks away · transport fare ${money(f.fare)}</div>`
      + (invErr ? `<div class="bad">${esc(invErr)}</div>` : "")
      + `<div class="gb two"><button class="yes" onclick="invAccept('${esc(q.id)}')">✅ Go (${money(f.fare)})</button><button class="no" onclick="invDecline('${esc(q.id)}')">✖ Decline</button></div>`
      + (invIn.length > 1 ? `<div class="mu2">${invIn.length - 1} more waiting</div>` : "");
  } else if (invMsg) html = `<div class="gt">${esc(invMsg)}</div><button class="gx" onclick="invMsg='';invShow()">OK</button>`;
  e.innerHTML = html; e.classList.toggle("hidden", !html);
}
function invDecline(id) {
  invIn = invIn.filter(x => x.id !== id); invErr = ""; invShow();
  if (window.cloud) window.cloud.answerInvite(id, "declined").catch(() => {});
}
async function invAccept(id) {
  const q = invIn.find(x => x.id === id); if (!q || invBusy || !G) return;
  const f = invFare(q); invErr = "";
  if (isFrozen()) { invErr = "🧊 Your account is frozen (" + frzLabel() + " left)."; invShow(); return; }
  if (G.balance < f.fare) { invErr = "You can’t afford the fare (" + money(f.fare) + ")."; invShow(); return; }
  const h = cleanVisit(q.house);
  if (!h) { invErr = "That invite is broken."; invShow(); window.cloud.deleteInvite(id).catch(() => {}); return; }
  invBusy = true; invErr = "Booking your ride…"; invShow();
  let ok = false;
  try {
    if (!(await window.cloud.houseOpen(q.host))) { invIn = invIn.filter(x => x.id !== id); invErr = ""; invToast("They’ve left their house, so the invite ran out. You weren’t charged."); window.cloud.deleteInvite(id).catch(() => {}); }
    else { await window.cloud.answerInvite(id, "accepted"); ok = true; }
  } catch (e) { invErr = "Couldn’t accept: " + rWhy(e) + "."; invShow(); }
  invBusy = false;
  if (!ok || !G) return;
  const f2 = invFare(q);   // the economy may have moved a hair while we waited; charge the current fare
  G.balance -= f2.fare; tx("Ride to " + q.hostName + "’s place (" + f2.dist + " blocks)", -f2.fare, "transport");
  mail("Transport", "You rode " + f2.dist + " blocks to " + q.hostName + "’s place and paid " + money(f2.fare) + " in fare.");
  invIn = invIn.filter(x => x.id !== id); invErr = ""; save(); cloudPush(true);
  invLeaveAll();
  venueEnterHouse({ host: q.host, hostName: String(q.hostName).slice(0, 24), title: "🏠 " + String(q.hostName).split(" ")[0] + "’s place", mine: false, hid: q.hid }, h, "Welcome to " + q.hostName + "’s place. Tap the sofa to relax.");
  invShow();
}
