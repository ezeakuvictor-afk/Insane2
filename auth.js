import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, updateProfile, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { initCloud } from "./cloud.js";


const box = document.getElementById("auth");
const h = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
window.__authReady = true;

if (firebaseConfig.apiKey.startsWith("YOUR_")) {
  box.innerHTML = '<div class="card center" style="max-width:420px;margin:40px auto"><h1>Almost there</h1><p class="mu">Paste your Firebase web config into <b>firebaseConfig</b> near the bottom of this file, then reload.</p></div>';
} else {
  start();
}

function start() {
  const app = initializeApp(firebaseConfig);
  initCloud(app);
  const auth = getAuth(app);
  let mode = "signin", note = "", bad = false, busy = false;
  const f = { name: "", email: "" };
  const ERR = {
    "auth/invalid-credential": "Wrong email or password.", "auth/user-not-found": "Wrong email or password.", "auth/wrong-password": "Wrong email or password.",
    "auth/email-already-in-use": "That email already has an account. Try signing in.", "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "That email doesn’t look right.", "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
    "auth/network-request-failed": "No connection. Check your internet."
  };
  const say = (t, isBad) => { note = t; bad = !!isBad; draw(); };
  const fail = e => say(ERR[e.code] || "Something went wrong. Try again.", true);
  const val = id => (document.getElementById(id) || {}).value || "";

  function draw() {
    const u = auth.currentUser;
    const nt = note ? `<p class="${bad ? "neg" : "pos"}">${h(note)}</p>` : "";
    let body;
    if (mode === "verify" && u) {
      body = `<h1>Verify your email</h1><p class="mu">We sent a link to <b>${h(u.email)}</b>. Open it, then tap the button below. Check spam if you don’t see it.</p>${nt}
        <button id="chk" style="width:100%">I’ve verified</button>
        <button class="alt" id="rs" style="width:100%;margin-top:8px">Resend email</button>
        <button class="alt" id="so" style="width:100%;margin-top:8px">Sign out</button>`;
    } else if (mode === "reset") {
      body = `<h1>Reset password</h1><input id="em" type="email" placeholder="Email" value="${h(f.email)}">${nt}
        <button id="go" style="width:100%;margin-top:8px">Send reset link</button>
        <button class="alt" id="bk" style="width:100%;margin-top:8px">Back</button>`;
    } else {
      const up = mode === "signup";
      body = `<h1>Insane Internet</h1><p class="mu">${up ? "Create your account" : "Sign in to play"}</p>
        ${up ? `<input id="nm2" placeholder="Your name" maxlength="24" value="${h(f.name)}" style="margin-bottom:8px">` : ""}
        <input id="em" type="email" placeholder="Email" value="${h(f.email)}" style="margin-bottom:8px">
        <input id="pw" type="password" placeholder="Password" style="margin-bottom:8px">${nt}
        <button id="go" style="width:100%">${up ? "Create account" : "Sign in"}</button>
        <button class="alt" id="sw" style="width:100%;margin-top:8px">${up ? "I already have an account" : "Create an account"}</button>
        ${up ? "" : '<button class="alt" id="fg" style="width:100%;margin-top:8px">Forgot password?</button>'}`;
    }
    box.innerHTML = `<div class="card center" style="max-width:420px;margin:40px auto">${body}</div>`;
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
    const inp = (id, key) => { const e = document.getElementById(id); if (e) e.oninput = () => { f[key] = e.value; }; };
    inp("nm2", "name"); inp("em", "email");
    on("sw", () => { mode = mode === "signup" ? "signin" : "signup"; note = ""; draw(); });
    on("fg", () => { mode = "reset"; note = ""; draw(); });
    on("bk", () => { mode = "signin"; note = ""; draw(); });
    on("so", () => signOut(auth));
    on("go", submit); on("chk", check); on("rs", resend);
  }

  async function submit() {
    if (busy) return; busy = true;
    const email = f.email.trim(), pw = val("pw");
    try {
      if (mode === "reset") {
        await sendPasswordResetEmail(auth, email);
        mode = "signin"; say("If that email has an account, a reset link is on its way.");
      } else if (mode === "signup") {
        const name = f.name.trim();
        if (name.length < 2) { say("Enter your name (2 or more characters).", true); return; }
        const c = await createUserWithEmailAndPassword(auth, email, pw);
        await updateProfile(c.user, { displayName: name });
        await sendEmailVerification(c.user);
        mode = "verify"; say("Verification email sent.");
      } else {
        await signInWithEmailAndPassword(auth, email, pw);
      }
    } catch (e) { fail(e); } finally { busy = false; }
  }
  async function check() {
    try { await auth.currentUser.reload(); } catch (e) { fail(e); return; }
    if (auth.currentUser.emailVerified) enter(auth.currentUser); else say("Not verified yet. Open the link in your email first.", true);
  }
  async function resend() {
    try { await sendEmailVerification(auth.currentUser); say("Sent again. Check your inbox and spam."); } catch (e) { fail(e); }
  }

  // Only verified players get into the game.
  async function enter(user) {
    if (!user) { box.classList.remove("hidden"); mode = "signin"; note = ""; stopGame(); draw(); return; }
    if (!user.emailVerified) { box.classList.remove("hidden"); mode = "verify"; draw(); return; }
    // The sign-in token remembers "email not verified" for up to an hour, and the database rules read that flag. Get a fresh token first.
    try { await user.getIdToken(true); } catch (e) {}
    box.classList.add("hidden");
    startGame(user.uid, user.displayName || user.email.split("@")[0]);
  }
  box.onkeydown = e => { if (e.key === "Enter" && document.getElementById("go")) submit(); };
  window.signOutGame = async () => { await cloudPush(true); signOut(auth); };
  onAuthStateChanged(auth, enter);
}
