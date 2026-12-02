// ---- Real players in Friendzy: unique @usernames, friend requests, and texting. ----
// Real friends live in G.fb.people with real:true and a uid, so chats, unread badges and the friends list work like they do for NPCs.
// The server keeps who is friends with whom; message history is kept in each player's own save.
let rSyncErr = "", rReqs = [], rFound = null, rFoundNote = "", rLoading = false, rSeq = 0, rTimer = null;
let rNote = "", rHandleIn = "", rHandleNote = "", rBusy = false, rDmBusy = false, rSyncAt = 0, rDmAt = 0, rProfAt = 0;
const rReqCount = () => rReqs.length;
const rSlug = s => String(s || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
const rTag = p => p && p.real ? " 🌍" : "";
const myProfile = () => ({ name: G.name, acct: G.acct, cls: G.cls, worth: netWorth(), handle: G.handle });
const pubProfile = () => window.cloud.publishProfile(window.UID, myProfile());

// Gives every player a unique @username (their display name stays whatever they like). Runs when the game starts.
async function ensureHandle() {
  if (!window.cloud || !G || !window.UID) return;
  try {
    const base = rSlug(G.name).slice(0, 12).padEnd(3, "x"), cands = [];
    if (G.handle) cands.push(G.handle);
    cands.push(base); for (let i = 0; i < 8; i++) cands.push(base + rnd(10, 9999));
    for (const h of cands) {
      if (await window.cloud.claimHandle(window.UID, h, null)) {
        if (G.handle !== h) { G.handle = h; save(); }
        await pubProfile(); rProfAt = Date.now(); render(); return;
      }
    }
  } catch (e) { /* tried again next time the game starts */ }
}
async function rSetHandle() {
  const h = rSlug(rHandleIn).slice(0, 16);
  if (!/^[a-z0-9_]{3,16}$/.test(h)) { rHandleNote = "Use 3 to 16 letters, numbers or _"; render(); return; }
  if (h === G.handle) { rHandleNote = "That’s already yours."; render(); return; }
  if (!window.cloud || !window.UID) { rHandleNote = "Multiplayer is offline. Check your connection."; render(); return; }
  rHandleNote = "Checking…"; render();
  try {
    if (await window.cloud.claimHandle(window.UID, h, G.handle)) { G.handle = h; rHandleIn = ""; rHandleNote = "✅ You’re now @" + h; save(); pubProfile().catch(() => {}); }
    else rHandleNote = "@" + h + " is taken. Try another.";
  } catch (e) { rHandleNote = "Couldn’t change it. Try again."; }
  render();
}

// Add or refresh a real friend in the local lists.
function rUpsert(uid, pr) {
  const fb = G.fb; let p = fb.people.find(x => x.uid === uid);
  if (!p) { p = { id: "r_" + uid, uid, real: true, face: "😎", pers: "friendly", cash: 0, n: "Player", acct: "" }; fb.people.push(p); p.addedAt = Date.now(); }
  if (pr) { if (pr.name) p.n = String(pr.name).slice(0, 24); p.handle = pr.handle || ""; if (pr.acct) p.acct = pr.acct; }
  p.job = p.handle ? "@" + p.handle : "Real player";
  if (!fb.friends.includes(p.id)) fb.friends.push(p.id);
  return p;
}
function rDrop(p) {
  const fb = G.fb; fb.friends = fb.friends.filter(x => x !== p.id); fb.people = fb.people.filter(x => x.id !== p.id);
  delete fb.chats[p.id]; delete fb.unr[p.id];
  if (fbChat === p.id) fbChat = null;
}

// Pulls the friend list and incoming requests from the server.
async function rSync(manual) {
  if (rBusy || !window.cloud || !window.UID || !G) return; rBusy = true;
  try {
    const [mine, reqs] = await Promise.all([window.cloud.listFriends(window.UID), window.cloud.incomingReqs(window.UID)]);
    const fb = G.fb, known = new Set(fb.people.filter(p => p.real).map(p => p.uid)), refresh = Date.now() - rProfAt > 300000; let ch = false;
    if (refresh) rProfAt = Date.now();
    const profs = await Promise.all(mine.filter(u => !known.has(u) || refresh).map(u => window.cloud.getPlayer(u).catch(() => null).then(pr => [u, pr])));
    for (const [u, pr] of profs) {
      const isNew = !known.has(u), p = rUpsert(u, pr || undefined);
      if (isNew) { mail("Friendzy", p.n + " is now your friend. Say hi!"); ch = true; }
    }
    for (const p of fb.people.filter(p => p.real && !mine.includes(p.uid) && Date.now() - (p.addedAt || 0) > 30000)) { rDrop(p); ch = true; }   // they unfriended me
    // requests from people who are already friends just get cleared
    fb.rnotified = fb.rnotified || [];
    const open = reqs.filter(r => !mine.includes(r.uid));
    reqs.filter(r => mine.includes(r.uid)).forEach(r => window.cloud.declineReq(window.UID, r.uid).catch(() => {}));
    for (const r of open) if (!fb.rnotified.includes(r.uid)) { fb.rnotified.push(r.uid); mail("Friendzy", (r.fromName || "A player") + " sent you a friend request."); ch = true; }
    fb.rnotified = fb.rnotified.filter(u => open.some(r => r.uid === u));
    const next = open.map(r => ({ uid: r.uid, name: String(r.fromName || "Player").slice(0, 24), handle: r.fromHandle || "" }));
    if (next.length !== rReqs.length || next.some((r, i) => !rReqs[i] || rReqs[i].uid !== r.uid)) ch = true;
    rReqs = next;
    rSyncErr = "";
    if (ch) save();
    if (ch || manual === true) render();
  } catch (e) { rSyncErr = rWhy(e); if (view === "phone" && appOpen === "fb") render(); }
  rBusy = false;
}
// A short, honest reason for a failed database call.
function rWhy(e) {
  const c = String((e && (e.code || e.message)) || "error").replace("firestore/", "");
  return /permission/.test(c) ? "the database refused (permission-denied). Publish the latest firestore.rules" : /unavailable|network|offline/.test(c) ? "no connection" : c;
}

// Pulls waiting texts. Each one is removed from the server as it is read, then kept in this save.
async function rDMs() {
  if (rDmBusy || !window.cloud || !window.UID || !G) return; rDmBusy = true;
  try {
    const items = await window.cloud.pullDMs(window.UID); let ch = false;
    for (const it of items) {
      const text = String(it.text || "").slice(0, 300); if (!text || !it.from) continue;
      let p = G.fb.people.find(x => x.uid === it.from);
      if (!p) { try { if (await window.cloud.areFriends(window.UID, it.from)) p = rUpsert(it.from, (await window.cloud.getPlayer(it.from)) || { name: it.fromName }); } catch (e) {} }
      if (!p) continue;   // not a friend: ignore it
      fbGot(p.id, text); ch = true;
    }
    if (ch) { save(); render(); }
  } catch (e) { /* try again soon */ }
  rDmBusy = false;
}
// Called every second by worldTick(). Polls faster while Friendzy is open.
function realTick() {
  if (!window.cloud || !window.UID || !G) return;
  const now = Date.now(), open = view === "phone" && appOpen === "fb";
  if (now - rDmAt > (open ? 5000 : 30000)) { rDmAt = now; rDMs(); }
  if (now - rSyncAt > (open ? 15000 : 60000)) { rSyncAt = now; rSync(); }
}

// ---- Find real players ----
async function rSearch() {
  if (!window.cloud || !window.UID) { rFound = []; rFoundNote = "Multiplayer is offline. Check your connection."; render(); return; }
  const my = ++rSeq; rLoading = true; rFoundNote = ""; render();
  try { const r = await window.cloud.searchPlayers(fbQ, window.UID); if (my !== rSeq) return; rFound = r; }
  catch (e) { if (my !== rSeq) return; rFound = []; rFoundNote = "Couldn’t search. Try again."; }
  rLoading = false; render();
}
function rSearchSoon() { clearTimeout(rTimer); rTimer = setTimeout(rSearch, 450); }

// ---- Friend requests ----
async function rAdd(uid) {
  if (!window.cloud || !window.UID || uid === window.UID) return;
  if (rReqs.some(r => r.uid === uid)) { rAccept(uid); return; }
  const f = (rFound || []).find(x => x.uid === uid), mark = () => { if (f) f.reqd = true; };
  try {
    const st = await window.cloud.sendFriendReq(window.UID, uid, String(G.name).slice(0, 24), G.handle);
    if (st === "friends") { rNote = "✅ You’re already friends"; rSyncAt = 0; }
    else if (st === "incoming") {   // they already asked you, so adding them back means yes
      await window.cloud.acceptReq(window.UID, uid);
      const pr = await window.cloud.getPlayer(uid).catch(() => null);
      rUpsert(uid, pr || { name: (f && f.name) || "Player" }); rReqs = rReqs.filter(x => x.uid !== uid); save(); rNote = "✅ You’re now friends";
    }
    else if (st === "already") { mark(); rNote = "You already asked them. They need to accept."; }
    else { mark(); rNote = "✅ Friend request sent"; }
  } catch (e) { rNote = "Couldn’t send: " + rWhy(e) + "."; }
  if (appOpen === "world") wNote = rNote;
  render();
}
async function rAccept(uid) {
  const r = rReqs.find(x => x.uid === uid); if (!r) return;
  try {
    await window.cloud.acceptReq(window.UID, uid);
    const pr = await window.cloud.getPlayer(uid).catch(() => null);
    rUpsert(uid, pr || { name: r.name, handle: r.handle });
    rReqs = rReqs.filter(x => x.uid !== uid); rNote = "";
    save();
  } catch (e) { rNote = "Couldn’t accept: " + rWhy(e) + "."; }
  render();
}
async function rDecline(uid) {
  rReqs = rReqs.filter(x => x.uid !== uid); render();
  try { await window.cloud.declineReq(window.UID, uid); } catch (e) {}
}
async function rUnfriend(pid) {
  const p = fbP(pid); if (!p) return;
  try { await window.cloud.removeFriend(window.UID, p.uid); } catch (e) { rNote = "Couldn’t unfriend. Try again."; render(); return; }
  rDrop(p); save(); render();
}

// ---- Texting and money with a real friend ----
async function rSendText(p, text) {
  const c = G.fb.chats[p.id] = G.fb.chats[p.id] || [], m = { me: true, text, t: G.t };
  c.push(m); if (c.length > 60) c.shift(); save(); render();
  try { await window.cloud.sendDM(window.UID, p.uid, String(G.name).slice(0, 24), text); }
  catch (e) { m.fail = true; save(); render(); rSyncAt = 0; }
}
async function rPay(p, amt) {
  amt = +amt; moneyErr = ""; if (!(amt > 0)) return;
  if (isFrozen()) { moneyErr = "Your account is frozen (" + frzLabel() + " left)."; render(); return; }
  if (amt > G.balance) { moneyErr = "You don’t have that much."; render(); return; }
  if (amt > 9e7) { moneyErr = "That’s too much."; render(); return; }
  try {
    await window.cloud.sendMoney(window.UID, p.uid, amt, String(G.name).slice(0, 24));
    G.balance -= amt; tx("Sent to " + p.n, -amt, "friends"); fbAmt = ""; save(); cloudPush(true);
    rSendText(p, "Sent you " + money(amt) + " 💸");
  } catch (e) { moneyErr = "Couldn’t send. Try again."; render(); }
}
