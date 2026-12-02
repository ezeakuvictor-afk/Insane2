function weighted() { let r = Math.random() * 100; for (const c of CLASSES) { if ((r -= c.w) < 0) return c; } return CLASSES[0]; }
function bornAgain() {
  const c = weighted(), s = pick(LAST);
  const g = {
    name: pick(FIRST) + " " + s, surname: s, cls: c.id, balance: rnd(c.bal[0], c.bal[1]), acct: String(rnd(1e9, 8.99e9)),
    t: 480, ledger: [], msgs: [], pending: null, job: null,
    stats: { Health: rnd(40, 95), Happiness: rnd(30, 90), Smarts: rnd(20, 95), Looks: rnd(20, 95), Charisma: rnd(20, 95) },
    parents: [{ job: pick(c.jobs) }, { job: pick(c.jobs) }],
    last: Date.now()
  };
  g.startBalance = g.balance;
  if (c.startJob) g.job = { title: pick(ELITE_JOBS) + ", " + s + " Holdings", pay: rnd(600, 1500), own: true };
  g.daily = {};
  g.ledger.push({ t: g.t, text: "Born into the " + s + " family", amt: g.balance, cat: "start" });
  return g;
}
