// Firebase login hook: set window.LOGIN_NAME = user.displayName before the player is born.
function getLoginName() { return window.LOGIN_NAME || null; }
function portfolio() { return Object.entries(G.hold).reduce((s, [id, h]) => { const a = G.mkt.find(x => x.id === id); return s + (a ? h.q * px(a) : 0); }, 0); }
function dailyBiz() {
  rentDaily();   // as a tenant: pay my landlord(s)
  for (const tn of G.tenants.slice()) {
    if (tn.real) {   // a real player: they pay me from their own phone, so nothing is added here
      if (tn.notice) { window.cloud && window.cloud.endRental(tn.rid).catch(() => {}); G.tenants.splice(G.tenants.indexOf(tn), 1); propVacate(tn); mail(tn.name, "I’ve moved out as per your notice. Goodbye."); }
      continue;
    }
    G.balance += tn.rent; tx("Rent from " + tn.name, tn.rent, "tenants");
    if (tn.notice || G.t >= tn.until) { G.tenants.splice(G.tenants.indexOf(tn), 1); propVacate(tn); mail(tn.name, tn.notice ? "I’ve moved out as per your notice. Goodbye." : "I’m moving out. Thanks for being a great landlord!"); }
  }
  for (const s of G.staff.slice()) {
    // A wage you can't pay is not a job: they leave, and your balance is left alone.
    if (!isFinite(s.pay) || s.pay > Math.max(G.balance, 0)) { G.staff.splice(G.staff.indexOf(s), 1); mail(s.name, "I can’t work for a wage you can’t afford. I’ve left."); continue; }
    const net = Math.round(s.pay * (0.8 + Math.random())) - s.pay;
    G.balance += net; tx("Staff " + s.name + " (net)", net, "staff");
    if (Math.random() < .08) { G.staff.splice(G.staff.indexOf(s), 1); mail(s.name, "I quit. Found a better offer."); }
  }
}
function offerHTML(m) {
  const o = m.offer; if (!o) return "";
  const p = money(+o.price || 0);
  const terms = { rent: "Offers to rent at " + p + "/day.", job: "Wants the job. You’d pay " + p + "/day, and they earn money for you, but results vary.", advert: "Will promote you for " + p + " (one-time).", advisor: "Will advise you for " + p + " (one-time, boosts Smarts)." }[o.kind];
  if (o.state !== "open") return `<div class="mu" style="margin-top:6px">${terms} <b>${o.state === "accepted" ? "✅ Accepted" : "Declined"}</b></div>`;
  return `<div class="mu" style="margin-top:6px">${terms}</div>${o.note ? `<div class="neg">${esc(o.note)}</div>` : ""}<div style="margin-top:6px"><button onclick="offerAct('${m.id}',true)">Accept</button> <button class="alt" onclick="offerAct('${m.id}',false)">Decline</button></div>`;
}
function offerAct(id, ok) {
  const m = G.msgs.find(x => x.id === id); if (!m || m.offer.state !== "open") return;
  const o = m.offer, price = +o.price || 0;
  if (!ok) { o.state = "declined"; save(); render(); return; }
  if (o.kind === "rent") {
    const pr = G.props.find(x => x.id === o.pid);
    if (pr && pr.tenant) { o.note = "That property already has a tenant."; render(); return; }
    if (pr) { pr.tenant = o.from; pr.listed = false; }
    G.tenants.push({ name: o.from, rent: price, until: G.t + rnd(3, 10) * 1440, pid: o.pid });
    G.listings = G.listings.filter(l => l.id !== o.lid);
  }
  else if (o.kind === "job") {
    if (price > Math.max(G.balance, 0)) { o.note = "You can’t afford this wage."; render(); return; }
    G.staff.push({ name: o.from, pay: price });
  }
  else {
    if (isFrozen()) { o.note = "Account frozen (" + frzLabel() + " left)."; render(); return; }
    if (G.balance < price) { o.note = "Not enough money."; render(); return; }
    G.balance -= price; tx((o.kind === "advert" ? "Promo by " : "Advice from ") + o.from, -price, "promo");
    if (o.kind === "advert") { G.ig.followers += rnd(20, 80); G.mkt.forEach(a => { if (a.owner === "me") a.hype = Math.min(1, a.hype + .1); }); }
    else G.stats.Smarts = Math.min(100, G.stats.Smarts + 3);
  }
  o.state = "accepted"; delete o.note; save(); render();
}
function bizHTML() {
  if (!G.tenants.length && !G.staff.length) return "";
  return `<div class="msg"><b>Your income streams</b>${G.tenants.map(t => `<div class="row"><span>🏠 ${esc(t.name)}</span><span class="pos">+${money(t.rent)}/day</span></div>`).join("")}${G.staff.map(s => `<div class="row"><span>🧑‍💼 ${esc(s.name)}</span><span class="mu">wage ${money(s.pay)}/day</span></div>`).join("")}</div>`;
}
