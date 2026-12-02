let thread = null, igTab = "feed", dm = "", capDraft = "", pic = "🌅", txtDraft = "", txtBg = "#6d4ff0", igNote = "";
const gOf = e => /^#[0-9a-f]{6}$/i.test(e || "") ? [e, shade(e, -22)] : GRAD[PICS.indexOf(e) % GRAD.length];
// ---- Text pictures: a post is some text on a background colour the player picks. The colour is stored in "pic" and the words in "cap". ----
const isTxt = p => /^#[0-9a-f]{6}$/i.test((p && p.pic) || "");
const TXT_COLORS = ["#6d4ff0", "#ec4899", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#111827", "#ffffff"];
function shade(hex, pct) { const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * (1 + pct / 100)))); return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(c => c.toString(16).padStart(2, "0")).join(""); }
function inkFor(hex) { const n = parseInt(hex.slice(1), 16), y = (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; return y > 150 ? "#111827" : "#ffffff"; }
const txtSize = t => { const n = (t || "").length; return n <= 20 ? 34 : n <= 50 ? 26 : n <= 90 ? 21 : 17; };
const toTop = () => { const s = document.querySelector(".screen"); if (s) s.scrollTop = 0; };
function igPost(age) { const e = pick(PICS); return { id: Math.random().toString(36).slice(2), created: Date.now() - (age || 0), coms: [{ n: pick(FIRST), x: pick(COMS) }], n: pick(FIRST) + " " + pick(LAST), face: pick(FACES), g: gOf(e), pic: e, cap: pick(CAPS), likes: rnd(5, 900), liked: false, com: { n: pick(FIRST), x: pick(COMS) } }; }
function makeIG() { return { followers: 0, following: rnd(20, 200), posts: [], feed: [], liked: {}, lc: {} }; }   // the feed itself is shared: see shared.js / realworld.js
function ensure() { if (!G) return; G.cd = G.cd || {}; G.q = G.q || []; G.ig = G.ig || makeIG(); G.ig.liked = G.ig.liked || {}; G.ig.lc = G.ig.lc || {}; G.ig.posts.forEach(fixPost); G.listings = (G.listings || []).filter(l => l.mine || l.pid); G.hold = G.hold || {}; syncMarket(); G.ig.feed = G.ig.feed.filter(p => p.event || (p.news && G.mkt.some(a => a.id === p.aid && a.owner === "me"))); G.tenants = G.tenants || []; G.staff = G.staff || []; G.fb = G.fb || makeFb(); fbFix(); finFix(); propFix(); homeFix(); saleFix(); }

function run(e) {
  if (e.k === "visit") {
    visitArrive(e.pid);
  } else if (e.k === "fbm") {
    fbGot(e.pid, e.text);
  } else if (e.k === "cm") {
    const p = G.ig.posts.find(x => x.id === e.id); if (p && !p.cloud) p.coms.push(e.c);
  } else if (e.k === "ad") {
    const l = G.listings.find(x => x.id === e.id);
    if (l) G.msgs.unshift({ id: newId(), from: e.from, text: e.text, t: G.t, read: false, offer: { kind: l.type, lid: l.id, pid: l.pid, from: e.from, price: l.price, state: "open" } });
  } else if (e.k === "ig") {
    const p = G.ig.posts.find(x => x.id === e.id);
    if (p) { if (!p.cloud) { p.likes += e.l; if (e.c) p.coms.push(e.c); } G.ig.followers += e.f; }
  }
}
function igGo(t) { igTab = t; render(); toTop(); }
function setPic(e) { pic = e; render(); }
function setBg(c) { txtBg = c; render(); }
function setBgLive(c) { txtBg = c; const b = document.getElementById("txtBox"); if (b) { b.style.background = "linear-gradient(135deg," + c + "," + shade(c, -22) + ")"; b.style.color = inkFor(c); } }   // while dragging the colour picker, no redraw (a redraw would close it)
function txtInput(el) { txtDraft = el.value; igNote = ""; const nt = document.getElementById("igNote"); if (nt) nt.remove(); el.style.fontSize = txtSize(el.value) + "px"; el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 150) + "px"; }
function likeIg(id) {
  const L = G.ig.liked = G.ig.liked || {}, on = !L[id]; if (on) L[id] = 1; else delete L[id];
  const cp = rwPosts.find(x => x.id === id); if (cp) { cp.likes += on ? 1 : -1; if (window.cloud) window.cloud.likePost(id, on ? 1 : -1).catch(() => {}); }
  const lp = G.ig.feed.find(x => x.id === id); if (lp) { lp.liked = on; lp.likes += on ? 1 : -1; }
  save(); render();
}
function share() {
  const text = txtDraft.trim(); if (!text) { igNote = "Type something in the picture first."; render(); return; }
  const p = { id: Math.random().toString(36).slice(2), created: Date.now(), pic: txtBg, g: gOf(txtBg), cap: text.slice(0, 140), likes: 0, coms: [] };
  G.ig.posts.unshift(p); txtDraft = ""; igNote = "";
  pubPost(p); igTab = "feed"; save(); render(); toTop();
}

const photo = p => isTxt(p) ? `<div class="photo txt" style="background:linear-gradient(135deg,${p.g[0]},${p.g[1]});color:${inkFor(p.pic)}"><span style="font-size:${txtSize(p.cap)}px">${esc(p.cap)}</span></div>` : `<div class="photo" style="background:linear-gradient(135deg,${p.g[0]},${p.g[1]})">${p.pic}</div>`;
function postHTMLold(p, i) {
  const mine = i < 0, name = mine ? G.name : p.n;
  const like = mine ? `<span class="mu">❤️ ${myLikes(p)}</span>` : `<button class="alt lk" onclick="likeIg(${i})">${p.liked ? "❤️" : "🤍"} ${p.likes}</button>`;
  const cms = (mine ? p.coms : [p.com]).map(c => `<div class="mu"><b>${esc(c.n)}</b> ${esc(c.x)}</div>`).join("");
  return `<div class="msg">${mine ? "😎" : p.face} <b>${esc(name)}</b>${photo(p)}${like}<div><b>${esc(name)}</b> ${esc(p.cap)}</div>${cms}</div>`;
}
function igHTML() {
  const ig = G.ig;
  const tabs = `<div class="igtabs">${[["feed", "🏠"], ["post", "➕"], ["me", "👤"]].map(([t, ic]) => `<button class="${igTab === t ? "" : "alt"}" onclick="igGo('${t}')">${ic}</button>`).join("")}</div>`;
  let b = "";
  if (igTab === "feed") {
    b = (rwErr ? `<div class="neg">${esc(rwErr)}</div>` : "") + `<div class="stories">${[{ n: "You", face: "😎" }, ...sharedStories()].map((s, i) => `<div class="st"><div class="ring ${i ? "" : "me"}">${s.face}</div>${esc(s.n)}</div>`).join("")}</div>`
      + ig.posts.map(p => postHTML(p, -1)).join("") + sharedFeed().map(p => postHTML(p, 0)).join("");
  } else if (igTab === "post") {
    b = `<h2>New post</h2><div id="txtBox" class="photo txt" style="background:linear-gradient(135deg,${txtBg},${shade(txtBg, -22)});color:${inkFor(txtBg)}"><textarea id="txtIn" maxlength="140" rows="${Math.min(6, Math.max(2, Math.ceil(txtDraft.length / 16)))}" placeholder="Type your post here…" style="font-size:${txtSize(txtDraft)}px" oninput="txtInput(this)">${esc(txtDraft)}</textarea></div>
      <div class="mu" style="margin:2px 0 6px">Background colour</div>
      <div class="chips" style="align-items:center">${TXT_COLORS.map(c => `<button class="sw ${c === txtBg ? "on" : ""}" style="background:${c}" onclick="setBg('${c}')"></button>`).join("")}<label class="sw pick" title="Pick any colour">🎨<input type="color" value="${txtBg}" oninput="setBgLive(this.value)" onchange="setBg(this.value)"></label></div>
      ${igNote ? `<div id="igNote" class="neg" style="margin-top:6px">${esc(igNote)}</div>` : ""}<button style="width:100%;margin-top:8px" onclick="share()">Share</button>`;
  } else {
    b = `<div class="row"><div class="ring me" style="margin:0">😎</div><div style="flex:1;margin-left:10px"><b>${esc(G.name)}</b><div class="mu">${ig.posts.length} posts · ${ig.followers} followers · ${ig.following} following</div></div></div>
      <div class="tiles" style="margin-top:12px">${ig.posts.map(p => `<div class="tile ${isTxt(p) ? "txt" : ""}" style="background:linear-gradient(135deg,${p.g[0]},${p.g[1]});${isTxt(p) ? "color:" + inkFor(p.pic) : ""}">${isTxt(p) ? esc(p.cap) : p.pic}</div>`).join("") || '<div class="mu">No posts yet. Share your first one!</div>'}</div>`;
  }
  return '<button class="back" onclick="openApp(null)">‹ Home</button>' + `<h1 style="font-size:18px;margin:0 0 6px">Glimpse</h1>` + tabs + b;
}
function msgsHTML() {
  const home = '<button class="back" onclick="openApp(null)">‹ Home</button>';
  const html = home + `<h2>Messages</h2>` + (G.msgs.length ? G.msgs.map(m => `<div class="msg"><b>${esc(m.from)}</b> <span class="mu">${fmt(m.t)}</span><div>${esc(m.text)}</div>${offerHTML(m)}</div>`).join("") : `<div class="mu">Nothing yet.</div>`);
  G.msgs.forEach(m => m.read = true);
  return html;
}

// Posts live 6 real hours, then the code deletes them. With Firebase, swap purge() for a TTL on an expiresAt field.
const POST_TTL = 6 * 3600e3;
let openC = null, cDraft = "", adFilter = "all", adForm = false, adType = "job", adTitle = "", adPrice = "", adDesc = "";
const newId = () => Math.random().toString(36).slice(2);
function fixPost(p) { if (!p.id) p.id = newId(); if (!p.created) p.created = Date.now() - rnd(0, 5 * 3600e3); if (!p.coms) p.coms = p.com ? [p.com] : []; }
function purge() {
  const cut = Date.now() - POST_TTL; let ch = false;
  const keep = G.ig.feed.filter(p => p.created > cut); if (keep.length !== G.ig.feed.length) { ch = true; G.ig.feed = keep; }
  const mine = G.ig.posts.filter(p => p.created > cut);
  if (mine.length !== G.ig.posts.length) { ch = true; G.ig.posts.filter(p => p.created <= cut && p.cloud).forEach(p => window.cloud && window.cloud.deletePost(p.id).catch(() => {})); G.ig.posts = mine; }
  return ch;
}
function toggleC(id) { openC = openC === id ? null : id; cDraft = ""; render(); }
function addComment(id) {
  const t = cDraft.trim(); if (!t) return; cDraft = "";
  const mine = G.ig.posts.find(x => x.id === id), cp = rwPosts.find(x => x.id === id);
  if (cp || (mine && mine.cloud)) {   // a real post: the comment goes to the database so everyone sees it
    const c = { n: G.name.slice(0, 24), x: t.slice(0, 140), uid: window.UID, at: Date.now() };
    if (cp) cp.coms.push(c); if (mine) mine.cloudComs = (mine.cloudComs || []).concat([c]);
    if (window.cloud) window.cloud.commentPost(id, c).catch(() => {});
  } else if (mine || G.ig.feed.some(x => x.id === id)) {
    const p = mine || G.ig.feed.find(x => x.id === id); p.coms.push({ n: G.name, x: t });
  } else { (G.ig.lc[id] = G.ig.lc[id] || []).push({ n: G.name, x: t }); }   // a shared NPC post: your comment stays on your phone
  save(); render();
}
function leftLabel(p) { const m = Math.max(0, Math.ceil((p.created + POST_TTL - Date.now()) / 60000)); return Math.floor(m / 60) + "h " + (m % 60) + "m left"; }
function postHTML(p, i) {
  if (p.news) return newsHTML(p);
  if (p.event) return eventHTML(p);
  const mine = i < 0, name = mine ? G.name : p.n;
  const like = mine ? `<span class="mu">❤️ ${myLikes(p)}</span>` : `<button class="alt lk" onclick="likeIg('${p.id}')">${p.liked ? "❤️" : "🤍"} ${p.likes}</button>`;
  const cms = (mine ? myComs(p) : p.coms).map(c => `<div class="mu"><b>${esc(c.n)}</b> ${esc(c.x)}</div>`).join("");
  const box = openC === p.id ? `<div class="row"><input placeholder="Add a comment…" value="${esc(cDraft)}" oninput="cDraft=this.value"><button onclick="addComment('${p.id}')">Send</button></div>` : "";
  return `<div class="msg">${mine ? "😎" : p.face} <b>${esc(name)}</b> <span class="mu">· ${leftLabel(p)}</span>${photo(p)}<div class="row">${like}<button class="alt lk" onclick="toggleC('${p.id}')">💬 ${(mine ? myComs(p) : p.coms).length}</button></div>${isTxt(p) ? "" : `<div><b>${esc(name)}</b> ${esc(p.cap)}</div>`}${cms}${box}</div>`;
}
