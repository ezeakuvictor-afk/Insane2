// ---- Friendzy: old-school friends network. Add friends, accept requests, chat. No posting. ----
let fbTab = "chats", fbChat = null, fbMsg = "", fbQ = "", fbAmt = "";
const PERS = ["friendly", "grumpy", "funny", "shy"];
const fbP = id => G.fb.people.find(p => p.id === id);
const fbUnread = () => Object.values(G.fb.unr).reduce((a, b) => a + b, 0);
function makeFb() { return { people: [], friends: [], reqs: [], sent: [], bio: "", chats: {}, unr: {} }; }
// Brings older saves (which had a status feed) up to date.
function fbFix() {
  const fb = G.fb; delete fb.posts; fb.chats = fb.chats || {}; fb.unr = fb.unr || {}; fb.cd = fb.cd || {};
  // No NPC people any more: only real players stay.
  const gone = fb.people.filter(p => !p.real).map(p => p.id); fb.people = fb.people.filter(p => p.real);
  fb.friends = fb.friends.filter(id => !gone.includes(id)); fb.reqs = []; fb.sent = fb.sent.filter(id => !gone.includes(id));
  gone.forEach(id => { delete fb.chats[id]; delete fb.unr[id]; });
}
function fbLine(p, kind) {
  return pick(FB_DATA.personalities[p.pers][kind]).replace("{job}", p.job.toLowerCase()).replace("{name}", G.name.split(" ")[0]);
}
function fbGot(pid, text) {
  const c = G.fb.chats[pid] = G.fb.chats[pid] || [];
  c.push({ me: false, text, t: G.t }); if (c.length > 60) c.shift();
  if (!(appOpen === "fb" && fbChat === pid)) G.fb.unr[pid] = (G.fb.unr[pid] || 0) + 1;
}
function fbHour() { return false; }   // real players only: nothing arrives by itself
function fbGo(t) { fbTab = t; fbChat = null; rNote = ""; render(); toTop(); if (t === "find") rSearch(); if (t === "friends") rSync(); }
function fbOpen(pid) { invNote = ""; invPick = null; moneyErr = ""; fbAmt = ""; fbChat = pid; fbMsg = ""; G.fb.unr[pid] = 0; render(); }
function fbSend() {
  const text = fbMsg.trim(), pid = fbChat; if (!text || !pid) return;
  const p = fbP(pid); fbMsg = ""; if (p && p.real) rSendText(p, text);   // rSendText adds the message to the chat itself
}
function fbUnfriend(pid) { const rp = fbP(pid); if (rp && rp.real) rUnfriend(pid); }

function fbHTML() {
  const fb = G.fb;
  if (fbChat) {
    const p = fbP(fbChat), msgs = fb.chats[fbChat] || [];
    return '<button class="back" onclick="fbGo(\'chats\')">‹ Chats</button>'
      + `<h2>${p.face} ${esc(p.n)}${rTag(p)} <span class="mu">${esc(p.job)}</span></h2><div class="mu">${p.real ? "Real player" : ""}</div>`
      + `<div>${msgs.map(m => `<div class="b ${m.me ? "me" : ""}">${esc(m.text)}${m.fail ? ' <span class="neg">· not sent</span>' : ""}</div>`).join("") || '<div class="mu">Say hi 👋</div>'}</div>`
      + `<div class="row" style="margin-top:8px"><input id="fbin" placeholder="Message…" value="${esc(fbMsg)}" oninput="fbMsg=this.value" onkeydown="if(event.key==='Enter')fbSend()"><button onclick="fbSend()">Send</button></div>` + invChatHTML(p);
  }
  const badge = t => t === "chats" && fbUnread() ? " " + fbUnread() : t === "friends" && rReqs.length ? " " + rReqs.length : "";
  const tabs = `<div class="igtabs">${[["chats", "💬"], ["friends", "👥"], ["find", "🔍"], ["me", "🙋"]].map(([t, ic]) => `<button class="${fbTab === t ? "" : "alt"}" onclick="fbGo('${t}')">${ic}${badge(t)}</button>`).join("")}</div>`;
  const friends = fb.friends.map(fbP).filter(Boolean);
  let b = "";
  if (fbTab === "chats") {
    const last = p => { const c = fb.chats[p.id]; return c && c.length ? c[c.length - 1].t : -1; };
    b = friends.sort((a, c) => last(c) - last(a)).map(p => {
      const c = fb.chats[p.id] || [], l = c[c.length - 1], u = fb.unr[p.id] || 0;
      return `<button class="msg thr" onclick="fbOpen('${p.id}')"><span>${p.face} <b>${esc(p.n)}</b>${rTag(p)}<br><span class="mu">${l ? esc((l.me ? "You: " : "") + l.text.slice(0, 34)) : "Say hi 👋"}</span></span>${u ? `<span class="dot2">${u}</span>` : ""}</button>`;
    }).join("") || '<div class="mu">No friends yet. Use 🔍 to find people.</div>';
  } else if (fbTab === "friends") {
    const rr = rReqs.map(r => `<div class="msg row"><span>😎 <b>${esc(r.name)}</b> 🌍<div class="mu">${r.handle ? "@" + esc(r.handle) : "Real player"}</div></span><span><button onclick="rAccept('${esc(r.uid)}')">Accept</button> <button class="alt" onclick="rDecline('${esc(r.uid)}')">✕</button></span></div>`).join("");
    const reqs = "";
    const list = friends.map(p => `<div class="row"><span>${p.face} ${esc(p.n)}${rTag(p)} <span class="mu">${esc(p.job)}</span></span><span><button class="alt" onclick="fbOpen('${p.id}')">Message</button> <button class="alt" onclick="fbUnfriend('${p.id}')">✕</button></span></div>`).join("");
    b = (rNote ? `<div class="${rNote.startsWith("✅") ? "pos" : "neg"}">${esc(rNote)}</div>` : "") + (rSyncErr ? `<div class="neg">Couldn’t load real friends and requests: ${esc(rSyncErr)}.</div>` : "") + `<button class="alt" style="width:100%;margin:6px 0" onclick="rSync(true)">↻ Check for new requests</button>` + (rr || reqs ? `<h2>Friend requests</h2>${rr}${reqs}` : "") + `<h2>Friends (${friends.length})</h2><div class="msg">${list || '<span class="mu">No friends yet.</span>'}</div>`;
  } else if (fbTab === "find") {
    const q = fbQ.trim().toLowerCase();
    const realRows = (rFound || []).map(r => {
      const isF = fb.friends.includes("r_" + r.uid), inc = rReqs.some(x => x.uid === r.uid);
      const st = isF ? '<span class="mu">Friends ✓</span>' : inc ? `<button onclick="rAccept('${esc(r.uid)}')">Accept</button>` : r.reqd ? '<span class="mu">Requested</span>' : `<button class="alt" onclick="rAdd('${esc(r.uid)}')">Add friend</button>`;
      return `<div class="row"><span>😎 ${esc(r.name || "Player")} 🌍 <span class="mu">${r.handle ? "@" + esc(r.handle) : ""}</span></span>${st}</div>`;
    }).join("");
    const realNote = rLoading ? '<span class="mu">Looking…</span>' : rFoundNote ? `<span class="neg">${esc(rFoundNote)}</span>` : "";
    b = `<input id="fbq" placeholder="Search by name or @username…" value="${esc(fbQ)}" oninput="fbQ=this.value;render();rSearchSoon()">`
      + (rNote ? `<div class="${rNote.startsWith("✅") ? "pos" : "neg"}" style="margin-top:8px">${esc(rNote)}</div>` : "")
      + `<h2 style="margin-top:12px">🌍 ${q ? "Real players" : "Real players online lately"}</h2><div class="msg">${realRows || realNote || '<span class="mu">No real players found.</span>'}</div>`;
  } else {
    const c = cls();
    b = `<div class="msg">${avatarHTML(48)}<b>${esc(G.name)}</b> <span class="badge" style="background:${c.color}">${c.id}</span><div class="mu">${G.job ? esc(G.job.title) : "Unemployed"} · ${friends.length} friends</div><div class="mu">Username <b>${G.handle ? "@" + esc(G.handle) : "…"}</b> · Account no. <b>${G.acct}</b></div><div class="row" style="margin-top:8px"><input id="fbh" placeholder="Change username (a-z, 0-9, _)" maxlength="16" value="${esc(rHandleIn)}" oninput="rHandleIn=this.value.toLowerCase()"><button class="alt" onclick="rSetHandle()">Change</button></div>${rHandleNote ? `<div class="${rHandleNote.startsWith("✅") ? "pos" : "mu"}">${esc(rHandleNote)}</div>` : '<div class="mu">Your name is just for show. Your @username is unique, so friends can find you.</div>'}<input style="margin-top:8px" placeholder="Write a short bio…" maxlength="80" value="${esc(G.fb.bio)}" oninput="G.fb.bio=this.value" onchange="save()"></div>`;
  }
  return '<button class="back" onclick="openApp(null)">‹ Home</button><h1 style="font-size:18px;margin:0 0 6px">Friendzy</h1>' + tabs + b;
}

// ---- Money between friends ----
function fbMoneyHTML(p) {
  return `<div class="row" style="margin-top:8px"><input id="fbamt" type="number" min="1" placeholder="Amount to send (₦)" value="${esc(fbAmt)}" oninput="fbAmt=this.value"><button onclick="fbPay('${p.id}',(parseFloat(fbAmt) || 0) / RATE)">Send</button></div>${moneyErr ? `<div class="neg">${esc(moneyErr)}</div>` : ""}`;
}
function fbPay(pid, amt) {
  amt = +amt; moneyErr = ""; if (!(amt > 0)) return false;
  const rp = fbP(pid); if (rp && rp.real) { rPay(rp, amt); return true; }
  if (isFrozen()) { moneyErr = "Your account is frozen (" + frzLabel() + " left)."; render(); return false; }
  if (amt > G.balance) { moneyErr = "You don’t have that much."; render(); return false; }
  const p = fbP(pid), fb = G.fb;
  G.balance -= amt; tx("Sent to " + p.n, -amt, "friends"); p.cash += amt;
  if (fb.friends.includes(pid)) {
    const c = fb.chats[pid] = fb.chats[pid] || []; c.push({ me: true, text: "Sent you " + money(amt) + " 💸", t: G.t });
    G.q.push({ at: G.t + rnd(2, 10), k: "fbm", pid, text: fbLine(p, "thanks") });
  } else mail(p.n, "Thanks for the money!");
  fbAmt = ""; save(); render(); return true;
}
