// ---- The economy: one index for everybody, worked out from the real clock (like the market). Jobs, pay, hiring and layoffs all follow it. ----
function economy(now) {
  const m = (now || Date.now()) / MIN;
  const e = .5 + vnoise("eco-a", m / 1800) * .32 + vnoise("eco-b", m / 420) * .12 + vnoise("eco-c", m / 90) * .04;
  const idx = Math.max(.02, Math.min(.98, e));
  return { idx, label: idx > .72 ? "🚀 Booming" : idx > .55 ? "📈 Growing" : idx > .4 ? "😐 Stable" : idx > .25 ? "📉 Slowing" : "🔻 Recession" };
}
// Job listings are generated every real hour, the same for every player. A weak economy means fewer openings and lower pay.
function jobBoard() {
  const slot = Math.floor(Date.now() / 3600e3), e = economy().idx, n = Math.max(3, Math.min(BOARD.length, Math.round(3 + e * 8)));
  return BOARD.map(b => [r01("jb" + slot + b.t), b]).sort((a, c) => a[0] - c[0]).slice(0, n)
    .map(([r, b]) => ({ base: b.pay, t: b.t, co: rpick("co" + slot + b.t, JOBCO), req: b.req, pay: Math.max(1, Math.round(b.pay * (.6 + e * .9) * (.9 + r01("pj" + slot + b.t) * .2))) }));
}
// Once a game day: a weak economy gets people sacked, a booming one gives raises. Nothing else ever fires you.
function econDaily() {
  if (!G.job) return;   // a family-business job (own) also follows the economy, but is never lost
  const e = economy().idx, f = .6 + e * .9;
  if (!G.job.base) G.job.base = G.job.pay / f;   // older saves: treat today's pay as the baseline
  const np = Math.max(1, Math.round(G.job.base * f)), old = G.job.pay; G.job.pay = np;   // salary rises and falls with the economy
  if (Math.abs(np / old - 1) >= .08) mail("HR", "Your pay has been adjusted to " + money(np) + "/day because the economy is " + economy().label.replace(/^\S+ /, "").toLowerCase() + ".");
  if (!G.job.own && e < .42 && Math.random() < Math.min(.6, (.42 - e) * 1.6)) { const t = G.job.title; G.job = null; mail("HR", "You’ve been laid off from " + t + ". The economy is weak and the company is cutting jobs."); }
}

// You can't quit the family business. Older saves that lost it (it used to have a Quit button) get one back, once.
function famJobFix() {
  if (!G || !cls().startJob) return;
  if (G.job && G.job.own) { G.famRestored = true; return; }
  if (G.job || G.pending || G.famRestored) return;
  G.famRestored = true;
  G.job = { title: pick(ELITE_JOBS) + ", " + (G.surname || "Family") + " Holdings", pay: rnd(600, 1500), own: true };
  mail("Family business", "Welcome back to the family company. Your seat at the table was never really gone.");
}
// ---- Being broke hurts: health drains every game day your balance is 0 or below, and at 0 health you die ----
function brokeDaily() {
  if (!G || G.balance > 0) return;
  G.stats.Health = Math.max(0, G.stats.Health - 5);
  if (G.stats.Health <= 30 && !G.warnedHealth) { G.warnedHealth = true; mail("Clinic", "You’re running on empty. Being broke is wrecking your health. Earn money, sell something or collect rent, fast."); }
}
function checkDeath() {
  if (!G || G.dead || G.stats.Health > 0) return false;
  G.dead = { at: G.t, cause: G.balance <= 0 ? "You couldn’t afford to stay alive." : "Your health ran out.", balance: G.balance };
  try { if (typeof IN !== "undefined" && IN) exitHome(); } catch (e) {}
  save(); cloudPush(true); render(); return true;
}
function deathHTML() {
  const d = G.dead;
  return `<div class="card center"><div style="font-size:60px">💀</div><h1>${esc(G.name)} died</h1><p class="mu">${esc(d.cause)}</p>
    <div class="msg"><div class="row"><span class="mu">Lived</span><b>${Math.floor(d.at / 1440)} days</b></div><div class="row"><span class="mu">Final balance</span><b class="${d.balance < 0 ? "neg" : ""}">${money(d.balance)}</b></div></div>
    <input id="nm" placeholder="Name for your next life" maxlength="24" value="${esc(getLoginName() || "")}" style="margin:8px 0"><button style="width:100%" onclick="newLife()">Be born again</button></div>`;
}
