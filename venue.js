// ---- Shared floors: the Party House and the University. Same walking scene as your home, but every player who is inside
// shows up and walks around. There are no classes at the University: it is one big social centre. ----
// Only taps are shared. A player publishes where they stand and where they are heading, and everyone else walks them there,
// so the database sees a write per tap (plus a heartbeat) instead of one per step.
const VENUES = {
  party: { title: "🎉 Party House", first: "You’re the first one here. Others will show up as they join." },
  uni: { title: "🎓 University", first: "No classes today, just hanging out. You’re the first one here." }
};
const PARTY_FEE = 8, HEARTBEAT = 20000, STALE = 70000;   // STALE is measured on THIS phone: someone is gone if their record stops changing for that long (no clocks compared)
const PIC_CACHE = {};   // uid -> Image, or null when they have none (or we could not load it)
function picOf(uid) { const e = PIC_CACHE[uid]; return e && e.complete && e.naturalWidth ? e : null; }
function picLoad(uid) {
  if (uid in PIC_CACHE || !window.cloud) return; PIC_CACHE[uid] = null;
  window.cloud.getPic(uid).then(src => { if (src && /^data:image\//.test(src)) { const im = new Image(); im.src = src; PIC_CACHE[uid] = im; } }).catch(() => { delete PIC_CACHE[uid]; });
}
let VN = null;   // { id, unsub, crowd: Map(uid -> person), sig, sentAt }

function venueEnter(id) {
  if (!VENUES[id] || !G) return;
  let welcome = VENUES[id].first;
  if (id === "party") {
    if (G.balance <= 0) return mapMsg("💸 You’re broke (balance " + money(G.balance) + "). You can’t get into the Party House.");
    const cd = G.home.cd, stat = (k, v) => { G.stats[k] = Math.max(0, Math.min(100, G.stats[k] + v)); };
    if ((cd.party || 0) <= G.t) {   // a new night: pay the door fee. Coming back to the same party is free.
      if (isFrozen()) return mapMsg("🧊 Your account is frozen (" + frzLabel() + " left).");
      if (G.balance < PARTY_FEE) return mapMsg("You can’t afford the entry (" + money(PARTY_FEE) + ").");
      G.balance -= PARTY_FEE; tx("Party House entry", -PARTY_FEE, "dining"); cd.party = G.t + 360; stat("Happiness", 10); stat("Charisma", 1); save();
      welcome = "🎉 Entry " + money(PARTY_FEE) + ". Happiness +10, Charisma +1. " + welcome;
    } else welcome = "Welcome back, the party is still going. " + welcome;
  }
  MP = null;
  const d = INT.layouts[id];
  IN = makeScene(id, null, d); IN.venue = id; IN.crowd = []; furnOn = false;
  const seen = {}; IN.furn.forEach(f => { if (!seen[f.k]) { seen[f.k] = 1; f.lbl = { J: "🎧 DJ booth", B: "🍹 Bar", W: "Lecture hall", L: "📚 Library", F: "⛲ Fountain", k: "🍽️ Cafeteria", v: "📺 Lounge" }[f.k] || ""; } });
  document.getElementById("inside").classList.remove("hidden");
  document.getElementById("inTitle").textContent = VENUES[id].title;
  const fb = document.getElementById("inFurnBtn"); if (fb) fb.style.display = "none";
  venueUI(true);
  const fu = document.getElementById("inFurn"); if (fu) fu.classList.add("hidden");
  inResize(); IN.zoom = 1;
  venueGo(id, welcome);
}
// Starts presence on the floor that IN already shows (shared by the Party House, University and invited houses).
function venueGo(id, welcome) {
  VN = { id, crowd: IN.crowd, sig: "", sentAt: 0, first: welcome, g: { gk: "", gto: "", gn: 0 }, a: { ga: "", gan: 0, gr: "" }, req: null, inc: null, done: new Set(), act: [], busy: 0 };
  if (window.cloud && window.UID) {
    VN.unsub = window.cloud.watchPresence(id, venueSnap, e => venueWarn("You can’t see other players: " + rWhy(e)));
    if (G.pic) window.cloud.publishPic(window.UID, G.pic).catch(() => {});   // so others see your picture
    venuePublish(true); setTimeout(() => { if (VN && VN.id === id) venuePublish(true); }, 1500); VN.timer = setInterval(() => venuePublish(true), HEARTBEAT);   // a timer, not the animation loop, so it keeps beating while the tab is in the background
  } else welcome += " (Offline: other players can’t see you.)";
  inSay(welcome);
  IN.raf = requestAnimationFrame(inLoop);
}
// A friend's house as a shared floor. info: { host, hostName, title, mine, hid }; h: { tier, fam, seed, furn } (see visitData / cleanVisit in invites.js).
function venueEnterHouse(info, h, welcome) {
  if (!G || !h) return;
  MP = null;
  IN = makeScene(INT.tierLayout[h.tier], h.fam ? null : (h.furn || []), layoutFor(h.tier, h.seed)); IN.venue = "h_" + info.host; IN.crowd = []; IN.house = info; furnOn = false;
  document.getElementById("inside").classList.remove("hidden");
  document.getElementById("inTitle").textContent = info.title;
  const fb = document.getElementById("inFurnBtn"); if (fb) fb.style.display = "none";
  venueUI(true);
  const sr = document.getElementById("inSayRow"); if (sr) sr.classList.add("hidden");   // chat bar shows once there is more than one person (see venueHud)
  const fu = document.getElementById("inFurn"); if (fu) fu.classList.add("hidden");
  inResize();
  venueGo(IN.venue, welcome);
}
// The phone button and the send bar only exist on the shared floors.
function venueUI(on) {
  const r = document.getElementById("inSayRow"), p = document.getElementById("inPhone");
  if (r) r.classList.toggle("hidden", !on); if (p) p.classList.toggle("hidden", !on);
}
// Pull out your phone without leaving the floor: you stay where you are (others still see you) while the phone is up.
function venuePhone() {
  if (!IN) return;
  if (document.body.classList.contains("vp")) return venueBack();   // 📱 again puts it away
  document.body.classList.add("vp"); view = "phone"; appOpen = null; render();   // the floor stays visible around the phone
}
function venueBack() { document.body.classList.remove("vp"); render(); }
// The round button: closes the open app; on the phone's home screen inside a shared floor it puts the phone away.
function appHomeTap() { if (document.body.classList.contains("vp") && !appOpen) venueBack(); else openApp(null); }
function venueSay() {
  const box = document.getElementById("inSayBox"); if (!box || !IN || !IN.venue) return;
  const t = box.value.trim().slice(0, 60); if (!t) return; box.value = "";
  IN.sayTxt = t; IN.sayUntil = IN.phase + 7; venuePublish(true, t);
}
function venuePublish(force, say) {
  if (!VN || !window.cloud || !window.UID || !IN) return;
  const me = IN.me, now = Date.now(), tgt = me.path.length ? me.path[me.path.length - 1] : [Math.floor(me.x), Math.floor(me.y)], sig = tgt.join(",");
  if (!force && sig === VN.sig && now - VN.sentAt < HEARTBEAT) return;
  if (!force && now - VN.sentAt < 700) return;   // never more than about one write a second
  VN.sig = sig; VN.sentAt = now; if (say) VN.say = say, VN.sayAt = now;
  window.cloud.publishPresence({ venue: VN.id, uid: window.UID, name: G.name.slice(0, 24), outfit: G.home.outfit | 0, x: +me.x.toFixed(2), y: +me.y.toFixed(2), tx: tgt[0], ty: tgt[1], say: VN.say || "", sayAt: VN.sayAt || 0, t: now, gk: VN.g.gk, gto: VN.g.gto, gn: VN.g.gn, ga: VN.a.ga, gan: VN.a.gan, gr: VN.a.gr }).catch(e => venueWarn("Other players can’t see you: " + rWhy(e)));
}
function venueWarn(t) { if (VN && !VN.warned) { VN.warned = true; inSay("⚠️ " + t + "."); } }
// Everyone else on this floor, as the database reports them.
function venueSnap(docs) {
  if (!VN || !IN || !IN.venue) return;
  const now = Date.now(), live = new Set();
  for (const d of docs) {
    if (d.uid === window.UID || d.venue !== VN.id) continue;
    live.add(d.uid); let p = VN.crowd.find(q => q.uid === d.uid);
    if (!p) {
      p = { uid: d.uid, x: d.x, y: d.y, path: [], moving: false, name: "", outfit: 0, say: "", bub: 0, sayAt: d.sayAt || 0, sig: "", seen: now, ok: false }; VN.crowd.push(p);
      picLoad(d.uid);
      if (d.gn) VN.done.add("g:" + d.uid + ":" + d.gn), VN.done.add("run:" + d.uid + ":" + d.gn); if (d.gan) VN.done.add("run:" + d.ga + ":" + d.gan);   // leftovers from before we looked are never replayed
      if (now - (VN.nudgeAt || 0) > 1500) { VN.nudgeAt = now; venuePublish(true); }   // "someone new is here": announce myself again so they can tell I am alive
      if (!walkAt(IN, Math.floor(p.x), Math.floor(p.y))) { p.x = IN.start[0] + .5; p.y = IN.start[1] + .5; }
    }
    p.d = d; p.name = String(d.name || "Player").split(" ")[0].slice(0, 12); p.outfit = d.outfit | 0;
    const sig = d.tx + "," + d.ty + "," + d.t;
    if (sig !== p.sig) {
      const first = !p.sig; p.sig = sig; p.seen = now;
      if (!first && !p.ok) { p.ok = true; p.x = d.x; p.y = d.y; p.path = []; p.bub = 0; p.sayAt = d.sayAt || 0; }   // it changed while we watched: really here, so show them where they are now (never replay an old walk)
      if (first) continue;   // first sight proves nothing: it may be a leftover record
      if (Math.hypot(p.x - d.x, p.y - d.y) > 3) { p.x = d.x; p.y = d.y; p.path = []; }   // too far out of step: jump to where they say they are
      const path = walkAt(IN, d.tx, d.ty) ? findPath(IN, Math.floor(p.x), Math.floor(p.y), (x, y) => x === d.tx && y === d.ty) : null;
      if (path) p.path = path; else if (!p.path.length) { p.x = d.tx + .5; p.y = d.ty + .5; }
    }
    if (d.say && d.sayAt !== p.sayAt) { p.sayAt = d.sayAt; p.say = d.say; p.bub = 7; }
  }
  for (let i = VN.crowd.length - 1; i >= 0; i--) if (!live.has(VN.crowd[i].uid)) { if (IN.house && !IN.house.mine && VN.crowd[i].uid === IN.house.host && VN.crowd[i].ok) inSay("🚪 " + IN.house.hostName + " has left. Tap the door when you’re ready to go."); VN.crowd.splice(i, 1); }
  gEval();
  if (VN.crowd.some(p => p.ok) && IN.msg === VN.first) inSay("Tap the floor to walk around and type below to chat.");
}
function venueTick(dt) {
  if (VN) { const now = Date.now(); for (let i = VN.crowd.length - 1; i >= 0; i--) if (now - VN.crowd[i].seen > STALE) VN.crowd.splice(i, 1); }
  for (const p of VN ? VN.crowd : []) if (p.ok) { stepMove(p, dt, 3.4); p.bub = Math.max(0, p.bub - dt); }
  gTick(dt);
  venuePublish(false);
}
function venueHud() { const n = VN ? VN.crowd.filter(p => p.ok).length + 1 : 1, t = document.getElementById("inTitle"); if (IN.house) { const r = document.getElementById("inSayRow"); if (r) r.classList.toggle("hidden", n < 2); } if (t) t.textContent = (IN.house ? IN.house.title : VENUES[IN.venue].title) + " · 👥 " + n; return fmt(G.t); }
function venueLeave() {
  const v = VN; VN = null; if (!v) return;
  try { if (v.unsub) v.unsub(); } catch (e) {}
  if (v.timer) clearInterval(v.timer);
  if (window.cloud && window.UID) window.cloud.leavePresence(v.id, window.UID).catch(() => {});
  venueUI(false); gHide();
  if (typeof invOnLeave === "function") invOnLeave(v);
  document.body.classList.remove("vp");
}
if (typeof window.addEventListener === "function") {
  window.addEventListener("pagehide", () => { if (VN && window.cloud && window.UID) window.cloud.leavePresence(VN.id, window.UID).catch(() => {}); });   // tidy up, but keep the scene: phones fire this when you switch apps
  window.addEventListener("pageshow", () => { if (VN) venuePublish(true); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && VN) venuePublish(true); });
}

// ---- Gestures: hug, kiss and friends ----
// 1. Tap another player: you walk next to them and pick a gesture. That is a REQUEST (gk/gto/gn on your presence record).
// 2. They get a prompt and must Accept (their record answers with ga/gan/gr). Nothing happens without a yes.
// 3. Both phones (and everyone else watching) see the pair slide together, circles overlapping, with the emoji above them.
// Both of you have to stand on touching tiles with floor between you: no gap, wall or empty space.
const GESTURES = {   // emoji, button label, what they ask ("wants to ..."), what you did, what they did
  hug: ["🫂", "Hug", "give you a hug", "hugged", "hugs"], kiss: ["😘", "Kiss", "give you a kiss", "kissed", "kisses"], five: ["🙌", "High five", "high-five you", "high-fived", "high-fives"],
  shake: ["🤝", "Handshake", "shake your hand", "shook hands with", "shakes hands with"], dance: ["💃", "Dance", "dance with you", "danced with", "dances with"], cheers: ["🥂", "Cheers", "clink glasses with you", "clinked glasses with", "clinks glasses with"]
};
const GEST_SEC = 5, GEST_WAIT = 20000;
const gPerson = uid => !IN ? null : uid === window.UID ? IN.me : (VN && VN.crowd.find(q => q.uid === uid && q.ok)) || null;
const gFloor = (x, y) => { const c = IN.cells[y] && IN.cells[y][x]; return !!c && (c.t === "floor" || c.t === "door"); };
// Standing on the same tile or on touching tiles, and (for a diagonal) both corner tiles are floor too, so there is nothing "blue" in between.
function gClose(a, b) {
  if (!IN || !a || !b) return false;
  const ax = Math.floor(a.x), ay = Math.floor(a.y), bx = Math.floor(b.x), by = Math.floor(b.y);
  if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) > 1 || !gFloor(ax, ay) || !gFloor(bx, by)) return false;
  return ax === bx || ay === by || (gFloor(ax, by) && gFloor(bx, ay));
}
function gBox(html) { const e = document.getElementById("gBox"); if (!e) return; e.innerHTML = html || ""; e.classList.toggle("hidden", !html); }
function gHide() { gBox(""); }
// Tapping a player: find who (the circle is drawn above their tile).
function gPick(sx, sy) {
  if (!VN || !IN || !IN.venue) return null;
  const k = TW() / 56, r = 15 * k;
  for (const p of VN.crowd.slice().reverse()) {
    if (!p.ok) continue;
    const [px, py] = proj(p.x, p.y, 0), cy = py - r - 4 * k;
    if (Math.hypot(sx - px, sy - cy) <= r + 8 * k) return p;
  }
  return null;
}
function gTapPlayer(p) {
  if (!window.cloud || !window.UID) return inSay("Gestures need you to be online.");
  if (VN.busy > 0) return;
  if (VN.req) return inSay("You already asked " + VN.req.name + ". Wait for the answer first.");
  const me = IN.me;
  if (gClose(me, p)) { IN.gwant = null; return gMenu(p.uid); }
  // not next to them yet: walk to the nearest tile that touches them, then the menu opens by itself
  const path = findPath(IN, Math.floor(me.x), Math.floor(me.y), (x, y) => walkAt(IN, x, y) && gClose({ x: x + .5, y: y + .5 }, p));
  if (path === null) return inSay("You can’t get next to " + p.name + " from here.");
  me.path = path; IN.act = null; IN.exit = false; IN.gwant = p.uid; inSay("Walking over to " + p.name + "…");
}
function gMenu(uid) {
  const p = gPerson(uid); if (!p) return;
  gBox(`<div class="gt">Ask ${esc(p.name)} for…</div><div class="gb">${Object.entries(GESTURES).map(([k, g]) => `<button onclick="gAsk('${uid}','${k}')">${g[0]}<span>${g[1]}</span></button>`).join("")}</div><button class="gx" onclick="gHide()">Cancel</button>`);
}
function gAsk(uid, k) {
  const p = gPerson(uid); gHide(); if (!p || !GESTURES[k] || !VN || VN.busy > 0 || VN.req) return;
  if (!gClose(IN.me, p)) return inSay("You need to stand right next to " + p.name + ", with nothing in between.");
  const n = Date.now(); VN.req = { to: uid, k, n, at: Date.now(), name: p.name }; VN.g = { gk: k, gto: uid, gn: n }; venuePublish(true);
  inSay(GESTURES[k][0] + " Asked " + p.name + " to " + GESTURES[k][2].replace("you", "them").replace("your", "their") + ". Waiting for a yes…");
}
function gCancel(msg) { if (!VN) return; VN.req = null; VN.g = { gk: "", gto: "", gn: 0 }; venuePublish(true); if (msg) inSay(msg); }
function gAnswer(yes) {
  const q = VN && VN.inc; if (!q) return; VN.inc = null; gHide();
  const p = gPerson(q.from); yes = yes && !!p && gClose(IN.me, p) && VN.busy <= 0;
  if (!yes && p && !gClose(IN.me, p)) inSay("You’re not next to " + q.name + " any more.");
  VN.a = { ga: q.from, gan: q.n, gr: yes ? "yes" : "no" }; venuePublish(true);
  if (yes) gEval();   // I said yes, so I start right away; the others start when their phone sees my answer
}
// Look at everyone's records (mine included) and start whatever has just been agreed.
function gEval() {
  if (!VN || !IN) return;
  const now = Date.now(), recs = [{ uid: window.UID, me: true, ...VN.g, ...VN.a }];
  for (const p of VN.crowd) if (p.ok && p.d) recs.push({ uid: p.uid, ...p.d });
  const by = u => recs.find(r => r.uid === u);
  // an incoming request that is new (seen changing while we watched) becomes a prompt
  for (const r of recs) {
    if (r.me || !r.gk || r.gto !== window.UID) continue;
    const key = "g:" + r.uid + ":" + r.gn;
    if (VN.done.has(key)) continue; VN.done.add(key);
    const p = gPerson(r.uid); if (!p || VN.busy > 0 || VN.inc || !gClose(IN.me, p) || !GESTURES[r.gk]) continue;
    VN.inc = { from: r.uid, k: r.gk, n: r.gn, name: p.name, at: now };
    inSay(GESTURES[r.gk][0] + " " + p.name + " wants to " + GESTURES[r.gk][2] + ".");
    gBox(`<div class="gt">${GESTURES[r.gk][0]} ${esc(p.name)} wants to ${GESTURES[r.gk][2]}</div><div class="gb two"><button class="yes" onclick="gAnswer(true)">✅ Accept</button><button class="no" onclick="gAnswer(false)">✖ Decline</button></div>`);
  }
  // they took the request back
  if (VN.inc) { const r = by(VN.inc.from); if (!r || r.gk !== VN.inc.k || r.gn !== VN.inc.n || r.gto !== window.UID) { VN.inc = null; gHide(); } }
  // my request: declined?
  if (VN.req) { const r = by(VN.req.to); if (r && r.ga === window.UID && r.gan === VN.req.n && r.gr === "no") gCancel("🙅 " + VN.req.name + " said no thanks."); }
  // an agreed pair: R asked A, A said yes. Everyone who sees both records plays it once.
  for (const R of recs) {
    if (!R.gk || !R.gto) continue;
    const A = by(R.gto), key = "run:" + R.uid + ":" + R.gn;
    if (!A || VN.done.has(key) || A.ga !== R.uid || A.gan !== R.gn || A.gr !== "yes") continue;
    VN.done.add(key);
    const pa = gPerson(R.uid), pb = gPerson(A.uid); if (!pa || !pb) continue;
    VN.act.push({ a: R.uid, b: A.uid, k: R.gk, left: GEST_SEC });
    if (R.uid === window.UID || A.uid === window.UID) {
      const other = R.uid === window.UID ? pb : pa, g = GESTURES[R.gk];
      VN.busy = GEST_SEC; IN.me.path = []; IN.act = null; IN.exit = false; IN.gwant = null;
      if (R.uid === window.UID) { VN.req = null; inSay(g[0] + " You " + g[3] + " " + other.name + "!"); } else inSay(g[0] + " " + other.name + " " + g[4] + " you!");
      G.stats.Happiness = Math.min(100, G.stats.Happiness + 2);
    }
  }
}
function gTick(dt) {
  if (!VN) return;
  const now = Date.now(), me = IN.me;
  for (let i = VN.act.length - 1; i >= 0; i--) { VN.act[i].left -= dt; if (VN.act[i].left <= 0) VN.act.splice(i, 1); }
  if (VN.busy > 0) {
    me.path = []; VN.busy -= dt;
    if (VN.busy <= 0) { VN.busy = 0; VN.g = { gk: "", gto: "", gn: 0 }; VN.a = { ga: "", gan: 0, gr: "" }; venuePublish(true); }   // tidy my record when it is over
  }
  if (VN.req) {
    const p = gPerson(VN.req.to);
    if (!p) gCancel("The request was cancelled because " + VN.req.name + " left.");
    else if (VN.busy <= 0 && !gClose(me, p)) gCancel("You moved away, so the request to " + VN.req.name + " was cancelled.");
    else if (now - VN.req.at > GEST_WAIT) gCancel("No answer from " + VN.req.name + ".");
  }
  if (VN.inc) { const p = gPerson(VN.inc.from); if (!p || !gClose(me, p) || now - VN.inc.at > GEST_WAIT) { VN.inc = null; gHide(); } }
  if (IN.gwant && !me.moving) { const u = IN.gwant; IN.gwant = null; const p = gPerson(u); if (p && gClose(me, p)) gMenu(u); }
}
// Where to draw people who are in a gesture: the two slide together to half a tile apart, so the circles overlap, with the emoji above them.
function gestSpots() {
  const out = { pos: {}, fx: [] };
  if (!VN) return out;
  for (const g of VN.act) {
    const A = gPerson(g.a), B = gPerson(g.b); if (!A || !B) continue;
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2; let dx = B.x - A.x, dy = B.y - A.y; const L = Math.hypot(dx, dy) || 1; dx = L < .01 ? 1 : dx / L; dy = L < .01 ? 0 : dy / L;
    const slide = Math.min(1, (GEST_SEC - g.left) * 4), h = .27;   // slide together over a quarter of a second, ending half a tile apart
    out.pos[g.a] = { x: A.x + (mx - dx * h - A.x) * slide, y: A.y + (my - dy * h - A.y) * slide };
    out.pos[g.b] = { x: B.x + (mx + dx * h - B.x) * slide, y: B.y + (my + dy * h - B.y) * slide };
    out.fx.push({ x: mx, y: my, e: GESTURES[g.k][0], left: g.left, k: g.k });
  }
  return out;
}
