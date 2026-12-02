// ---- Renting a home from another real player. The landlord lists a house in Classifieds; a tenant taps "Rent". ----
// A lease is one doc in `rentals` (its id is the listing's id, so one listing can only ever be rented once). The tenant's phone pays the
// landlord every game day through the normal money inbox, so rent is real money moving between two real players. Three missed days = evicted.
let rentBusy = false, rentAt = 0, rentNote = "";
const rentFix = () => { G.rentals = G.rentals || []; };
function rentMsg(t) { rentNote = t; render(); }

async function payRent(r) {
  try {
    await window.cloud.sendMoney(window.UID, r.landlord, r.rent, String(G.name).slice(0, 14) + " (rent)");
    G.balance -= r.rent; tx("Rent to " + r.landlordName, -r.rent, "rent"); r.missed = 0; return true;
  } catch (e) { return false; }
}
async function rentIt(lid) {
  rentFix();
  const l = allAds().find(x => x.id === lid && x.real && x.type === "rent"); if (!l || rentBusy) return;
  const rent = +l.price || 0;
  if (G.rentals.length) return rentMsg("You already rent a home. End that lease first (Property app).");
  if (!online()) return rentMsg("Multiplayer is offline. Check your connection.");
  if (isFrozen()) return rentMsg("Your account is frozen (" + frzLabel() + " left).");
  if (G.balance < rent) return rentMsg("You need " + money(rent) + " for the first day.");
  rentBusy = true; rentMsg("Renting…");
  try {
    await window.cloud.rentProperty(lid, { landlord: l.uid, landlordName: String(l.by).slice(0, 24), tenant: window.UID, tenantName: String(G.name).slice(0, 24), title: String(l.title).slice(0, 60), rent, status: "active", startedAt: Date.now() });
    const r = { id: lid, landlord: l.uid, landlordName: l.by, title: l.title, rent, since: G.t, missed: 0 }; G.rentals.push(r);
    const paid = await payRent(r); if (!paid) r.missed = 1;
    mail("Landlord", "You’re now renting “" + l.title + "” from " + l.by + " at " + money(rent) + "/day. Rent is paid every day automatically; three missed days and you’ll be evicted.");
    rentNote = "✅ It’s yours to rent. Find it in the Property app."; save();
  } catch (e) { rentNote = e && e.code === "permission-denied" ? "Someone else just rented it, or the listing was taken down." : "Couldn’t rent it: " + rWhy(e) + "."; }
  rentBusy = false; render();
}
async function endLease(id) {
  rentFix(); const r = G.rentals.find(x => x.id === id); if (!r) return;
  try { await window.cloud.endRental(id); } catch (e) { rentNote = "Couldn’t end the lease: " + rWhy(e) + "."; render(); return; }
  G.rentals = G.rentals.filter(x => x.id !== id); mail("Landlord", "You moved out of “" + r.title + "”."); save(); render();
}
// Once a game day, from dailyBiz(): pay every landlord. Not enough money or no connection counts as a missed day.
function rentDaily() {
  rentFix();
  for (const r of G.rentals.slice()) {
    if (r.busy) continue; r.busy = true;
    (async () => {
      const ok = G.balance >= r.rent && online() && await payRent(r);
      if (!ok) { r.missed = (r.missed || 0) + 1; mail("Landlord", "You missed a rent payment for “" + r.title + "” (" + r.missed + " of 3)."); }
      if (r.missed >= 3) { try { await window.cloud.endRental(r.id); } catch (e) {} G.rentals = G.rentals.filter(x => x !== r); mail("Landlord", "You were evicted from “" + r.title + "” for missing rent."); }
      r.busy = false; save(); render();
    })();
  }
}
// Every ~20 s: landlords find out who rented their house (or moved out); tenants find out if the landlord ended the lease.
async function rentTick() {
  if (!online() || !G || rentBusy || Date.now() - rentAt < 20000) return;
  rentBusy = true; rentAt = Date.now(); rentFix();
  try {
    const [asL, asT] = await Promise.all([window.cloud.rentalsFor("landlord", window.UID), window.cloud.rentalsFor("tenant", window.UID)]); let ch = false;
    for (const r of asL) {
      const tn = G.tenants.find(t => t.rid === r.id);
      if (r.status === "active" && !tn) {
        const p = G.props.find(x => x.listed === r.id && x.built && !x.tenant);
        if (!p) { await window.cloud.endRental(r.id).catch(() => {}); continue; }   // the house is no longer listed: cannot honour it
        delAd(r.id);   // takes the listing down everywhere
        p.tenant = r.tenantName; p.listed = false; G.tenants.push({ name: r.tenantName, rent: +r.rent, until: 1e12, pid: p.id, rid: r.id, real: true });
        mail("Property", r.tenantName + " rented your " + p.name + " for " + money(+r.rent) + "/day. They pay you every day, straight to your bank."); ch = true;
      } else if (r.status === "ended" && tn) {
        G.tenants = G.tenants.filter(t => t !== tn); propVacate(tn); mail("Property", tn.name + " moved out of your property. You can list it again."); ch = true;
      }
    }
    for (const t of G.rentals.slice()) { const r = asT.find(x => x.id === t.id); if (r && r.status === "ended") { G.rentals = G.rentals.filter(x => x !== t); mail("Landlord", t.landlordName + " ended your lease on “" + t.title + "”."); ch = true; } }
    if (ch) { save(); cloudPush(true); render(); }
  } catch (e) { /* try again in a bit */ }
  rentBusy = false;
}
// Shown at the top of the Property app.
function rentedHTML() {
  rentFix(); if (!G.rentals.length && !rentNote) return "";
  const rows = G.rentals.map(r => `<div class="msg"><b>${esc(r.title)}</b><div class="mu">Landlord ${esc(r.landlordName)} · ${money(r.rent)}/day${r.missed ? ` · ⚠️ ${r.missed} missed` : ""}</div><button class="alt" style="margin-top:6px" onclick="endLease('${esc(r.id)}')">Move out</button></div>`).join("");
  return `<h2>Homes you rent</h2>${rows}${rentNote ? `<div class="${rentNote.startsWith("✅") ? "pos" : "neg"}" style="margin:6px 0">${esc(rentNote)}</div>` : ""}`;
}
