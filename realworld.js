// Real players' Glimpse posts and Classifieds listings, shared through Firestore. The NPC side of the shared world is in shared.js.
let rwPosts = [], rwAds = [], rwAt = 0, rwChanged = false, rwBusy = false, rwErr = "";   // rwErr: why other players can't see/share something right now

function pubPost(p) {
  if (!window.cloud || !window.UID) { rwErr = "You’re not connected, so other players can’t see your posts yet."; return; }
  p.cloud = true;
  window.cloud.publishPost({ id: p.id, uid: window.UID, name: G.name.slice(0, 24), pic: p.pic, cap: p.cap.slice(0, 140), k: Math.round(G.stats.Looks + G.stats.Charisma), likes: 0, coms: [], createdAt: p.created })
    .catch(e => { p.cloud = false; rwErr = "Other players can’t see your post: " + rWhy(e) + "."; if (appOpen === "social") render(); });
}
function pubListing(l) {
  if (!window.cloud || !window.UID ) { rwErr = "You’re not connected, so other players can’t see your listing yet."; return; }
  l.cloud = true;
  window.cloud.publishListing({ id: l.id, uid: window.UID, name: G.name.slice(0, 24), type: l.type, title: l.title.slice(0, 60), price: +l.price || 0, desc: (l.desc || "").slice(0, 120), createdAt: Date.now() })
    .catch(e => { l.cloud = false; rwErr = "Other players can’t see your listing: " + rWhy(e) + "."; if (appOpen === "ads") render(); });
}

// Called every game tick. Fetches at most every 15 s while Glimpse or Classifieds is open, otherwise once a minute.
function rwTick() {
  mapTick();
  const hot = appOpen === "social" || appOpen === "ads";
  if (window.cloud && window.UID && !rwBusy && Date.now() - rwAt > (hot ? 15000 : 60000)) rwSync();
  const ch = rwChanged && hot; if (ch) rwChanged = false; return ch;
}
async function rwSync() {
  rwBusy = true; rwAt = Date.now();
  try {
    const [p, l] = await Promise.all([window.cloud.fetchPosts(Date.now() - POST_TTL), window.cloud.fetchListings(Date.now() - 3 * 864e5)]);
    rwPosts = p; rwAds = l;
    for (const m of G.ig.posts) if (m.cloud) { const d = p.find(x => x.id === m.id); if (d) { m.cloudLikes = d.likes; m.cloudComs = d.coms || []; } }
    rwChanged = true; rwErr = "";
    for (const m of G.ig.posts) if (!m.cloud && Date.now() - m.created < POST_TTL) pubPost(m);   // send anything that failed earlier
    for (const l of G.listings) if (l.mine && !l.cloud) pubListing(l);
  } catch (e) { rwErr = "Can’t load other players’ posts and listings: " + rWhy(e) + "."; rwChanged = true; } finally { rwBusy = false; }
}

// What a post shows. Likes and a few comments come from the post's id and age, so every player sees the same numbers; real likes and comments are added on top.
const myLikes = p => p.cloud ? ambientLikes(p.id, p.created, G.stats.Looks + G.stats.Charisma) + (p.cloudLikes || 0) : p.likes;
const myComs = p => p.cloud ? ambientComs(p.id, p.created).concat(p.cloudComs || []) : p.coms;

// The whole Glimpse feed, newest first: shared NPC posts, shared market news, other real players' posts, and your own life events.
function sharedFeed() {
  const L = G.ig.liked || {}, mineIds = new Set(G.ig.posts.map(p => p.id));
  const real = rwPosts.filter(d => !mineIds.has(d.id)).map(d => ({
    id: d.id, created: d.createdAt, n: d.name, face: "😎", g: gOf(d.pic), pic: d.pic, cap: d.cap, real: true,
    likes: ambientLikes(d.id, d.createdAt, d.k) + (d.likes || 0), liked: !!L[d.id], coms: ambientComs(d.id, d.createdAt).concat(d.coms || [])
  }));
  return [...sharedPosts(), ...sharedNews(), ...real, ...G.ig.feed].sort((a, b) => b.created - a.created);
}

// Every ad you can see: yours, real players', and the shared NPC ads.
function allAds() {
  const mine = new Set(G.listings.map(l => l.id));
  const real = rwAds.filter(d => d.uid !== window.UID && !mine.has(d.id)).map(d => ({ id: d.id, type: d.type, title: d.title, price: String(d.price), desc: d.desc, by: d.name, uid: d.uid, mine: false, real: true }));
  return [...G.listings, ...real, ...sharedAds()];
}
