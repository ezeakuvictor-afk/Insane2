// ---- Finance: every money movement is tagged and counted per day ----
let TXT = null;  // set during the midnight settlement so bills land on the day that just ended
let bankTab = "days", bankDay = null, bankCat = "all", bankN = 30;
let moneyErr = "", xAcct = "", xAmt = "", xNote = "", copied = false, xCache = {};

function catInfo(id) { const c = FIN.categories[id] || FIN.categories.other; return { ic: c[0], name: c[1], color: c[2] }; }

// Record a transaction. Callers still change G.balance themselves.
function tx(text, amt, cat) {
  if (!amt) return;
  cat = cat || "other";
  const t = TXT !== null ? TXT : G.t, d = Math.floor(t / 1440) + 1;
  G.ledger.unshift({ t, text, amt, cat });
  if (G.ledger.length > 800) G.ledger.length = 800;
  const s = G.daily[d] = G.daily[d] || { in: 0, out: 0, cats: {} };
  if (amt > 0) s.in += amt; else s.out -= amt;
  s.cats[cat] = (s.cats[cat] || 0) + amt;
  const ks = Object.keys(G.daily); if (ks.length > 120) delete G.daily[Math.min(...ks.map(Number))];
}

// The day's bills, split by category (rent is paid every day).
// Living in a house you own: no rent. Electricity is what's left, and it grows with the size of the house (solar cuts it by 75%).
function elecFactor() { const R = residence(); if (!R.prop) return 1; let f = Math.min(4, Math.max(.5, tierOf(R.tier).sqm / 60)); if (R.amen.includes("solar")) f *= .25; return f; }
const elecDay = () => (dayBills().find(b => b[0] === "utilities") || [0, 0])[1];
function dayBills() { const c = cls(); return FIN.costSplit.filter(([k]) => !(k === "rent" && (residence().prop || (G.rentals || []).length))).map(([k, share]) => [k, c.cost * share * (k === "utilities" ? elecFactor() : 1)]); }
function settleBills() { for (const [k, v] of dayBills()) { G.balance -= v; tx(catInfo(k).name, -v, k); } }

// Older saves: tag untagged entries and rebuild the per-day totals.
function finFix() {
  if (!G.daily) G.daily = {};
  if (!G.ledger.some(l => !l.cat)) return;
  const guess = x => /^Paycheck/.test(x) ? "salary" : /^Money from/.test(x) ? "family" : /^(Bought|Sold)/.test(x) ? "market" : /^Launched/.test(x) ? "coins"
    : /^Rent from/.test(x) ? "tenants" : /^Staff/.test(x) ? "staff" : /^(Promo|Advice)/.test(x) ? "promo" : /^Born/.test(x) ? "start" : "other";
  G.ledger.forEach(l => { if (!l.cat) l.cat = guess(l.text); });
  G.daily = {};
  for (const l of G.ledger.slice().reverse()) {
    if (l.cat === "start") continue;
    const d = Math.floor(l.t / 1440) + 1, s = G.daily[d] = G.daily[d] || { in: 0, out: 0, cats: {} };
    if (l.amt > 0) s.in += l.amt; else s.out -= l.amt;
    s.cats[l.cat] = (s.cats[l.cat] || 0) + l.amt;
  }
}

const txTime = t => "Day " + (Math.floor(t / 1440) + 1) + " · " + fmt(t);
function txRow(l) {
  const c = catInfo(l.cat);
  return `<div class="row"><span>${c.ic} ${esc(l.text)}<br><span class="mu">${txTime(l.t)} · ${c.name}</span></span><span class="${l.amt < 0 ? "neg" : "pos"}">${l.amt > 0 ? "+" : ""}${money(l.amt)}</span></div>`;
}
function bankGo(t) { bankTab = t; render(); toTop(); }
function bankDayGo(d) { bankDay = d; render(); }
function bankFilter(c) { bankCat = c; bankN = 30; render(); }
function bankMore() { bankN += 30; render(); }

function bankHTML() {
  const days = Object.keys(G.daily).map(Number).sort((a, b) => a - b), cur = day();
  const sel = bankDay !== null && G.daily[bankDay] ? bankDay : (days.length ? days[days.length - 1] : cur);
  const head = `<button class="back" onclick="openApp(null)">‹ Home</button><h2>Bank</h2><div class="big ${G.balance < 0 ? "neg" : ""}">${money(G.balance)}</div><div class="mu">First Virtual Bank</div><div class="row" style="padding:2px 0"><span>Account no. <b>${G.acct}</b></span><button class="alt lk" onclick="copyAcct()">${copied ? "Copied ✓" : "Copy"}</button></div>`;
  const tabs = `<div class="igtabs" style="margin-top:10px">${[["days", "📊 Days"], ["history", "🧾 History"], ["send", "💸 Send"]].map(([t, l]) => `<button class="${bankTab === t ? "" : "alt"}" onclick="bankGo('${t}')">${l}</button>`).join("")}</div>`;
  let b;
  if (bankTab === "days") {
    const s = G.daily[sel] || { in: 0, out: 0, cats: {} }, i = days.indexOf(sel);
    const rows = Object.entries(s.cats).sort((a, c) => Math.abs(c[1]) - Math.abs(a[1]));
    const mx = Math.max(1, ...rows.map(r => Math.abs(r[1])));
    const items = G.ledger.filter(l => Math.floor(l.t / 1440) + 1 === sel && l.cat !== "start");
    b = `<div class="row"><button class="alt" ${i > 0 ? "" : "disabled"} onclick="bankDayGo(${days[i - 1]})">‹</button><b>Day ${sel}${sel === cur ? " (today so far)" : ""}</b><button class="alt" ${i >= 0 && i < days.length - 1 ? "" : "disabled"} onclick="bankDayGo(${days[i + 1]})">›</button></div>
      <div class="msg"><div class="row"><span>Money in</span><span class="pos">+${money(s.in)}</span></div><div class="row"><span>Money out</span><span class="neg">-${money(s.out)}</span></div><div class="row"><b>Net</b><b class="${s.in - s.out < 0 ? "neg" : "pos"}">${money(s.in - s.out)}</b></div></div>
      <h2>Where it went</h2>`
      + (rows.map(([k, v]) => { const c = catInfo(k); return `<div style="margin:6px 0"><div class="row" style="padding:0"><span>${c.ic} ${c.name}</span><span class="${v < 0 ? "neg" : "pos"}">${v > 0 ? "+" : ""}${money(v)}</span></div><div class="bar" style="max-width:100%"><i style="width:${Math.abs(v) / mx * 100}%;background:${c.color}"></i></div></div>`; }).join("") || '<div class="mu">Nothing yet for this day.</div>')
      + `<h2 style="margin-top:12px">Transactions</h2>` + (items.map(txRow).join("") || '<div class="mu">None.</div>');
  } else if (bankTab === "send") {
    const digits = xAcct.replace(/\D/g, ""), r = acctLookup(xAcct);
    const who = !digits ? "" : r ? (r.self ? '<div class="neg">That’s your own account.</div>' : `<div class="pos">✓ ${esc(r.name)}</div>`)
      : digits.length >= 10 ? (xCache[digits] ? `<div class="pos">✓ ${esc(xCache[digits].name)} (real player)</div>` : xCache[digits] === false ? '<div class="neg">Account not found.</div>' : '<div class="mu">Looking up…</div>') : `<div class="mu">${10 - digits.length} more digit${digits.length === 9 ? "" : "s"}</div>`;
    b = `<h2>Send money</h2><div class="msg"><input id="xacct" inputmode="numeric" maxlength="10" placeholder="Recipient account number" value="${esc(xAcct)}" oninput="xAcct=this.value;xLook();render()">${who}
      <input id="xamt" type="number" min="1" style="margin-top:8px" placeholder="Amount (₦)" value="${esc(xAmt)}" oninput="xAmt=this.value">
      <button style="width:100%;margin-top:8px" onclick="bankTransfer()">Send</button>${xNote ? `<div class="${xNote.startsWith("✅") ? "pos" : "neg"}" style="margin-top:6px">${esc(xNote)}</div>` : ""}</div>
      <div class="mu">Your account number is <b>${G.acct}</b>. Ask a friend for their account number (or share yours from the Friendzy 🙋 tab).</div>`;
  } else {
    const present = [...new Set(G.ledger.map(l => l.cat))];
    const chips = ["all", ...present].map(k => `<button class="${bankCat === k ? "" : "alt"} lk" onclick="bankFilter('${k}')">${k === "all" ? "All" : catInfo(k).ic + " " + catInfo(k).name}</button>`).join("");
    const list = G.ledger.filter(l => bankCat === "all" || l.cat === bankCat);
    b = `<div class="chips">${chips}</div>` + (list.slice(0, bankN).map(txRow).join("") || '<div class="mu">Nothing here.</div>')
      + (list.length > bankN ? `<button class="alt" style="width:100%;margin-top:8px" onclick="bankMore()">Show more</button>` : "");
  }
  return head + tabs + b;
}

// ---- Account numbers: every player (and NPC) gets a unique 10-digit number ----
const acctTaken = a => G && (G.acct === a || (G.pacct && Object.values(G.pacct).includes(a)) || (G.fb && G.fb.people.some(p => p.acct === a)));
function newAcct(npc) { let a; do { a = String(npc ? rnd(9e9, 9.99e9) : rnd(1e9, 8.99e9)); } while (acctTaken(a)); return a; }
function acctLookup(a) {
  a = String(a).replace(/\D/g, "");
  if (a.length !== 10) return null;
  if (a === G.acct) return { self: true };
  const p = G.fb.people.find(x => x.acct === a && !x.real);
  return p ? { kind: "friend", id: p.id, name: p.n } : null;
}
function bankTransfer() {
  const d = xAcct.replace(/\D/g, ""), r = acctLookup(xAcct), amt = (parseFloat(xAmt) || 0) / RATE;
  if (!r && xCache[d]) { sendReal(d, amt); return; }
  if (!r) xNote = "Account not found.";
  else if (r.self) xNote = "That’s your own account.";
  else if (!(amt > 0)) xNote = "Enter an amount.";
  else {
    const ok = fbPay(r.id, amt);
    if (ok) { xNote = "✅ Sent " + money(amt) + " to " + r.name; xAcct = xAmt = ""; } else xNote = moneyErr || "Couldn’t send.";
  }
  render();
}
function copyAcct() {
  try { navigator.clipboard.writeText(G.acct); } catch (e) {}
  copied = true; render(); setTimeout(() => { copied = false; render(); }, 1500);
}
// Look a 10-digit number up in the real-player directory (once per number).
function xLook() {
  const d = xAcct.replace(/\D/g, "");
  if (d.length !== 10 || acctLookup(d) || d in xCache) return;
  xCache[d] = undefined;
  if (!window.cloud) { xCache[d] = false; return; }
  window.cloud.lookupAccount(d).then(p => { xCache[d] = p || false; render(); }).catch(() => { xCache[d] = false; render(); });
}
