// ---- Glimpse stock news ----
function newsPost(h, aid) { G.ig.feed.unshift({ id: newId(), created: Date.now(), news: true, h, aid, likes: rnd(0, 40), liked: false, coms: [] }); if (G.ig.feed.length > 25) G.ig.feed.length = 25; }
function marketNews() {
  let best = null, mv = 0, score = 0;
  for (const a of G.mkt) {
    if (a.hist.length < 8) continue;
    const p = (px(a) / a.hist[a.hist.length - 7] - 1) * 100, s = Math.abs(p) / (a.type === "coin" ? 12 : 2.5);
    if (s > 1 && s > score) { best = a; mv = p; score = s; }
  }
  if (!best) return;
  const x = Math.abs(mv).toFixed(1), up = mv > 0, coin = best.type === "coin", n = coin ? "$" + best.sym : best.name + " (" + best.sym + ")";
  const T = coin ? (up ? [n + " pumps " + x + "% as the hype train rolls on", n + " rips " + x + "% higher as traders pile in"] : [n + " drops " + x + "% as holders cash out", n + " sinks " + x + "%. Is the party over?"])
    : (up ? [n + " climbs " + x + "% as investors cheer", n + " surges " + x + "% on strong buzz"] : [n + " slides " + x + "% on profit worries", n + " falls " + x + "% as sellers take control"]);
  newsPost(pick(T), best.id);
}
function openAsset(id) { appOpen = "market"; mkSel = id; mkForm = false; render(); toTop(); }
function newsHTML(p) {
  const a = G.mkt.find(x => x.id === p.aid);
  return `<div class="msg"><span class="mu">📰 Market News · ${leftLabel(p)}</span><div style="margin:4px 0"><b>${esc(p.h)}</b></div><div class="row"><button class="alt lk" onclick="likeIg('${p.id}')">${p.liked ? "❤️" : "🤍"} ${p.likes}</button>${a ? `<button onclick="openAsset('${a.id}')">${a.emoji} View ${a.sym}</button>` : ""}</div></div>`;
}
