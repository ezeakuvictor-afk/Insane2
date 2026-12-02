// Game data lives in the *.json files next to index.html. These globals are filled in by loadData() before the game starts.
let JOBCO, CLASSES, LIM, ELITE_JOBS, BOARD, FIRST, LAST, FACES, POSTS, PICS, GRAD, CAPS, COMS, COIN_POOL, COIN_EMOJI, STOCKS, FB_DATA, AD_TYPES, FIN, PROP, EV, INT;

async function loadData() {
  const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
  const [classes, jobs, names, glimpse, market, friendzy, classifieds, finance, property, events, interiors] = await Promise.all(
    ["classes.json", "jobs.json", "names.json", "glimpse.json", "market.json", "friendzy.json", "classifieds.json", "finance.json", "property.json", "events.json", "interiors.json"].map(get));
  CLASSES = classes.classes; LIM = classes.limits;
  ELITE_JOBS = jobs.eliteJobs; BOARD = jobs.board; JOBCO = jobs.companies;
  FIRST = names.first; LAST = names.last; FACES = names.faces; POSTS = names.posts;
  PICS = glimpse.pics; GRAD = glimpse.gradients; CAPS = glimpse.captions; COMS = glimpse.comments;
  COIN_POOL = market.coinPool; COIN_EMOJI = market.coinEmoji; STOCKS = market.stocks;
  FB_DATA = friendzy; AD_TYPES = classifieds.types; FIN = finance; PROP = property; EV = events; INT = interiors;
}
const dataReady = loadData();
dataReady.catch(() => {});
