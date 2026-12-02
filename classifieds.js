let adNote = "";
const AD_MAX = 1e9 / RATE;   // no listing can ask for more than ₦1,000,000,000
function adF(k) { adFilter = k; render(); }
function adT(k) { adType = k; render(); }
function delAd(id) { const l = G.listings.find(x => x.id === id); if (l && l.cloud && window.cloud) window.cloud.deleteListingAd(id).catch(() => {}); G.props.forEach(p => { if (p.listed === id) p.listed = false; }); G.listings = G.listings.filter(l => l.id !== id); save(); render(); }
function postAd() {
  if (adType === "rent") { adType = "job"; openApp("prop"); return; }  // houses are listed from the Property app
  const title = adTitle.trim(); if (!title) return;
  const price = (+adPrice || 0) / RATE; adNote = "";
  if (!isFinite(price) || price < 0) { adNote = "Enter a valid price."; render(); return; }
  if (price > AD_MAX) { adNote = "That price is too high. The most you can list is " + money(AD_MAX) + "."; render(); return; }
  if (adType === "job" && price > Math.max(G.balance, 0)) { adNote = "You can only offer a wage you can pay. Your balance is " + money(Math.max(G.balance, 0)) + "."; render(); return; }
  const l = { id: newId(), type: adType, title, price: String(price), desc: adDesc.trim(), by: G.name, mine: true };
  pubListing(l); G.listings.unshift(l); adTitle = adPrice = adDesc = ""; adForm = false;
  save(); render();
}
function adsHTML() {
  const back = '<button class="back" onclick="openApp(null)">‹ Home</button>';
  const chips = [["all", "All"], ...Object.entries(AD_TYPES).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<button class="${adFilter === k ? "" : "alt"}" onclick="adF('${k}')">${l}</button>`).join("");
  const list = allAds().filter(l => AD_TYPES[l.type] && (adFilter === "all" || l.type === adFilter)).map(l => { const t = AD_TYPES[l.type]; return `<div class="msg"><b>${t[0]} ${esc(l.title)}</b><div class="mu">${t[1]} · ${money(+l.price || 0)} ${t[2]} · ${l.mine ? "You" : (l.real ? "🌍 " : "") + esc(l.by)}</div>${l.desc ? `<div>${esc(l.desc)}</div>` : ""}${l.mine ? `<button class="alt" style="margin-top:6px" onclick="delAd('${l.id}')">Take down</button>` : ""}${!l.mine && l.real && l.type === "rent" && l.uid ? `<button style="margin-top:6px" onclick="rentIt('${esc(l.id)}')">🔑 Rent for ${money(+l.price || 0)}/day</button>` : ""}</div>`; }).join("") || '<div class="mu">Nothing here yet.</div>';
  const form = adForm ? `<div class="msg"><div class="chips">${Object.entries(AD_TYPES).map(([k, v]) => `<button class="${adType === k ? "" : "alt"}" onclick="adT('${k}')">${v[0]} ${v[1]}</button>`).join("")}</div>
    <input placeholder="Title" value="${esc(adTitle)}" oninput="adTitle=this.value"><input type="number" min="0" style="margin-top:6px" placeholder="Price in ₦ (${AD_TYPES[adType][2]})" value="${esc(adPrice)}" oninput="adPrice=this.value"><input style="margin-top:6px" placeholder="Details (optional)" value="${esc(adDesc)}" oninput="adDesc=this.value">
    ${adNote ? `<div class="neg" style="margin-top:6px">${esc(adNote)}</div>` : ""}<button style="width:100%;margin-top:8px" onclick="postAd()">Publish listing</button></div>` : `<button style="width:100%" onclick="adForm=true;render()">＋ Post a listing</button>`;
  return back + bizHTML() + `<h2>Classifieds</h2><div class="mu" style="margin-bottom:6px">Real players post jobs and homes for rent here. The Jobs app has the game’s own jobs.</div>${rwErr ? `<div class="neg">${esc(rwErr)}</div>` : ""}${rentNote ? `<div class="${rentNote.startsWith("✅") ? "pos" : "neg"}" style="margin:6px 0">${esc(rentNote)}</div>` : ""}<div class="chips">${chips}</div>${form}<div style="margin-top:8px">${list}</div>`;
}
