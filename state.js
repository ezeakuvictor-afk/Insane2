let G = null, view = "home", appOpen = null;
let SAVE_KEY = "ii_life2_guest";
const save = () => { if (!G) return; G.last = Date.now(); cloudDirty = true; try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) {} };
const cls = () => CLASSES.find(c => c.id === G.cls);
const day = () => Math.floor(G.t / 1440) + 1;
const fmt = t => { const m = t % 1440, h = Math.floor(m / 60); return ((h % 12) || 12) + ":" + String(m % 60).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM"); };
const unread = () => G.msgs.filter(m => !m.read).length + (G.fb ? fbUnread() : 0);
const mail = (from, text) => G.msgs.unshift({ from, text, t: G.t, read: false });

// One game minute. Returns true when something changed that needs a full redraw.
function tick() {
  if (G.dead) return false;
  G.t++; let dirty = false;
  if (G.pending && G.t >= G.pending.at) {
    const j = G.pending, chance = Math.max(.05, Math.min(.95, (.5 + (G.stats.Smarts - j.req) / 100 + G.stats.Charisma / 500) * (.45 + economy().idx * .9)));
    if (Math.random() < chance) { G.job = { title: j.t + (j.co ? " · " + j.co : ""), pay: j.pay, base: j.base }; mail(j.t + " HR", "Good news! You got the job as " + j.t + ". Pay: " + money(j.pay) + "/day."); }
    else mail(j.t + " HR", "Thanks for applying. We went with someone else for the " + j.t + " role.");
    G.pending = null; dirty = true;
  }
  for (const e of G.q.filter(e => G.t >= e.at)) { run(e); dirty = true; }
  if (purge() && appOpen === "social") dirty = true;
  if (propTick()) dirty = true;
  if (eventsTick()) dirty = true;
  if (visitsTick()) dirty = true;
  if (G.t % 10 === 0) { stepMarket(); if (appOpen === "market" && !mkForm) dirty = true; }
  if (G.t % 60 === 0 && fbHour()) dirty = true;
  G.q = G.q.filter(e => G.t < e.at);
  if (rwTick()) dirty = true;
  if (G.t % 1440 === 0) {
    TXT = G.t - 1;
    if (G.job) { G.balance += G.job.pay; tx("Paycheck: " + G.job.title, G.job.pay, "salary"); }
    settleBills();
    dailyBiz();
    propDaily();
    brokeDaily();
    TXT = null;
    G.stats.Happiness = Math.max(0, Math.min(100, G.stats.Happiness + (G.balance < 0 ? -4 : G.job ? 1 : -1)));
    econDaily();
    dirty = true;
  }
  if (checkDeath()) dirty = true;
  return dirty;
}

function apply(i) {
  if (G.job || G.pending) return;
  const j = jobBoard()[i]; if (!j) return; G.pending = { ...j, at: G.t + rnd(90, 240) };
  mail(j.t + " HR", "We received your application. We’ll get back to you soon."); save(); render();
}
function quit() { if (G.job && G.job.own) return; G.job = null; save(); render(); }
function go(v) { view = v; appOpen = null; render(); }
function openApp(a) { if (a === "map") { if (document.body.classList.contains("vp")) return; openMap(); return; } appOpen = a; thread = null; mkSel = null; mkForm = false; fbTab = "chats"; fbChat = null; igTab = "feed"; bankTab = "days"; bankDay = null; bankCat = "all"; bankN = 30; moneyErr = ""; xNote = ""; dineR = null; dineTab = {}; dineNote = ""; pNote = ""; sellOpen = null; sellNote = ""; if (a === "world") worldOpen(); render(); toTop(); }
function newLife() { const el = document.getElementById("nm"), typed = ((el && el.value) || getLoginName() || "").trim(); const keep = G && G.handle; G = bornAgain(); if (typed) G.name = typed.slice(0, 24); if (keep) G.handle = keep; ensure(); save(); claimMyAccount().then(ensureHandle); rSyncAt = rDmAt = 0; view = "home"; appOpen = null; render(); }

const APPS = [
  ["bank", "🏦", "Bank"], ["jobs", "💼", "Jobs"], ["msgs", "💬", "Messages"], ["social", "📸", "Glimpse"],
  ["map", "🗺️", "Maps"], ["ads", "📢", "Classifieds"], ["dine", "🍽️", "Dine"], ["fb", "👥", "Friendzy"], ["prop", "🏠", "Property"], [null, "🚕", "Rides"], ["market", "📈", "Market"], ["world", "🌍", "World"]
];
