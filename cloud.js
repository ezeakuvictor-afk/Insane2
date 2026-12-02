// Firestore access for the game. Exposed as window.cloud once auth.js calls initCloud(app).
// Collections:
//   saves/{uid}               the player's whole save, stored as one JSON string
//   accounts/{acct}           reserves a 10-digit account number for one uid (no two players can share one)
//   players/{uid}             public profile: name, account number, family class, net worth (for the rich list)
//   houses/{id}               a house one player has put up for sale to other players
//   inbox/{uid}/items/{id}    money waiting for a player: transfers from other players and payouts for houses they sold
//   handles/{handle}          reserves a unique @username for one uid (the display name can still be anything)
//   friendReqs/{toUid}/items/{fromUid}   a pending friend request (doc id = the sender)
//   friendships/{uidA_uidB}   an accepted friendship (uids sorted, so there is one doc per pair)
//   posts/{id}                a Glimpse post by a real player, seen by everyone for 6 hours (likes and comments live on the doc)
//   listings/{id}             a Classifieds listing by a real player, seen by everyone until they take it down
//   plots/{uid}               the houses a player owns and where they sit on the world map
//   presence/{venue_uid}      who is standing where on the Party House and University floors right now (deleted when they leave)
//   rentals/{listingId}       a lease between two real players (landlord, tenant, rent per day, active or ended)
//   pics/{uid}                a player's small profile picture, shown on the Party House and University floors
//   dms/{toUid}/items/{id}    text messages waiting for a player (friends only); pulled and deleted like the inbox
//   invites/{host_guest}      an invitation to a friend's house (pending, then accepted or declined by the guest); deleted when answered or when the host leaves

import { getFirestore, doc, getDoc, setDoc, deleteDoc, runTransaction, writeBatch, updateDoc, increment, arrayUnion, collection, query, where, orderBy, limit, getDocs, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export function initCloud(app) {
  const db = getFirestore(app);
  window.cloud = {
    async loadSave(uid) {
      const s = await getDoc(doc(db, "saves", uid));
      return s.exists() ? s.data() : null;
    },
    async writeSave(uid, data) {
      await setDoc(doc(db, "saves", uid), { data, updatedAt: Date.now() });
    },
    // true if the number is now yours (or already was), false if someone else holds it
    async claimAccount(uid, acct) {
      return runTransaction(db, async tx => {
        const ref = doc(db, "accounts", acct), s = await tx.get(ref);
        if (s.exists()) return s.data().uid === uid;
        tx.set(ref, { uid });
        return true;
      });
    },
    async publishProfile(uid, p) {
      const d = { name: p.name, acct: p.acct, cls: p.cls, worth: Math.round(p.worth || 0), updatedAt: serverTimestamp() };   // server time, so phones with a wrong clock still agree on who is active
      if (p.handle) { d.handle = p.handle; d.nameLower = String(p.name).toLowerCase().slice(0, 24); }
      await setDoc(doc(db, "players", uid), d);
    },
    // true if @handle is now yours (or already was). Passing your old handle frees it in the same step.
    async claimHandle(uid, handle, oldHandle) {
      return runTransaction(db, async tx => {
        const ref = doc(db, "handles", handle), oref = oldHandle && oldHandle !== handle ? doc(db, "handles", oldHandle) : null;
        const s = await tx.get(ref), os = oref ? await tx.get(oref) : null;
        if (s.exists()) return s.data().uid === uid;
        tx.set(ref, { uid });
        if (os && os.exists() && os.data().uid === uid) tx.delete(oref);
        return true;
      });
    },
    // find a real player by account number (returns their uid so money can be sent to them)
    async lookupAccount(acct) {
      const a = await getDoc(doc(db, "accounts", acct));
      if (!a.exists()) return null;
      const uid = a.data().uid, p = await getDoc(doc(db, "players", uid));
      return p.exists() ? { ...p.data(), uid } : { name: "Player", acct, uid };
    },

    // ---- Money between players ----
    async sendMoney(uid, toUid, amount, fromName) {
      const ref = doc(collection(db, "inbox", toUid, "items"));
      await setDoc(ref, { kind: "money", amount, text: "Money from " + fromName, from: String(fromName).slice(0, 24), at: Date.now() });
    },
    // Takes everything out of my inbox. Each item is deleted inside a transaction, so it can only ever be paid once.
    async pullInbox(uid) {
      const snap = await getDocs(query(collection(db, "inbox", uid, "items"), limit(20))), out = [];
      for (const d of snap.docs) {
        const got = await runTransaction(db, async tx => {
          const s = await tx.get(d.ref);
          if (!s.exists()) return null;
          tx.delete(d.ref);
          return s.data();
        });
        if (got) out.push(got);
      }
      return out;
    },

    // ---- Player house market ----
    async listHouse(data) {
      const ref = doc(collection(db, "houses"));
      await setDoc(ref, data);
      return ref.id;
    },
    async openHouses() {
      const snap = await getDocs(query(collection(db, "houses"), where("status", "==", "open"), limit(40)));
      return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },
    // One transaction: marks the house sold AND leaves the seller's payout in their inbox. Throws "gone" if someone got there first.
    async buyHouse(uid, buyerName, id) {
      return runTransaction(db, async tx => {
        const ref = doc(db, "houses", id), s = await tx.get(ref);
        if (!s.exists()) throw new Error("gone");
        const d = s.data();
        if (d.status !== "open" || d.seller === uid) throw new Error("gone");
        tx.update(ref, { status: "sold", buyer: uid, soldAt: Date.now() });
        tx.set(doc(collection(db, "inbox", d.seller, "items")), { kind: "sale", amount: d.price, text: "Your " + (d.tierName || "house") + " sold to " + buyerName, from: String(buyerName).slice(0, 24), lid: id, pid: d.pid, at: Date.now() });
        return d;
      });
    },
    // "ok" if the listing is gone from the market, "sold" if someone bought it first
    async cancelListing(uid, id) {
      return runTransaction(db, async tx => {
        const ref = doc(db, "houses", id), s = await tx.get(ref);
        if (!s.exists()) return "ok";
        if (s.data().status !== "open") return "sold";
        tx.delete(ref);
        return "ok";
      });
    },
    async deleteListing(id) { await deleteDoc(doc(db, "houses", id)); },

    // ---- Real friends ----
    async getPlayer(uid) { const p = await getDoc(doc(db, "players", uid)); return p.exists() ? { uid, ...p.data() } : null; },
    // Empty search = the most recently active players. Otherwise matches @username or display name by prefix.
    async searchPlayers(q, myUid) {
      q = String(q || "").toLowerCase().replace(/^@/, "").trim().slice(0, 24);
      const seen = new Map(), add = snap => snap.docs.forEach(d => { if (d.id !== myUid) seen.set(d.id, { uid: d.id, ...d.data() }); });
      if (!q) add(await getDocs(query(collection(db, "players"), orderBy("updatedAt", "desc"), limit(15))));
      else {
        const by = f => getDocs(query(collection(db, "players"), where(f, ">=", q), where(f, "<", q + "\uf8ff"), limit(8)));
        const [a, b] = await Promise.all([by("handle"), by("nameLower")]); add(a); add(b);
      }
      const list = [...seen.values()].slice(0, 15);
      // has my request to each one already been sent?
      await Promise.all(list.map(async p => { try { p.reqd = (await getDoc(doc(db, "friendReqs", p.uid, "items", myUid))).exists(); } catch (e) { p.reqd = false; } }));
      return list;
    },
    // returns "sent", or why nothing was sent: "friends" (already friends), "incoming" (they already asked you), "already" (you already asked them)
    async sendFriendReq(uid, toUid, name, handle) {
      const [a, b] = [uid, toUid].sort();
      if ((await getDoc(doc(db, "friendships", a + "_" + b))).exists()) return "friends";
      if ((await getDoc(doc(db, "friendReqs", uid, "items", toUid))).exists()) return "incoming";
      if ((await getDoc(doc(db, "friendReqs", toUid, "items", uid))).exists()) return "already";
      const d = { fromName: String(name).slice(0, 24), at: Date.now() };
      if (handle) d.fromHandle = handle;
      await setDoc(doc(db, "friendReqs", toUid, "items", uid), d);
      return "sent";
    },
    async incomingReqs(uid) {
      const snap = await getDocs(query(collection(db, "friendReqs", uid, "items"), limit(30)));
      return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    },
    async declineReq(uid, fromUid) { await deleteDoc(doc(db, "friendReqs", uid, "items", fromUid)); },
    // Accepting makes the friendship and clears the request in one step.
    async acceptReq(uid, fromUid) {
      const [a, b] = [uid, fromUid].sort(), fref = doc(db, "friendships", a + "_" + b), rref = doc(db, "friendReqs", uid, "items", fromUid);
      if ((await getDoc(fref)).exists()) { await deleteDoc(rref); return; }
      const batch = writeBatch(db);
      batch.set(fref, { members: [a, b], at: Date.now() });
      batch.delete(rref);
      await batch.commit();
    },
    async listFriends(uid) {
      const snap = await getDocs(query(collection(db, "friendships"), where("members", "array-contains", uid), limit(200)));
      return snap.docs.map(d => d.data().members.find(m => m !== uid)).filter(Boolean);
    },
    async areFriends(uid, other) { const [a, b] = [uid, other].sort(); return (await getDoc(doc(db, "friendships", a + "_" + b))).exists(); },
    async removeFriend(uid, other) { const [a, b] = [uid, other].sort(); await deleteDoc(doc(db, "friendships", a + "_" + b)); },

    // ---- Texts between friends. Like the money inbox: each message is read and deleted once, and the game keeps the history in the save. ----
    async sendDM(uid, toUid, fromName, text) {
      await setDoc(doc(collection(db, "dms", toUid, "items")), { from: uid, fromName: String(fromName).slice(0, 24), text: String(text).slice(0, 300), at: Date.now() });
    },
    async pullDMs(uid) {
      const snap = await getDocs(query(collection(db, "dms", uid, "items"), orderBy("at", "asc"), limit(30))), out = [];
      for (const d of snap.docs) {
        const got = await runTransaction(db, async tx => { const s = await tx.get(d.ref); if (!s.exists()) return null; tx.delete(d.ref); return s.data(); });
        if (got) out.push(got);
      }
      return out;
    },


    // ---- Shared Glimpse posts and Classifieds listings (real players; the NPC content is worked out locally in shared.js) ----
    async publishPost(p) { const { id, ...d } = p; await setDoc(doc(db, "posts", id), d); },   // the id is the doc name, not a field (the rules only allow the listed fields)
    async deletePost(id) { await deleteDoc(doc(db, "posts", id)); },
    async fetchPosts(cutoff) {
      const s = await getDocs(query(collection(db, "posts"), where("createdAt", ">", cutoff), orderBy("createdAt", "desc"), limit(40)));
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async likePost(id, delta) { await updateDoc(doc(db, "posts", id), { likes: increment(delta) }); },
    async commentPost(id, c) { await updateDoc(doc(db, "posts", id), { coms: arrayUnion(c) }); },
    async publishPlots(p) { await setDoc(doc(db, "plots", p.uid), p); },
    async fetchPlots() { const s = await getDocs(query(collection(db, "plots"), limit(300))); return s.docs.map(d => d.data()); },
    async publishListing(l) { const { id, ...d } = l; await setDoc(doc(db, "listings", id), d); },
    async deleteListingAd(id) { await deleteDoc(doc(db, "listings", id)); },
    async fetchListings(cutoff) {
      const s = await getDocs(query(collection(db, "listings"), where("createdAt", ">", cutoff), orderBy("createdAt", "desc"), limit(40)));
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },

    // ---- Party House and University floors ----
    async publishPresence(p) { await setDoc(doc(db, "presence", p.venue + "_" + p.uid), p); },
    async leavePresence(venue, uid) { await deleteDoc(doc(db, "presence", venue + "_" + uid)); },
    watchPresence(venue, cb, onErr) { return onSnapshot(query(collection(db, "presence"), where("venue", "==", venue), limit(150)), s => cb(s.docs.map(d => d.data())), e => { if (onErr) onErr(e); }); },

    // ---- Profile pictures shown on the shared floors (small 96px photos, fetched once per player) ----
    async publishPic(uid, pic) { await setDoc(doc(db, "pics", uid), { pic }); },
    async getPic(uid) { const s = await getDoc(doc(db, "pics", uid)); return s.exists() ? s.data().pic : null; },

    // ---- Renting homes between real players ----
    async rentProperty(id, r) { await setDoc(doc(db, "rentals", id), r); },
    async rentalsFor(role, uid) { const s = await getDocs(query(collection(db, "rentals"), where(role, "==", uid), limit(50))); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    async endRental(id) { await updateDoc(doc(db, "rentals", id), { status: "ended" }); },

    // ---- House invitations. One doc per host+guest pair; the guest answers it, the host cleans it up. ----
    async sendInvite(i) { const id = i.host + "_" + i.guest; try { await deleteDoc(doc(db, "invites", id)); } catch (e) {} await setDoc(doc(db, "invites", id), i); return id; },
    async answerInvite(id, status) { await updateDoc(doc(db, "invites", id), { status }); },
    async deleteInvite(id) { await deleteDoc(doc(db, "invites", id)); },
    watchInvites(role, uid, cb, onErr) { return onSnapshot(query(collection(db, "invites"), where(role, "==", uid), limit(30)), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => { if (onErr) onErr(e); }); },
    // is this host standing in their open house right now?
    async houseOpen(host) { return (await getDoc(doc(db, "presence", "h_" + host + "_" + host))).exists(); },

    // ---- Rich list ----
    // The most recently active players (updatedAt is server time). The caller works out who counts as active.
    async recentPlayers() {
      const snap = await getDocs(query(collection(db, "players"), orderBy("updatedAt", "desc"), limit(200)));
      return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    },
    async topPlayers() {
      const snap = await getDocs(query(collection(db, "players"), orderBy("worth", "desc"), limit(10)));
      return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    }
  };
}
