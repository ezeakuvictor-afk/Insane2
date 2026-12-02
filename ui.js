const appBadge = id => id === "msgs" ? unread() - fbUnread() : id === "fb" ? fbUnread() + rReqCount() : 0;
function phoneHTML() {
  let body;
  const back = '<button class="back" onclick="openApp(null)">‹ Home</button>';
  if (!appOpen) {
    body = `<div class="grid">${APPS.map(([id, ic, n]) => `<button class="app ${id ? "" : "soon"}" ${id ? `onclick="openApp('${id}')"` : "disabled"}>
      <div class="ic">${ic}</div>${n}${appBadge(id) ? `<span class="dot">${appBadge(id)}</span>` : ""}</button>`).join("")}</div>`;
  } else if (appOpen === "bank") {
    body = bankHTML();
  } else if (appOpen === "prop") {
    body = propHTML();
  } else if (appOpen === "world") {
    body = worldHTML();
  } else if (appOpen === "dine") {
    body = dineHTML();
  } else if (appOpen === "fb") {
    body = fbHTML();
  } else if (appOpen === "market") {
    body = marketHTML();
  } else if (appOpen === "ads") {
    body = adsHTML();
  } else if (appOpen === "jobs") {
    const cur = G.job ? `<div class="msg"><b>${esc(G.job.title)}</b><div class="row"><span class="pos">${money(G.job.pay)}/day</span>${G.job.own ? `<span class="mu">Family business</span>` : `<button class="alt" onclick="quit()">Quit</button>`}</div></div>` : `<div class="msg mu">You’re unemployed.</div>`;
    const pend = G.pending ? `<div class="msg">⏳ Application pending: <b>${esc(G.pending.t)}</b><div class="mu">Reply expected by ${fmt(G.pending.at)}</div></div>` : "";
    body = back + `<h2>Your job</h2>${cur}${pend}<h2 style="margin-top:14px">Job board</h2>` + jobBoard().map((j, i) => `<div class="msg row"><div><b>${j.t}</b><div class="mu">${esc(j.co)} · ${money(j.pay)}/day · needs Smarts ${j.req}+</div></div>
      <button onclick="apply(${i})" ${G.job || G.pending ? "disabled" : ""}>Apply</button></div>`).join("");
  } else if (appOpen === "msgs") {
    body = msgsHTML();
  } else if (false) {
    body = back + `<h2>Messages</h2>` + (G.msgs.length ? G.msgs.map(m => `<div class="msg"><b>${esc(m.from)}</b> <span class="mu">${fmt(m.t)}</span><div>${esc(m.text)}</div></div>`).join("") : `<div class="mu">No messages yet.</div>`);
  } else if (appOpen === "social") {
    body = igHTML();
  } else if (false) {
    body = back + `<h2>Social</h2>` + G.feed.map(p => `<div class="msg"><b>${esc(p.n)}</b><div>${esc(p.x)}</div></div>`).join("") + `<div class="mu">The full NPC feed goes here next.</div>`;
  }
  return `<div class="phone"><div class="status"><span class="clk">${fmt(G.t)}</span><span>📶 🔋</span></div><div class="screen">${body}</div></div>`;
}

function homeHTML() {
  const c = cls();
  const stats = Object.entries(G.stats).map(([k, v]) => `<div class="row"><span>${k}</span><div class="bar"><i style="width:${v}%"></i></div><span class="mu">${v}</span></div>`).join("");
  return `<div class="card"><div class="row"><span style="display:flex;align-items:center;gap:10px">${avatarHTML(52)}<h1>${esc(G.name)}</h1></span><span class="badge" style="background:${c.color}">${c.id} family</span></div>
      <div class="mu">Day ${day()} · <span class="clk">${fmt(G.t)}</span></div>${picUploadHTML()}</div>
    <div class="card"><h2>Balance</h2><div class="big ${G.balance < 0 ? "neg" : ""}">${money(G.balance)}</div>${frzBanner()}
      <div class="row"><span class="mu">Daily bills</span><span class="neg">-${money(dayBills().reduce((a, b) => a + b[1], 0))}/day</span></div>${dayBills().map(([k, v]) => `<div class="row mu" style="padding:0 0 0 12px"><span>${catInfo(k).ic} ${catInfo(k).name}</span><span>-${money(v)}</span></div>`).join("")}${residence().prop ? '<div class="row mu" style="padding:0 0 0 12px"><span>🏠 Rent</span><span>₦0 · you own your home</span></div>' : ""}
      <div class="row"><span class="mu">Income</span><span class="pos">${money((G.job ? G.job.pay : 0) + G.tenants.reduce((a, t) => a + t.rent, 0))}/day</span></div><div class="row"><span class="mu">Investments</span><span>${money(portfolio())}</span></div>
      <button class="alt" style="width:100%;margin-top:8px" onclick="go('phone');openApp('bank')">See where your money goes</button></div>
    <div class="card"><h2>Job</h2>${G.job ? `<b>${esc(G.job.title)}</b>` : `<span class="mu">Unemployed. Open your phone and check the Jobs app.</span>`}</div>
    <div class="card"><h2>Stats</h2>${stats}</div>
    <div class="card"><h2>Family</h2>
      ${G.parents.map((p, i) => `<div class="row"><span>${i ? "Dad" : "Mum"}</span><span class="mu">${esc(p.job)}</span></div>`).join("")}
      <div class="mu">Started with ${money(G.startBalance)}</div></div>
    <div class="mu" style="text-align:center;margin-top:10px">☁️ ${cloudLabel()}</div>
    <button class="alt" style="width:100%;margin-top:8px" onclick="signOutGame()">Sign out</button>`;
}

function render() {
  const app = document.getElementById("app"), nav = document.getElementById("nav");
  if (!G) {
    nav.classList.add("hidden");
    const ah0 = document.getElementById("appHome"); if (ah0) ah0.classList.add("hidden");
    app.innerHTML = `<div class="card center"><h1>Insane Internet</h1><p class="mu">You don’t choose your family. Most people start with almost nothing. A few are born into everything.</p><input id="nm" placeholder="Your name" maxlength="24" value="${esc(getLoginName() || "")}" style="margin-bottom:10px"><button onclick="newLife()">Be born</button></div>`;
    return;
  }
  if (G.dead) {   // game over: only "Be born again"
    nav.classList.add("hidden"); const ah1 = document.getElementById("appHome"); if (ah1) ah1.classList.add("hidden");
    app.innerHTML = deathHTML(); return;
  }
  nav.classList.remove("hidden");
  const ae = document.activeElement, fid = ae && ae.id;
  const sc = document.querySelector(".screen"), st = sc ? sc.scrollTop : 0;
  app.innerHTML = view === "phone" ? phoneHTML() : view === "place" ? placeHTML() : homeHTML();
  const sc2 = document.querySelector(".screen"); if (sc2) sc2.scrollTop = (view === "phone" && appOpen === "fb" && fbChat) ? sc2.scrollHeight : st;
  if (fid) { const fe = document.getElementById(fid); if (fe && fe.focus) { fe.focus(); try { fe.setSelectionRange(fe.value.length, fe.value.length); } catch (x) {} } }
  const ah = document.getElementById("appHome"); if (ah) ah.classList.toggle("hidden", !(view === "phone" && appOpen) && !document.body.classList.contains("vp"));   // round button to close an app without scrolling up
  document.getElementById("nh").classList.toggle("on", view === "home");
  document.getElementById("nq").classList.toggle("on", view === "place");
  document.getElementById("np").classList.toggle("on", view === "phone");
  const d = document.getElementById("ndot"), u = unread();
  d.textContent = u; d.classList.toggle("hidden", !u);
}
