const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// Money is stored in dollars and shown in naira at the official rate (about ₦1,363 per $1 in late Nov 2026). Change RATE to update.
const RATE = 1363;
const money = n => (n < 0 ? "-₦" : "₦") + Math.abs(Math.round(n * RATE)).toLocaleString("en-US");

// 1 real second = 1 game minute. Offline time catches up (max 7 game days).
