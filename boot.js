// The Firebase login code (below) calls these once the player is signed in and verified.
async function startGame(uid, name) {
  SAVE_KEY = "ii_life2_" + uid; window.LOGIN_NAME = name; window.UID = uid;
  try { await dataReady; } catch (e) {
    const a = document.getElementById("auth"); a.classList.remove("hidden");
    a.innerHTML = '<div class="card center" style="max-width:420px;margin:40px auto"><h1>Couldn’t load game data</h1><p class="mu">Keep the .json files next to index.html and open the site over http, not as a file.</p></div>';
    return;
  }
  await cloudLoad(uid);
  bootGame();
  await claimMyAccount();
  ensureHandle(); rSyncAt = rDmAt = 0;
  invStart();
}
function stopGame() { invStop(); G = null; window.UID = null; cloudDirty = false; render(); }
function bootGame() {
  try { G = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (e) { G = null; }
  view = "home"; appOpen = null; ensure(); famJobFix();
  // Catch up on time that passed while the tab was closed, then run the live clock.
  if (G) { const mins = Math.min(Math.floor((Date.now() - G.last) / 1000), 10080); for (let i = 0; i < mins; i++) tick(); }
  render();
  if (!window.__loop) window.__loop = setInterval(() => {
    if (!G) return;
    cloudPush(); worldTick();
    if (tick()) { save(); render(); }
    else { document.querySelectorAll(".clk").forEach(e => e.textContent = fmt(G.t)); document.querySelectorAll(".frz").forEach(e => e.textContent = isFrozen() ? frzLabel() : "0:00"); if (G.t % 10 === 0) save(); }
  }, 1000);
}
setTimeout(() => { if (!window.__authReady) document.getElementById("auth").innerHTML = '<div class="card center" style="max-width:420px;margin:40px auto"><h1>Can’t reach Firebase</h1><p class="mu">Check your connection and the Firebase config in this file.</p></div>'; }, 8000);

// ---- Cloud saves (Firestore). The local save stays the fast copy; the cloud copy follows every ~20 seconds. ----
let cloudDirty = false, cloudStatus = "saving", cloudAt = 0, cloudBusy = false;
const cloudLabel = () => cloudStatus === "synced" ? "Cloud save synced" + (cloudAt ? " · " + new Date(cloudAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "")
  : cloudStatus === "offline" ? "Cloud save offline: saved on this device" : "Saving to the cloud…";
async function cloudLoad(uid) {
  if (!window.cloud) { cloudStatus = "offline"; return; }
  try {
    const remote = await window.cloud.loadSave(uid);
    const local = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    // the newer copy wins
    if (remote && (!local || (JSON.parse(remote.data).last || 0) >= (local.last || 0))) localStorage.setItem(SAVE_KEY, remote.data);
    cloudStatus = "synced"; cloudAt = Date.now();
  } catch (e) { cloudStatus = "offline"; }
}
async function cloudPush(force) {
  if (!window.cloud || !G || !window.UID || cloudBusy || (!cloudDirty && !force)) return;
  if (!force && Date.now() - cloudAt < 20000) return;
  cloudBusy = true;
  try { await window.cloud.writeSave(window.UID, JSON.stringify(G)); cloudDirty = false; cloudAt = Date.now(); cloudStatus = "synced"; }
  catch (e) { cloudStatus = "offline"; }
  finally { cloudBusy = false; }
}
// Reserve this player's account number (picks a new one if someone else already holds it) and publish their profile.
async function claimMyAccount() {
  if (!window.cloud || !G || !window.UID || G.claimed) return;
  try {
    for (let i = 0; i < 6; i++) { if (await window.cloud.claimAccount(window.UID, G.acct)) break; G.acct = newAcct(); }
    await pubProfile();
    G.claimed = true; save(); render();
  } catch (e) { /* tried again next time the game starts */ }
}
if (typeof document.addEventListener === "function") document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") cloudPush(true); });
if (typeof window.addEventListener === "function") window.addEventListener("pagehide", () => cloudPush(true));
