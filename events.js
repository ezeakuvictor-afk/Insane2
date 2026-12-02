// ---- Big events (shown on Glimpse), account freezes and dining out ----
let dineR = null, dineTab = {}, dineNote = "";
const isFrozen = () => !!G.frozenUntil && Date.now() < G.frozenUntil;
const frzLabel = () => { const s = Math.max(0, Math.ceil((G.frozenUntil - Date.now()) / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const frzBanner = () => isFrozen() ? `<div class="msg" style="border-color:var(--bad)">🧊 Account frozen · <b class="frz">${frzLabel()}</b> left</div>` : "";
function freeze(ms) { G.frozenUntil = Date.now() + ms; }

function eventPost(icon, h, body) {
  G.ig.feed.unshift({ id: newId(), created: Date.now(), event: true, icon, h, body: body || "", likes: rnd(5, 60), liked: false, coms: [] });
  if (G.ig.feed.length > 25) G.ig.feed.length = 25;
}
function eventHTML(p) {
  return `<div class="msg" style="border-color:var(--bad)"><span class="mu">🚨 Big event · ${leftLabel(p)}</span><div style="margin:4px 0"><b>${p.icon} ${esc(p.h)}</b></div>${p.body ? `<div>${esc(p.body)}</div>` : ""}<div class="row"><button class="alt lk" onclick="likeIg('${p.id}')">${p.liked ? "❤️" : "🤍"} ${p.likes}</button></div></div>`;
}
// Runs every game minute. Returns true when the screen needs a redraw.
function eventsTick() {
  let ch = false;
  if (G.frozenUntil && Date.now() >= G.frozenUntil) { G.frozenUntil = 0; mail("First Virtual Bank", "Your account has been unfrozen. You can spend and transfer again."); ch = true; }
  return ch;
}
function npcEvent() {
  const e = pick(EV.npcEvents), fill = s => s.replace(/\{n2\}/g, pick(FIRST) + " " + pick(LAST)).replace(/\{n\}/g, pick(FIRST) + " " + pick(LAST))
    .replace(/\{amt\}/g, money(rnd(5, 120))).replace(/\{place\}/g, pick(EV.restaurants).name);
  eventPost(e.icon, fill(e.h), fill(e.body));
}

function dineGo(i) { dineR = i; dineTab = {}; dineNote = ""; render(); }
function dineAdd(i) { dineTab[i] = (dineTab[i] || 0) + 1; render(); }
function dineLess(i) { if (dineTab[i] > 1) dineTab[i]--; else delete dineTab[i]; render(); }
const dineTotal = r => Object.entries(dineTab).reduce((s, [i, q]) => s + r.menu[i][1] * q, 0);
// Ask for the bill. If you can't pay, you're kicked out, it's announced on Glimpse, and your account is frozen for 5 minutes.
function dineBill() {
  const r = EV.restaurants[dineR], total = dineTotal(r); if (!total) return;
  if (isFrozen()) { dineNote = "Your account is frozen (" + frzLabel() + " left), so the restaurant can’t take payment."; render(); return; }
  if (G.balance >= total) {
    G.balance -= total; tx("Dined at " + r.name, -total, "dining");
    G.stats.Happiness = Math.min(100, G.stats.Happiness + r.joy);
    dineNote = "✅ Paid " + money(total) + ". Great meal!";
  } else {
    freeze(5 * 60e3); G.stats.Happiness = Math.max(0, G.stats.Happiness - 10);
    eventPost("🚨", G.name + " kicked out of " + r.name, G.name + " couldn’t pay " + money(total) + " after dining at " + r.name + ". Staff escorted them out and their account is frozen for 5 minutes.");
    dineNote = "❌ You couldn’t pay " + money(total) + ". You were kicked out, it’s on Glimpse, and your account is frozen for 5 minutes.";
  }
  dineTab = {}; save(); render();
}
function dineHTML() {
  const home = '<button class="back" onclick="openApp(null)">‹ Home</button>';
  if (dineR === null) {
    return home + "<h2>Dine</h2>" + frzBanner() + (dineNote ? `<div class="msg">${esc(dineNote)}</div>` : "")
      + EV.restaurants.map((r, i) => `<button class="msg thr" onclick="dineGo(${i})"><span><b>${esc(r.name)}</b><br><span class="mu">${r.tier} · meals from ${money(Math.min(...r.menu.map(m => m[1])))}</span></span><span>›</span></button>`).join("");
  }
  const r = EV.restaurants[dineR], total = dineTotal(r);
  return '<button class="back" onclick="dineGo(null)">‹ Restaurants</button>' + `<h2>${esc(r.name)} · ${r.tier}</h2>` + frzBanner()
    + r.menu.map((m, i) => `<div class="row"><span>${esc(m[0])}<br><span class="mu">${money(m[1])}</span></span><span><button class="alt lk" onclick="dineLess(${i})">−</button> ${dineTab[i] || 0} <button class="lk" onclick="dineAdd(${i})">+</button></span></div>`).join("")
    + `<div class="msg" style="margin-top:10px"><div class="row"><span>Your tab</span><b>${money(total)}</b></div><button style="width:100%" ${total ? "" : "disabled"} onclick="dineBill()">Ask for the bill</button></div>`
    + (dineNote ? `<div class="msg">${esc(dineNote)}</div>` : "");
}
