// ---- My place: an isometric picture of your home and properties, drawn as SVG (no game engine) ----
let plSel = "home", plInvite = false, plNote = "";
const ISO = { N: 8, S: 24, OX: 180, OY: 84 };
const isoP = (x, y, z) => [ISO.OX + (x - y) * 0.866 * ISO.S, ISO.OY + (x + y) * 0.5 * ISO.S - z * ISO.S];
const pts = a => a.map(p => isoP(p[0], p[1], p[2]).map(n => n.toFixed(1)).join(",")).join(" ");
const poly = (a, fill, extra) => `<polygon points="${pts(a)}" fill="${fill}" ${extra || ""}/>`;
const SKY = { day: ["#bfe3ff", "#eaf7ff"], dusk: ["#f2a679", "#fcd9a6"], night: ["#161d3a", "#2d3a66"] };
function skyState() { const h = Math.floor((G.t % 1440) / 60); return h >= 19 || h < 6 ? "night" : h >= 17 || h < 8 ? "dusk" : "day"; }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * (1 + k))));
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, "0")).join("");
}
// A box: left face, right face, top. (x, y, z) is the back corner; w along x, d along y, h up.
function box(x, y, z, w, d, h, cl, cr, ct) {
  return poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], cl)
    + poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], cr)
    + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], ct);
}
function tree(x, y, col) {
  const [bx, by] = isoP(x, y, 0), [cx, cy] = isoP(x, y, 1.3);
  return `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(cy + 6).toFixed(1)}" stroke="#7a5230" stroke-width="3"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="11" fill="${col}"/>`;
}
const seg = (x1, y1, x2, y2) => { const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1))); return Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]); };
function fenceLine(a, col) {
  const f = (x, y, z) => isoP(x, y, z).map(n => n.toFixed(1));
  return a.map(p => { const [x1, y1] = f(p[0], p[1], 0), [x2, y2] = f(p[0], p[1], .55); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="2"/>`; }).join("")
    + `<polyline points="${a.map(p => f(p[0], p[1], .42).join(",")).join(" ")}" fill="none" stroke="${col}" stroke-width="1.5"/>`;
}
function person(face, name, x, y, bubble) {
  const [sx, sy] = isoP(x, y, 0);
  let s = `<ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="9" ry="3.5" fill="rgba(0,0,0,.25)"/><text x="${sx.toFixed(1)}" y="${(sy - 2).toFixed(1)}" font-size="22" text-anchor="middle">${face}</text>`
    + `<text x="${sx.toFixed(1)}" y="${(sy + 10).toFixed(1)}" font-size="8" text-anchor="middle" fill="#fff" stroke="rgba(0,0,0,.55)" stroke-width=".5" paint-order="stroke">${esc(name)}</text>`;
  if (bubble) {
    const t = bubble.slice(0, 30), bw = Math.min(160, t.length * 4.6 + 14), bx = Math.max(4, Math.min(356 - bw, sx - bw / 2));
    s += `<rect x="${bx.toFixed(1)}" y="${(sy - 54).toFixed(1)}" width="${bw.toFixed(1)}" height="20" rx="8" fill="#fff" stroke="#bbb"/><text x="${(bx + bw / 2).toFixed(1)}" y="${(sy - 40).toFixed(1)}" font-size="8.5" text-anchor="middle" fill="#222">${esc(t)}</text>`;
  }
  return s;
}
const faceFor = name => FACES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % FACES.length];

// b: { tier, amen[], built, progress, tenant, notice, guests[], me }
function sceneSVG(b) {
  const T = tierOf(b.tier), st = skyState(), sky = SKY[st], night = st === "night";
  const lit = st === "day" ? "#9ec9e8" : st === "dusk" ? "#ffe9a8" : "#ffe08a", dim = night ? -.4 : st === "dusk" ? -.12 : 0;
  const N = ISO.N, w = T.w, d = T.d, H = b.built ? T.h : Math.max(.3, T.h * (b.progress || 0));
  const x0 = (N - w) / 2, y0 = (N - d) / 2 - .4, cx = x0 + w / 2;
  const wallL = shade(T.wall, dim), wallR = shade(T.wall, dim - .16), roof = shade(T.wall, dim - .3), has = id => (b.amen || []).includes(id);
  let s = `<svg viewBox="0 0 360 300" style="width:100%;height:auto;border-radius:14px;display:block" role="img" aria-label="Isometric view of the ${esc(T.name)}">`
    + `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="360" height="300" fill="url(#sky)"/>`
    + `<text x="34" y="46" font-size="26">${night ? "🌙" : st === "dusk" ? "🌇" : "☀️"}</text>`
    + (night ? [[70, 22], [120, 52], [250, 30], [315, 62], [205, 18]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="1.3" fill="#fff"/>`).join("") : "");
  // ground
  s += poly([[0, N, 0], [N, N, 0], [N, N, -.4], [0, N, -.4]], shade("#6b4f2a", dim)) + poly([[N, 0, 0], [N, N, 0], [N, N, -.4], [N, 0, -.4]], shade("#54401f", dim));
  s += poly([[0, 0, 0], [N, 0, 0], [N, N, 0], [0, N, 0]], shade("#7fc47f", dim), 'stroke="rgba(0,0,0,.25)"');
  for (let i = 1; i < N; i++) s += `<polyline points="${pts([[i, 0, 0], [i, N, 0]])}" stroke="rgba(255,255,255,.14)" fill="none"/><polyline points="${pts([[0, i, 0], [N, i, 0]])}" stroke="rgba(255,255,255,.14)" fill="none"/>`;
  s += poly([[cx - .4, y0 + d, .02], [cx + .4, y0 + d, .02], [cx + .4, N, .02], [cx - .4, N, .02]], shade("#d8c9a8", dim));
  if (b.tier === "mansion") s += poly([[4.9, 6, .02], [7.2, 6, .02], [7.2, 7.4, .02], [4.9, 7.4, .02]], night ? "#2f6f9a" : "#6ec6f0", 'stroke="#fff"');
  const leaf = shade("#3f9b4a", night ? -.45 : dim);
  s += tree(.9, 1, leaf) + tree(7, 1.3, leaf);
  if (has("fence")) { const fc = shade("#8a6a44", dim); s += fenceLine(seg(0, .15, N, .15), fc) + fenceLine(seg(.15, 0, .15, N), fc); }
  // the building
  if (!b.built) {
    s += `<g opacity=".6">${box(x0, y0, 0, w, d, H, wallL, wallR, roof)}</g>`;
    const sc = "#c28a2c", cs = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    s += cs.map(c => `<polyline points="${pts([[c[0], c[1], 0], [c[0], c[1], T.h]])}" stroke="${sc}" stroke-width="2" fill="none"/>`).join("");
    for (const z of [T.h * .5, T.h]) s += `<polyline points="${pts([...cs, cs[0]].map(c => [c[0], c[1], z]))}" stroke="${sc}" stroke-width="1.3" fill="none"/>`;
    const [lx, ly] = isoP(cx, y0 + d / 2, T.h + .6);
    s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11" text-anchor="middle" fill="#fff" stroke="rgba(0,0,0,.6)" stroke-width=".6" paint-order="stroke">🏗️ ${Math.round((b.progress || 0) * 100)}%</text>`;
  } else {
    s += box(x0, y0, 0, w, d, H, wallL, wallR, roof);
    const floors = Math.max(1, Math.round(H / 1.6)), fh = H / floors;
    const L = (u, z) => [x0 + u, y0 + d, z], R = (u, z) => [x0 + w, y0 + u, z];
    const win = (F, u0, u1, z0, z1) => poly([F(u0, z0), F(u1, z0), F(u1, z1), F(u0, z1)], lit, 'stroke="rgba(0,0,0,.35)" stroke-width=".6"');
    for (let f = 0; f < floors; f++) {
      const z0 = f * fh + fh * .35, z1 = f * fh + fh * .72;
      const nl = Math.max(1, Math.floor(w / 1.3)), sl = w / nl;
      for (let i = 0; i < nl; i++) { const c = (i + .5) * sl; if (f === 0 && Math.abs(c - w / 2) < .65) continue; s += win(L, c - .25, c + .25, z0, z1); }
      const nr = Math.max(1, Math.floor(d / 1.3)), sr = d / nr;
      for (let i = 0; i < nr; i++) { const c = (i + .5) * sr; s += win(R, c - .25, c + .25, z0, z1); }
    }
    const dh = Math.min(1.1, H * .6);
    s += poly([L(w / 2 - .32, 0), L(w / 2 + .32, 0), L(w / 2 + .32, dh), L(w / 2 - .32, dh)], shade("#6b4423", dim));
    if (has("solar")) for (let i = 0; i < Math.min(3, Math.floor(w / 1.3)); i++) { const xa = x0 + .5 + i * 1.05, ya = y0 + d / 2 - .3; s += poly([[xa, ya, H], [xa + .8, ya, H], [xa + .8, ya + .6, H], [xa, ya + .6, H]], "#27408b", 'stroke="#9db4ff" stroke-width=".7"'); }
    if (has("water")) s += box(x0 + .35, y0 + .35, H, .6, .6, .9, shade("#5aa9d6", dim), shade("#4a8fb8", dim), shade("#7cc0e6", dim));
    if (has("gen")) { s += box(x0 + w + .35, y0 + .4, 0, .8, .6, .6, shade("#8a8f98", dim), shade("#6f747c", dim), shade("#a7acb5", dim)); const [gx, gy] = isoP(x0 + w + .75, y0 + .7, .65); s += `<text x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" font-size="10" text-anchor="middle">⚡</text>`; }
    if (!b.tenant && !b.me) { // FOR RENT sign
      const [px, py] = isoP(cx - 1.8, N - 1.2, 0), [qx, qy] = isoP(cx - 1.8, N - 1.2, 1);
      s += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${qx.toFixed(1)}" y2="${qy.toFixed(1)}" stroke="#7a5230" stroke-width="2"/><rect x="${(qx - 21).toFixed(1)}" y="${(qy - 12).toFixed(1)}" width="42" height="14" rx="2" fill="#fff" stroke="#d33"/><text x="${qx.toFixed(1)}" y="${(qy - 2).toFixed(1)}" font-size="8" font-weight="700" text-anchor="middle" fill="#d33">FOR RENT</text>`;
    }
  }
  s += tree(.9, 7, leaf);
  if (has("fence")) { const fc = shade("#8a6a44", dim); s += fenceLine(seg(0, N - .15, cx - .8, N - .15), fc) + fenceLine(seg(cx + .8, N - .15, N, N - .15), fc) + fenceLine(seg(N - .15, 0, N - .15, N), fc); }
  // people
  const ppl = [];
  if (b.me) ppl.push({ f: "😎", n: "You", x: cx + .9, y: y0 + d + .45 });
  const spots = [[cx - 1.3, y0 + d + 1.0], [cx + .2, y0 + d + 1.5], [cx + 1.6, y0 + d + 1.1], [cx - 2.3, y0 + d + 1.6]];
  (b.guests || []).slice(0, 4).forEach((g, i) => { const p = fbP(g.pid); if (p) ppl.push({ f: p.face, n: p.n.split(" ")[0], x: spots[i][0], y: spots[i][1], bub: g.line }); });
  if (b.tenant && b.built) ppl.push({ f: faceFor(b.tenant), n: b.tenant.split(" ")[0], x: cx - .6, y: y0 + d + .5, bub: b.notice ? "📜 Notice received" : "" });
  ppl.sort((a, c) => (a.x + a.y) - (c.x + c.y)).forEach(p => { s += person(p.f, p.n, p.x, p.y, p.bub); });
  return s + `</svg>`;
}

function plGo(id) { plSel = id; plInvite = false; plNote = ""; render(); }
function plInviteToggle() { plInvite = !plInvite; render(); }
function invite(pid) {
  if (G.invited.includes(pid) || G.visits.some(v => v.pid === pid) || G.visits.length >= 4) return;
  G.invited.push(pid); G.q.push({ at: G.t + rnd(5, 40), k: "visit", pid });
  const c = G.fb.chats[pid] = G.fb.chats[pid] || []; c.push({ me: true, text: "Come over to my place! 🏠", t: G.t });
  plInvite = false; save(); render();
}
function homeFix() { G.visits = []; G.invited = []; G.home = G.home || { cd: {}, outfit: 0 }; if (!G.home.seed) G.home.seed = rnd(1, 2e9); }
// A friend answers an invitation (personality decides), arrives, and stays for a couple of game hours.
function visitArrive(pid) {
  const p = fbP(pid); G.invited = G.invited.filter(x => x !== pid);
  if (!p || !G.fb.friends.includes(pid)) return;
  if (Math.random() < { friendly: .9, funny: .8, shy: .5, grumpy: .3 }[p.pers] && G.visits.length < 4) {
    G.visits.push({ pid, until: G.t + rnd(90, 180), line: fbLine(p, "visit") });
    G.stats.Happiness = Math.min(100, G.stats.Happiness + 4);
    fbGot(pid, "I’m at your door! 🚪");
  } else fbGot(pid, fbLine(p, "busy"));
}
function visitsTick() {
  let ch = false;
  for (const v of G.visits.slice()) if (G.t >= v.until) { G.visits.splice(G.visits.indexOf(v), 1); const p = fbP(v.pid); if (p) fbGot(v.pid, fbLine(p, "bye")); ch = true; }
  return ch;
}
function treatGuests() {
  const cost = 6 * G.visits.length; plNote = "";
  if (!cost) return;
  if (isFrozen()) { plNote = "Your account is frozen (" + frzLabel() + " left)."; render(); return; }
  if (cost > G.balance) { plNote = "You can’t afford snacks right now."; render(); return; }
  G.balance -= cost; tx("Snacks for guests", -cost, "dining");
  G.visits.forEach(v => { v.line = pick(["This is delicious! 😋", "Best host ever!", "You’re spoiling us 😄"]); });
  G.stats.Happiness = Math.min(100, G.stats.Happiness + 3); save(); render();
}

function placeHTML() {
  if (plSel !== "home" && !G.props.find(p => p.id === plSel)) plSel = "home";
  const chips = `<div class="chips"><button class="${plSel === "home" ? "" : "alt"} lk" onclick="plGo('home')">🏠 My home</button>${G.props.map(p => `<button class="${plSel === p.id ? "" : "alt"} lk" onclick="plGo('${p.id}')">🏘️ ${esc(p.name)}</button>`).join("")}</div>`;
  let svg, info;
  if (plSel === "home") {
    const R = residence(), t = tierOf(R.tier), am = R.amen.map(a => amenOf(a).name);
    svg = sceneSVG({ tier: R.tier, amen: R.amen, built: true, progress: 1, guests: G.visits, me: true });
    info = `<div class="msg"><b>Your home · ${esc(t.name)}</b><div class="mu">${specText(t)}${am.length ? " · " + esc(am.join(", ")) : ""}</div><div class="mu">${R.prop ? "You own this home: rent is ₦0. Electricity (about " + money(elecDay()) + "/day) is what’s left." : "Your rent is part of your daily bills."}</div></div>${frzBanner()}
      <button style="width:100%;margin:8px 0" onclick="enterHome()">🚪 Go inside your home</button>${plNote ? `<div class="neg">${esc(plNote)}</div>` : ""}`;
  } else {
    const p = G.props.find(x => x.id === plSel), t = tierOf(p.tier), tn = G.tenants.find(x => x.pid === p.id);
    const prog = p.built ? 1 : Math.max(0, 1 - (p.readyAt - G.t) / (t.hours * 60));
    svg = sceneSVG({ tier: p.tier, amen: p.amen, built: p.built, progress: prog, tenant: tn ? tn.name : null, notice: tn && tn.notice });
    const status = !p.built ? "🏗️ Under construction" : G.homeId === p.id ? "🏠 Your home" : tn ? `✅ Rented by ${esc(tn.name)} · ${money(tn.rent)}/day${tn.notice ? " · ⚠️ notice served" : ""}` : p.forSale ? "🏷️ On the player market" : p.listed ? "📢 Listed, waiting for offers" : "🔑 Vacant";
    info = `<div class="msg"><b>${esc(p.name)}</b><div class="mu">${specText(t)}${p.amen.length ? " · " + esc(p.amen.map(a => amenOf(a).name).join(", ")) : ""}</div><div style="margin:4px 0">${status}</div></div>
      ${p.built && !tn && !p.forSale ? `<button style="width:100%;margin-bottom:6px" onclick="enterHouse('${p.id}')">🚪 Go inside</button>` : ""}<div class="mu" style="margin-bottom:6px">Built by ${esc(p.builder ? p.builder.name : "You")} · 🛋️ ${(p.furn || []).length} furniture</div>
      <button class="alt" style="width:100%" onclick="go('phone');openApp('prop')">Manage in the Property app</button>`;
  }
  return `<div class="card"><h2>My place</h2>${chips}${svg}${info}</div>`;
}
