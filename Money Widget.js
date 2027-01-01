// Money Widget, iPhone side. In Scriptable, name this script exactly: Money Widget
const URL_KEY = "money-widget-url", SECRET_KEY = "money-widget-key";
const fm = FileManager.local();
const file = name => fm.joinPath(fm.documentsDirectory(), "money-widget-" + name + ".json");
const load = (name, fallback) => fm.fileExists(file(name)) ? JSON.parse(fm.readString(file(name))) : fallback;
const store = (name, value) => fm.writeString(file(name), JSON.stringify(value));
const amountText = n => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => {
  const d = new Date(), two = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
};
 
async function post(url, body) {
  const req = new Request(url);
  req.method = "POST";
  req.headers = { "Content-Type": "application/json" };
  req.body = JSON.stringify(body);
  req.timeoutInterval = 20;
  return req.loadJSON();
}
 
const remember = reply => store("cache", { ...reply, at: Date.now(), day: today(), month: today().slice(0, 7) });
 
// Throws when the sheet can't be reached. Returns { error } when the sheet says no.
async function ask(change) {
  const reply = await post(Keychain.get(URL_KEY), { key: Keychain.get(SECRET_KEY), today: today(), ...change });
  if (reply.wallets) remember(reply);
  else if (!reply.error) throw new Error("Unexpected reply");
  else if (/^Wrong key/.test(reply.error) && load("cache", null)) store("cache", { ...load("cache"), locked: true });
  return reply;
}
 
// Sends what was saved without signal. Each entry leaves the phone only after the sheet has it.
async function sendWaiting() {
  let problem = "";
  for (const entry of load("queue", [])) {
    const reply = await ask({ entry });
    if (reply.wallets) store("queue", load("queue", []).filter(e => e.id !== entry.id));
    else problem = `An earlier entry (${amountText(entry.amount)}, ${entry.category}) was not accepted: ${reply.error}`;
  }
  return problem;
}
 
async function save(form) {
  const entry = { ...form, id: UUID.string() };
  store("queue", [...load("queue", []), entry]);
  const drop = () => store("queue", load("queue", []).filter(e => e.id !== entry.id));
  try {
    const reply = await ask({ entry });
    drop();
    if (reply.error) return { ok: false, message: reply.error };
    const has = name => `${name} now has ${amountText(reply.wallets.find(w => w.name === name).balance)}`;
    return { ok: true, message: `Saved. ${has(entry.wallet)}${entry.type === "Transfer" ? ", and " + has(entry.category) : ""}.`, data: reply };
  } catch (e) {
    return { ok: true, message: "No connection. Saved on this iPhone, and it will be sent the next time you open this." };
  }
}
 
// Everything except a new entry. Not kept for later without signal, because the sheet may turn it down.
async function change(what, said) {
  try {
    const reply = await ask(what);
    if (reply.error) return { ok: false, message: reply.error };
    if (!reply.recent) return { ok: false, message: "The sheet's script needs an update before it can do this." };
    return { ok: true, message: said, data: reply, back: true };
  } catch (e) {
    return { ok: false, message: "No connection, so nothing was changed. Try again when you're online." };
  }
}
 
// ---------- Widget ----------
 
const VIEWS = [["total", "Wallet"], ["expenses", "Spent"], ["glass", "Clear"]];
// iOS 27.2 can show the real wallpaper through a widget. Older versions show a picture there instead.
const [major, minor = 0] = Device.systemVersion().split(".").map(Number);
const canSeeThrough = major > 27 || (major === 27 && minor >= 2);
const photoPath = fm.joinPath(fm.documentsDirectory(), "money-widget-photo.jpg");
const runUrl = "scriptable:///run/" + encodeURIComponent(Script.name());
// Each widget size keeps its own view. Two of the same size need different Parameters in Edit Widget.
const viewKey = (config.widgetFamily || "") + "|" + (args.widgetParameter || "");
 
// White for what matters, softer white for the rest. Older iOS gets a near-black ground instead of glass.
const GROUND = new Color("#111113"), INK = new Color("#ffffff"), SOFT = new Color("#ffffff", 0.78), RAISED = new Color("#ffffff", 0.2), OVER = new Color("#ffb0a8");
// Cents only where there are any, so the small numbers stay short.
const short = n => amountText(n).replace(/\.00$/, "");
 
// One muted color per wallet on the wallet page, in the sheet's order.
const CARDS = ["#24476b", "#23543f", "#35407a", "#6b4a23", "#4a4a50", "#563a66", "#1f5a63", "#743447"];
const SYMBOLS = { phone: "iphone", bank: "building.columns.fill", card: "creditcard.fill", cash: "banknote.fill", online: "globe", savings: "dollarsign.circle.fill" };
// The icon picked when the wallet was added, or a guess from its name.
function iconOf(w) {
  const guess = [[/wallet|pay$/i, "phone"], [/paypal|wise|crypto/i, "online"], [/saving|invest/i, "savings"], [/cash/i, "cash"], [/bank|checking/i, "bank"]].find(x => x[0].test(w.name));
  return w.icon || (guess ? guess[1] : "card");
}
 
async function makeWidget(family) {
  const w = new ListWidget();
  const small = family === "small";
  const text = (stack, s, size, color, weight) => {
    const t = stack.addText(s);
    t.font = weight === "bold" ? Font.semiboldSystemFont(size) : weight === "medium" ? Font.mediumSystemFont(size) : Font.systemFont(size);
    t.textColor = color;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.6;
    if (canSeeThrough) { // keeps the words readable on a bright wallpaper
      t.shadowColor = new Color("#000000", 0.5);
      t.shadowRadius = 3;
    }
    return t;
  };
  // Lets the wallpaper through. The tint sits on a stack that fills the widget: white shine, or a darker one behind words.
  const glass = (from, to) => {
    w.backgroundStyle = "transparent";
    w.setPadding(0, 0, 0, 0);
    const pane = w.addStack(), tint = new LinearGradient();
    tint.colors = [from, to];
    tint.locations = [0, 1];
    tint.startPoint = new Point(0, 0);
    tint.endPoint = new Point(1, 1);
    pane.backgroundGradient = tint;
    return pane;
  };
  w.backgroundColor = GROUND;
  w.url = runUrl + "?page=form";
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const view = load("views", {})[viewKey] || "total";
 
  // Nothing but the wallpaper, or the picture on older iOS. A tap goes back to the total.
  if (view === "glass" && (canSeeThrough || fm.fileExists(photoPath))) {
    let all;
    if (canSeeThrough) {
      all = glass(new Color("#ffffff", 0.16), new Color("#ffffff", 0.04));
    } else {
      w.setPadding(0, 0, 0, 0);
      w.backgroundImage = fm.readImage(photoPath);
      all = w.addStack();
    }
    all.layoutVertically();
    all.addSpacer();
    all.addStack().addSpacer();
    all.setAction("Show total", { id: "total" });
    return w;
  }
 
  const box = canSeeThrough ? glass(new Color("#000000", 0.34), new Color("#000000", 0.2)) : w;
  if (canSeeThrough) box.layoutVertically();
  box.setPadding(14, 16, 14, 16);
  const only = message => { // one line, still filling the pane
    box.addSpacer();
    const row = box.addStack();
    text(row, message, 14, INK, "medium");
    row.addSpacer();
    box.addSpacer();
    return w;
  };
  if (!Keychain.contains(URL_KEY)) {
    return only("Connect your sheet first");
  }
  let data = load("cache", null), stale = false;
  // Recent numbers are reused, so switching views doesn't wait for the sheet.
  if (!data || data.day !== today() || Date.now() - data.at > 5 * 60 * 1000) {
    try { stale = !!(await ask()).error; } catch (e) { stale = true; }
    data = load("cache", null);
  }
  if (!data) {
    return only("Can't reach your sheet");
  }
 
  const waiting = load("queue", []).length;
  const at = new Date(data.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const problem = waiting ? `${waiting} not sent yet` : stale ? `Offline, as of ${at}` : "";
  const addTabs = (row, fill) => VIEWS.forEach(([id, label]) => {
    const tab = row.addStack();
    tab.size = new Size(fill ? 0 : 50, 26);
    tab.cornerRadius = 8;
    tab.centerAlignContent();
    if (id === view) tab.backgroundColor = RAISED;
    tab.addSpacer();
    text(tab, label, fill ? 11 : 12, id === view ? INK : SOFT, "medium");
    tab.addSpacer();
    tab.setAction("Show " + label, { id });
  });
 
  const head = box.addStack();
  head.centerAlignContent();
  const addHead = label => {
    text(head, problem || label, small ? 11 : 12, SOFT, "medium");
    head.addSpacer();
    if (!small) addTabs(head);
  };
  const line = (s, size) => {
    const row = box.addStack();
    text(row, s, size, INK, "bold");
    row.addSpacer();
  };
 
  if (view === "total") { // no amounts here: they are on the wallet page
    w.url = runUrl + "?page=wallet";
    addHead("Total funds");
    box.addSpacer();
    line("••••••", small ? 24 : 30);
    box.addSpacer(small ? 4 : 8);
    const row = box.addStack(), side = small ? 22 : 26;
    data.wallets.slice(0, small ? 4 : 8).forEach((x, i) => {
      if (i) row.addSpacer(small ? 6 : 8);
      const chip = row.addStack();
      chip.size = new Size(side, side);
      chip.cornerRadius = 7;
      chip.backgroundColor = new Color(CARDS[i % CARDS.length]);
      chip.centerAlignContent();
      const icon = chip.addImage(SFSymbol.named(SYMBOLS[iconOf(x)]).image);
      icon.imageSize = new Size(side - 11, side - 11);
      icon.tintColor = INK;
    });
    row.addSpacer();
    box.addSpacer();
    if (small) addTabs(box.addStack(), true);
    return w;
  }
  if (view === "glass") {
    w.url = runUrl + "?photo=1";
    addHead("Widget picture");
    line("Tap to pick a picture", 16);
    box.addSpacer();
    if (small) addTabs(box.addStack(), true);
    return w;
  }
 
  const items = Object.entries(data.month === today().slice(0, 7) ? data.spentByCategory : {}).sort((a, b) => b[1] - a[1]);
  const amount = items.reduce((sum, x) => sum + x[1], 0);
  items.unshift(["Today", data.day === today() ? data.spentToday : 0]);
  addHead("Spent this month");
  line(amountText(amount), small ? 21 : 27);
  box.addSpacer();
  if (small) {
    items.slice(0, 3).forEach(([name, value]) => {
      const row = box.addStack();
      text(row, name, 12, SOFT);
      row.addSpacer();
      text(row, short(value), 12, (data.limits || {})[name] < value ? OVER : INK, "medium");
    });
    box.addSpacer();
    addTabs(box.addStack(), true);
  } else {
    const grid = box.addStack();
    [0, 1, 2].forEach(i => {
      const c = grid.addStack();
      c.layoutVertically();
      c.size = new Size(100, 0);
      const over = x => x && (data.limits || {})[x[0]] < x[1];
      [items[i], items[i + 3]].forEach((x, n) => {
        if (n) c.addSpacer(6);
        text(c, x ? x[0] : " ", 11, SOFT);
        text(c, x ? short(x[1]) : " ", 13, over(x) ? OVER : INK, "medium");
      });
      if (i < 2) grid.addSpacer();
    });
  }
  return w;
}
 
async function pickPhoto() {
  let photo;
  try { photo = await Photos.fromLibrary(); } catch (e) { return; } // closed without picking
  // Widgets have little memory, so a full-size photo would crash them.
  const scale = Math.min(1, 900 / Math.max(photo.size.width, photo.size.height));
  const c = new DrawContext();
  c.size = new Size(Math.round(photo.size.width * scale), Math.round(photo.size.height * scale));
  c.respectScreenScale = false;
  c.drawImageInRect(photo, new Rect(0, 0, c.size.width, c.size.height));
  fm.writeImage(photoPath, c.getImage());
  await say("Picture saved", "Tap Clear on the widget to show it. Tap the picture to go back.");
}
 
// ---------- Wallet page and form ----------
 
// One set of line icons, drawn on a 24 by 24 grid.
const ICONS = {
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  bank: '<path d="M3 10v-.5L12 4l9 5.5v.5zM5.5 10v7M10 10v7M14 10v7M18.5 10v7M3 20h18"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.75"/><path d="M6 12h.01M18 12h.01"/>',
  online: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18c-5-5-5-13 0-18z"/>',
  savings: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M15 9.3c-.5-.9-1.6-1.3-3-1.3-1.7 0-3 .7-3 2s1.3 1.7 3 2 3 .7 3 2-1.3 2-3 2c-1.4 0-2.5-.4-3-1.3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  off: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>',
  spent: '<path d="M7 17L17 7M9 7h8v8"/>',
  earned: '<path d="M17 7L7 17M15 17H7V9"/>',
  transfer: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M14.5 5l-7 7 7 7"/>',
};
const KINDS = [["phone", "E-wallet"], ["bank", "Bank"], ["card", "Card"], ["cash", "Cash"], ["online", "Online"], ["savings", "Savings"]];
 
const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const js = value => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
 
function formHtml(data, page) {
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Money widget</title>
<style>
:root{color-scheme:dark;--bg:#000;--card:#18181b;--up:#2a2a2e;--ink:#f5f5f7;--soft:#98989f;--good:#86d9ac;--bad:#ff9a90}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}/* Scriptable's Close and Share buttons float over the top of the page, down to about 103px. */body{margin:0;padding:max(116px,calc(env(safe-area-inset-top) + 60px)) 20px 40px;background:var(--bg);color:var(--ink);font:16px/1.4 -apple-system,system-ui,sans-serif}
fieldset{border:0;padding:0;margin:0 0 28px;min-width:0}legend,.l{display:block;padding:0;margin:0 0 10px;color:var(--soft);font-size:13px;font-weight:500}
.o{display:flex;flex-wrap:wrap;gap:8px}.o label{position:relative}.o input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;z-index:1}
.o span{display:flex;align-items:center;min-height:44px;padding:0 16px;border-radius:12px;background:var(--card);font-size:15px;transition:background .15s,color .15s}
.o input:checked+span{background:var(--ink);color:#000;font-weight:600}.o input:focus-visible+span{outline:2px solid var(--ink);outline-offset:3px}
#type{flex-wrap:nowrap;gap:0;padding:3px;border-radius:14px;background:var(--card)}#type label{flex:1}#type span{justify-content:center;background:none;color:var(--soft);border-radius:11px}#type input:checked+span{background:var(--up);color:var(--ink)}
#wallet{display:grid;grid-template-columns:1fr 1fr}#wallet span{flex-direction:column;align-items:flex-start;justify-content:center;min-height:60px}
small{font-size:13px;font-weight:400;color:var(--soft);font-variant-numeric:tabular-nums}input:checked+span small{color:#4a4a50}
.a{display:flex;align-items:baseline;gap:6px;border-bottom:1px solid #6e6e76}.a:focus-within{border-color:var(--ink)}.a b{font-size:28px;font-weight:500;color:var(--soft)}
input.t{width:100%;min-width:0;min-height:48px;padding:8px 16px;border:0;border-radius:12px;background:var(--card);color:var(--ink);font:inherit}input.t:focus-visible{outline:2px solid var(--ink)}::placeholder{color:#85858d;opacity:1}
#amount{padding:4px 0;border-radius:0;background:none;font-size:44px;font-weight:600;line-height:1.2;letter-spacing:-.02em;outline:0;font-variant-numeric:tabular-nums}
button{width:100%;min-height:52px;border:0;border-radius:14px;background:var(--ink);color:#000;font:600 16px -apple-system,system-ui,sans-serif}button:active{opacity:.7}button:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
#photo{background:none;color:var(--soft);min-height:44px;font-size:14px;font-weight:500}button:disabled{opacity:.45}
[hidden]{display:none!important}h1{font-size:28px;font-weight:700;letter-spacing:-.02em;line-height:1.2;margin:0 0 24px}h2{font-size:17px;font-weight:600;margin:0}
svg{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}.msg{min-height:44px;margin:14px 0 4px;text-align:center;font-size:15px}.good{color:var(--good)}.bad{color:var(--bad)}
#wallets{padding-bottom:84px}.sum{display:flex;align-items:center;justify-content:space-between;gap:12px;color:var(--soft);font-size:15px}#sum{display:block;font-size:40px;font-weight:600;letter-spacing:-.03em;line-height:1.2;color:var(--ink);font-variant-numeric:tabular-nums}
.round{flex:none;display:grid;place-items:center;width:48px;min-height:48px;border-radius:24px;background:var(--card);color:var(--ink)}.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0 32px}.stats div{padding:14px 16px;border-radius:16px;background:var(--card);font-size:13px;color:var(--soft)}.stats b{display:block;margin-top:2px;font-size:17px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
.bar{display:flex;align-items:center;justify-content:space-between;margin:0 0 12px}.bar button,.k .in button{width:auto;min-height:44px;padding:0 16px;border-radius:22px;background:var(--up);color:var(--ink);font-size:15px;font-weight:500}.bar button{display:flex;align-items:center;gap:6px;padding:0 16px 0 12px}.bar svg{width:18px;height:18px}
.back{display:flex;align-items:center;gap:2px;width:auto;min-height:44px;margin:-10px 0 12px -6px;padding:0;background:none;color:var(--ink);font-size:16px;font-weight:500}#wmsg{min-height:0;margin:0}#wmsg:not(:empty){margin:0 0 14px;text-align:left}
.k{position:relative;height:110px;margin:0 0 -42px;border-radius:20px;background-image:linear-gradient(150deg,#ffffff24,#ffffff00 65%);box-shadow:inset 0 0 0 1px #ffffff29,0 -6px 16px #0006;overflow:hidden}.k:last-child{height:76px;margin:0}.k.open{height:220px}.k.open:last-child{height:178px}
.k .top{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:0 18px 0 14px;border-radius:20px;background:none;color:var(--ink);font-size:17px;font-weight:600;text-align:left}.k .top:focus-visible{outline-offset:-3px}.k .top span:last-child{margin-left:auto;font-weight:500;color:#ffffffd1}.chip{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#ffffff26}
.k .in{padding:2px 18px;animation:in .25s ease-out}@keyframes in{from{opacity:0;transform:translateY(-6px)}}.k .in b{display:block;font-size:34px;font-weight:600;letter-spacing:-.02em;line-height:1.2;font-variant-numeric:tabular-nums}.k .in div{display:flex;gap:8px;margin-top:10px}.k .in button{background:#ffffff2e}
.foot{position:fixed;left:0;right:0;bottom:0;max-width:440px;margin:auto;padding:28px 20px max(20px,env(safe-area-inset-bottom));background:linear-gradient(#0000,#000 40%)}
#wallet span{position:relative}#wallet svg{position:absolute;top:10px;right:12px;width:20px;height:20px;opacity:.7}#kind{display:grid;grid-template-columns:repeat(3,1fr)}#kind span{flex-direction:column;justify-content:center;gap:6px;min-height:76px;padding:0;font-size:13px}#preview{margin:0 0 28px}#preview .k{height:76px}
.k .in button{flex:1;padding:0;font-size:14px}#cards{margin-bottom:36px}.part{margin:0 0 36px}.part .bar button{padding:0 16px}
.lim{padding:12px 0;border-top:1px solid #2a2a2e;font-size:15px}.lim div,.e{display:flex;justify-content:space-between;gap:12px}.lim div span:last-child{color:var(--soft);font-variant-numeric:tabular-nums;text-align:right}.lim i{display:block;height:4px;margin-top:8px;border-radius:2px;background:var(--up);overflow:hidden}.lim i::after{content:"";display:block;height:100%;width:var(--w);border-radius:2px;background:var(--ink)}.lim.over i::after{background:var(--bad)}.lim.over div span:last-child{color:var(--bad)}
.e{align-items:center;width:100%;min-height:64px;padding:8px 0;border-radius:0;border-top:1px solid #2a2a2e;background:none;color:var(--ink);font-size:15px;font-weight:500;text-align:left}.e .chip{flex:none;background:var(--card)}.e .chip svg{width:18px;height:18px}.e .what{flex:1;min-width:0;overflow-wrap:anywhere}.e small{display:block}.e .sum2{font-variant-numeric:tabular-nums}.e .plus{color:var(--good)}.none{margin:0;color:var(--soft);font-size:15px}
.quiet{margin-top:10px;background:var(--card);color:var(--ink);font-weight:500}.quiet.bad{background:#3a1f1d}#category.to{display:grid;grid-template-columns:1fr 1fr}#category.to span{gap:10px}input[type=date]{-webkit-appearance:none;appearance:none}#limitlist fieldset{margin-bottom:18px}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
<div id="pages"><section id="wallets"><div class="sum"><div>Total funds<b id="sum"></b></div><button class="round" id="all" type="button"></button></div>
<div class="stats"><div>Spent today<b id="day"></b></div><div>Spent this month<b id="month"></b></div></div>
<div class="bar"><h2>Wallets</h2><button id="new" type="button">${svg("plus")}Add</button></div><p class="msg" id="wmsg" role="status"></p>
<div id="cards"></div>
<div class="part"><div class="bar"><h2>Budget this month</h2><button id="setlimits" type="button">Set limits</button></div><div id="budget"></div></div>
<div class="part"><div class="bar"><h2>Recent entries</h2><button id="more" type="button">See all</button></div><div id="recent"></div></div>
<button class="quiet" id="connect" type="button">Connect another sheet</button>
<div class="foot"><button id="log" type="button">Log money</button></div></section>
<form id="add" hidden autocomplete="off"><button class="back" type="button">${svg("back")}Wallets</button><h1 id="atitle">Add a wallet</h1><div id="preview" aria-hidden="true"></div>
<fieldset><label class="l" for="wname">Name</label><input class="t" id="wname" maxlength="24" placeholder="Such as Savings"></fieldset>
<fieldset id="startbox"><label class="l" for="start">Balance right now</label><input class="t" id="start" inputmode="decimal" placeholder="0.00"></fieldset>
<fieldset><legend>Icon</legend><div class="o" id="kind"></div></fieldset>
<button id="create" disabled>Add wallet</button><button class="quiet" id="drop" type="button" hidden>Remove wallet</button><p class="msg" id="amsg" role="status"></p></form>
<form id="limits" hidden autocomplete="off"><button class="back" type="button">${svg("back")}Wallets</button><h1>Monthly limits</h1><p class="none" style="margin:0 0 24px">Leave a category empty for no limit.</p>
<div id="limitlist"></div><button id="keep" disabled>Save limits</button><p class="msg" id="lmsg" role="status"></p></form>
<form id="f" hidden novalidate><button class="back" type="button">${svg("back")}Wallets</button><h1 id="ftitle">Log money</h1>
<fieldset><legend>Type</legend><div class="o" id="type"></div></fieldset>
<fieldset><label class="l" for="amount">Amount</label><div class="a"><b aria-hidden="true">$</b><input class="t" id="amount" inputmode="decimal" autocomplete="off" placeholder="0.00"></div></fieldset>
<fieldset id="walletbox"><legend id="from">Wallet</legend><div class="o" id="wallet"></div></fieldset>
<fieldset id="catbox"><legend id="to">Category</legend><div class="o" id="category"></div></fieldset>
<fieldset><label class="l" for="date">Date</label><input class="t" id="date" type="date"></fieldset>
<fieldset><label class="l" for="note">Note (optional)</label><input class="t" id="note" maxlength="200" autocomplete="off"></fieldset>
<button id="save" disabled>Save</button><button class="quiet" id="erase" type="button" hidden>Delete entry</button><p class="msg" id="msg" role="status"></p>
${canSeeThrough ? "" : '<button id="photo" type="button">Change widget picture</button>'}</form></div>
<script>
let data=${js(data)},send=null,open=new Set(),editing=null,changing=null,all50=false;const colors=${js(CARDS)},icons=${js(ICONS)},kinds=${js(KINDS)};
${iconOf}
const svg=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg>';
const $=id=>document.getElementById(id),picked=n=>(document.querySelector('input[name='+n+']:checked')||{}).value;
const amountText=n=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function options(name,list,keep){$(name).textContent='';list.forEach(x=>{const l=document.createElement('label'),i=document.createElement('input'),s=document.createElement('span');
i.type='radio';i.name=name;i.value=x.name;i.checked=x.name===keep;s.textContent=x.label||x.name;if(x.icon)s.insertAdjacentHTML('afterbegin',svg(x.icon));if('balance' in x){const b=document.createElement('small');b.textContent=open.has(x.name)?amountText(x.balance):'••••';s.append(b)}l.append(i,s);$(name).append(l)})}
const names=a=>a.map(name=>({name}));
const tiles=()=>data.wallets.map(w=>({...w,icon:iconOf(w)}));
// A transfer asks for a second wallet where the others ask for a category.
function categories(keep){const move=picked('type')==='Transfer';$('from').textContent=move?'From':'Wallet';$('to').textContent=move?'To':'Category';$('category').className=move?'o to':'o';
options('category',move?tiles().map(({name,icon})=>({name,icon})):names(data.categories[picked('type')]),keep||picked('category'))}
function update(d){data=d;options('wallet',tiles(),picked('wallet'));categories();cards();preview();budget();recent()}
const now=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const day=s=>s===now()?'Today':new Date(s+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(s.slice(0,4)===now().slice(0,4)?{}:{year:'numeric'})});
function budget(){const limits=data.limits||{},list=data.categories.Spent.filter(c=>limits[c]);$('budget').textContent='';if(!list.length)$('budget').append(el('p','No limits yet.','none'));
list.forEach(c=>{const spent=data.spentByCategory[c]||0,left=limits[c]-spent,box=el('div','','lim'+(left<0?' over':'')),row=el('div','');row.append(el('span',c),el('span',amountText(Math.abs(left))+(left<0?' over ':' left of ')+amountText(limits[c])));
const line=el('i','');line.style.setProperty('--w',Math.min(100,spent/limits[c]*100)+'%');box.append(row,line);$('budget').append(box)})}
function recent(){const list=data.recent||[];$('more').hidden=list.length<=5;$('more').textContent=all50?'Show less':'See all';$('recent').textContent='';if(!list.length)$('recent').append(el('p','Nothing logged yet.','none'));
list.slice(0,all50?50:5).forEach(x=>{const b=el('button','','e'),what=el('span','','what'),move=x.type==='Transfer';what.append(el('span',move?x.wallet+' to '+x.category:x.category),el('small',[day(x.date),move?'Transfer':x.wallet,x.note].filter(Boolean).join(', ')));
b.append(chip(x.type.toLowerCase()),what,el('span',(x.type==='Earned'?'+':'')+amountText(x.amount),'sum2'+(x.type==='Earned'?' plus':'')));b.setAttribute('aria-label','Edit '+b.textContent);b.onclick=()=>go('form',x.type,x.wallet,x);$('recent').append(b)})}
const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;if(tag==='button')e.type='button';return e};
const chip=n=>{const c=el('span','','chip');c.innerHTML=svg(n);return c};
// Amounts start hidden each time this opens. A tap on a card opens it and shows its amount.
function cards(){const all=data.wallets.every(w=>open.has(w.name));$('all').innerHTML=svg(all?'off':'eye');$('all').setAttribute('aria-label',all?'Hide all amounts':'Show all amounts');
$('day').textContent=amountText(data.spentToday);$('month').textContent=amountText(Object.values(data.spentByCategory).reduce((s,n)=>s+n,0));$('sum').textContent=all?amountText(data.wallets.reduce((s,w)=>s+w.balance,0)):'••••••';$('cards').textContent='';
data.wallets.forEach((w,i)=>{const on=open.has(w.name),k=el('div','','k'+(on?' open':'')),top=el('button','','top');k.style.backgroundColor=colors[i%colors.length];
top.setAttribute('aria-expanded',on);top.append(chip(iconOf(w)),el('span',w.name),el('span',on?'Hide':'••••'));top.onclick=()=>{on?open.delete(w.name):open.add(w.name);cards();$('cards').children[i].firstChild.focus({preventScroll:true})};k.append(top);
if(on){const box=el('div','','in'),row=el('div','');['Spent','Earned','Transfer'].forEach(t=>{const b=el('button',t);b.onclick=()=>go('form',t,w.name);row.append(b)});const edit=el('button','Edit');edit.setAttribute('aria-label','Edit '+w.name);edit.onclick=()=>go('add',null,w);row.append(edit);box.append(el('b',amountText(w.balance)),row);k.append(box)}
$('cards').append(k)})}
// Shows how the new card will look.
function preview(){const k=el('div','','k'),t=el('div','','top');k.style.backgroundColor=colors[(changing?data.wallets.findIndex(w=>w.name===changing):data.wallets.length)%colors.length];t.append(chip(picked('kind')),el('span',$('wname').value.trim()||'New wallet'),el('span','••••'));k.append(t);$('preview').replaceChildren(k)}
// entry is the one being edited. On the "add" page, wallet is the one being edited.
function go(page,type,wallet,entry){$('wallets').hidden=page!=='wallet';$('f').hidden=page!=='form';$('add').hidden=page!=='add';$('limits').hidden=page!=='limits';scrollTo(0,0);calm();tell('');
if(page==='limits'){$('limitlist').textContent='';data.categories.Spent.forEach((c,i)=>{const f=el('fieldset',''),l=el('label',c,'l'),t=el('input','','t');l.htmlFor=t.id='limit'+i;t.inputMode='decimal';t.placeholder='No limit';t.value=(data.limits||{})[c]||'';f.append(l,t);$('limitlist').append(f)})}
if(page==='add'){changing=wallet?wallet.name:null;$('atitle').textContent=wallet?'Edit wallet':'Add a wallet';$('create').textContent=wallet?'Save wallet':'Add wallet';$('startbox').hidden=!!wallet;$('drop').hidden=!wallet;$('wname').value=wallet?wallet.name:'';$('start').value='';
options('kind',kinds.map(k=>({name:k[0],label:k[1],icon:k[0]})),wallet?iconOf(wallet):'phone');preview()}
if(page!=='form')return;editing=entry||null;$('ftitle').textContent=entry?'Edit entry':'Log money';$('save').textContent=entry?'Save changes':'Save';$('erase').hidden=!entry;$('date').max=now();$('date').value=entry?entry.date:now();$('amount').value=entry?entry.amount:'';$('note').value=entry?entry.note:'';
options('wallet',tiles(),wallet||picked('wallet'));if(type)document.querySelector('input[name=type][value='+type+']').checked=true;categories(entry&&entry.category)}
// Deleting takes a second tap.
function calm(){$('erase').textContent='Delete entry';$('drop').textContent='Remove wallet';$('erase').className=$('drop').className='quiet'}
function sure(id,then){$(id).onclick=()=>{if(!send)return;if($(id).className==='quiet'){$(id).className='quiet bad';$(id).textContent='Tap again to '+$(id).textContent.toLowerCase();return}calm();then()}}
function ready(cb){send=cb;lock(false)}
const lock=on=>['save','create','keep','erase','drop'].forEach(id=>$(id).disabled=on);
function tell(t,c){const m=$(!$('f').hidden?'msg':!$('add').hidden?'amsg':!$('limits').hidden?'lmsg':'wmsg');m.textContent=t;m.className='msg '+(c||'')}
function give(x){document.activeElement.blur();lock(true);const cb=send;send=null;cb(JSON.stringify(x))}
const money=id=>{const raw=$(id).value.replace(/[$,\\s]/g,'');return /^\\d+(\\.\\d{1,2})?$|^\\.\\d{1,2}$/.test(raw)?Number(raw):raw?NaN:0};
function done(r){if(r.data)update(r.data);if(r.back)go('wallet');tell(r.message,r.ok?'good':'bad');if(r.ok&&!r.back&&!editing){$('amount').value='';$('note').value=''}}
options('type',names(['Spent','Earned','Transfer']),'Spent');update(data);go(${js(page)});
$('all').onclick=()=>{const all=data.wallets.every(w=>open.has(w.name));open=new Set(all?[]:data.wallets.map(w=>w.name));cards()};
$('log').onclick=()=>go('form');$('new').onclick=()=>go('add');document.querySelectorAll('.back').forEach(b=>b.onclick=()=>go('wallet'));$('add').addEventListener('input',preview);
$('setlimits').onclick=()=>go('limits');$('more').onclick=()=>{all50=!all50;recent()};
sure('erase',()=>{tell('Deleting...');give({body:{remove:editing.id},said:'The entry was deleted.'})});sure('drop',()=>{tell('Removing...');give({body:{removeWallet:changing},said:changing+' was removed.'})});
$('limits').addEventListener('submit',e=>{e.preventDefault();if(!send)return;const limits={};data.categories.Spent.forEach((c,i)=>limits[c]=money('limit'+i));const bad=Object.keys(limits).find(c=>limits[c]!==limits[c]);
tell(bad?'Type the '+bad+' limit as a number, such as 1500.':'Saving...',bad?'bad':'');if(!bad)give({body:{limits},said:'Your limits were saved.'})});
$('add').addEventListener('submit',e=>{e.preventDefault();if(!send)return;const name=$('wname').value.trim(),balance=changing?0:money('start'),icon=picked('kind');
const miss=!name?'Type a name for the wallet.':balance!==balance?'Type the balance as a number, such as 1500 or 45.50.':'';tell(miss||'Saving...',miss?'bad':'');if(!miss)give(changing?{body:{changeWallet:{from:changing,name,icon}},said:name+' was saved.'}:{body:{wallet:{name,balance,icon}},said:name+' was added.'})});
$('type').addEventListener('change',()=>categories());
const leave=(id,text)=>{if($(id))$(id).addEventListener('click',()=>{if(send){const cb=send;send=null;cb(id);$(id).textContent=text}})};
leave('photo','Press Close, and your photos will open');leave('connect','Now press Close to connect');
$('f').addEventListener('submit',e=>{e.preventDefault();if(!send)return;
const type=picked('type'),amount=money('amount'),category=picked('category'),wallet=picked('wallet'),date=$('date').value,move=type==='Transfer';
const miss=!amount?'Type an amount, such as 120 or 45.50.':!wallet?'Pick a wallet.':!category?move?'Pick the wallet it goes to.':'Pick a category.':move&&category===wallet?'Pick two different wallets.':!date?'Pick a date.':date>now()?'Pick today or an earlier day.':'';
tell(miss||'Saving...',miss?'bad':'');if(miss)return;
const entry={type,amount,category,wallet,date,note:$('note').value.trim()};give(editing?{body:{edit:{...entry,id:editing.id}},said:'Your changes were saved.'}:{entry})});
</script></html>`;
}
 
async function openPage(page) {
  // With saved data the form opens at once, and fresh balances fill in after.
  let data = load("cache", null);
  if (!data || data.locked) {
    data = await ask();
    if (data.error) throw new Error(data.error);
  }
  if (load("popups", false)) return page === "wallet" ? plainWallet(data) : plainForm(data);
  // On some iPhones a page loaded before it was on screen stayed blank, so it is shown first and then loaded.
  const web = new WebView(), html = formHtml(data, page);
  let open = true, next = "";
  const closed = web.present(true).then(() => { open = false; return null; });
  const copy = fm.joinPath(fm.documentsDirectory(), "money-widget-form.html");
  const late = () => new Promise(done => Timer.schedule(3000, false, () => done(false)));
  // True once the form is there and has been drawn.
  const shows = async loading => {
    await Promise.race([loading, late()]);
    return Promise.race([closed, late(), web.evaluateJavaScript("requestAnimationFrame(()=>completion(typeof ready==='function'));0", true)]);
  };
  let drawn = await shows(web.loadHTML(html));
  if (drawn === false && open) {
    fm.writeString(copy, html);
    drawn = await shows(web.loadFile(copy));
  }
  if (drawn === false) {
    store("popups", true);
    await closed;
    return page === "wallet" ? plainWallet(data) : plainForm(data);
  }
  const refreshed = (async () => {
    try {
      const problem = await sendWaiting();
      const fresh = await ask();
      if (open) await web.evaluateJavaScript(fresh.error ? `done(${js({ ok: false, message: fresh.error })});0` : `update(${js(fresh)});0`);
      if (open && problem) await web.evaluateJavaScript(`done(${js({ ok: false, message: problem })});0`);
    } catch (e) { /* no signal: the saved balances stay */ }
  })();
  while (open) {
    const form = await Promise.race([closed, web.evaluateJavaScript("ready(completion)", true)]);
    if (!form) break;
    if (form === "photo" || form === "connect") { next = form; continue; }
    await refreshed;
    const given = JSON.parse(form);
    const result = given.entry ? await save(given.entry) : await change(given.body, given.said);
    if (open) await web.evaluateJavaScript(`done(${js(result)});0`);
  }
  if (next === "photo") await pickPhoto();
  if (next === "connect") await connect();
}
 
// The same questions in iPhone pop-ups, for an iPhone that can't show the form.
async function plainForm(data) {
  try { await sendWaiting(); } catch (e) { /* no signal: they stay saved */ }
  const choose = async (title, names) => {
    const a = new Alert();
    a.title = title;
    names.forEach(name => a.addAction(name));
    a.addCancelAction("Cancel");
    return a.presentSheet();
  };
  const type = ["Spent", "Earned", null][await choose("What do you want to log?", ["Spent", "Earned", "Try the full page again"])];
  if (type === null) {
    store("popups", false);
    return say("Full page is back on", "Tap the widget to open it.");
  }
  if (!type) return;
  let amount = 0;
  while (!amount) {
    const a = new Alert();
    a.title = "Amount";
    a.message = "Such as 120 or 45.50";
    a.addTextField("0.00", "").setDecimalPadKeyboard();
    a.addAction("Next");
    a.addCancelAction("Cancel");
    if ((await a.presentAlert()) !== 0) return;
    const raw = a.textFieldValue(0).replace(/[$,\s]/g, "");
    amount = /^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(raw) ? Number(raw) : 0;
  }
  const category = data.categories[type][await choose("Category", data.categories[type])];
  if (!category) return;
  const wallet = data.wallets[await choose("Wallet", data.wallets.map(w => `${w.name} (${amountText(w.balance)})`))];
  if (!wallet) return;
  const result = await save({ type, amount, category, wallet: wallet.name, date: today(), note: "" });
  await say(result.ok ? "Done" : "Not saved", result.message);
}
 
async function plainWallet(data) {
  const total = data.wallets.reduce((sum, w) => sum + w.balance, 0);
  const lines = data.wallets.map(w => `${w.name}: ${amountText(w.balance)}`).join("\n");
  if (await say("Total funds: " + amountText(total), lines, "Log money")) await plainForm(data);
}
 
async function say(title, message, yes) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  if (yes) a.addAction(yes);
  a.addCancelAction(yes ? "Cancel" : "OK");
  return (await a.presentAlert()) === 0;
}
 
// Swaps the sheet's one-time code for a key that is made here and stays in this iPhone's Keychain.
async function connect() {
  const a = new Alert();
  a.title = "Connect your sheet";
  a.message = "Enter the web address of your sheet's script and the one-time code.";
  const old = Keychain.contains(URL_KEY) ? Keychain.get(URL_KEY) : "";
  a.addTextField("https://script.google.com/...", old);
  a.addTextField("One-time code", "");
  a.addAction("Connect");
  a.addCancelAction("Cancel");
  if ((await a.presentAlert()) !== 0) return;
  const url = a.textFieldValue(0).trim(), code = a.textFieldValue(1).trim().toUpperCase();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
    return say("Not connected", "The web address should start with https://script.google.com/macros/s/ and end with /exec.");
  }
  const key = (UUID.string() + UUID.string()).replace(/-/g, "").toLowerCase();
  try {
    const reply = await post(url, { pair: code, key, today: today() });
    if (!reply.wallets) return say("Not connected", reply.error || "The sheet sent an unexpected reply.");
    Keychain.set(URL_KEY, url);
    Keychain.set(SECRET_KEY, key);
    remember(reply); // so nothing from a sheet connected before stays on show
    await say("Connected", "Now add a medium Scriptable widget to your Home Screen and pick Money Widget.");
  } catch (e) {
    await say("Not connected", "The sheet did not answer. Check the web address and your connection, then use a new code.");
  }
}
 
const tapped = args.widgetAction ? args.widgetAction.id : "";
if (VIEWS.some(v => v[0] === tapped)) store("views", { ...load("views", {}), [viewKey]: tapped });
if (config.runsInWidget) {
  Script.setWidget(await makeWidget(config.widgetFamily));
} else if (args.queryParameters.photo) {
  await pickPhoto();
} else if (!Keychain.contains(URL_KEY)) {
  await connect();
} else {
  try {
    await openPage(args.queryParameters.page || "wallet");
  } catch (e) {
    if (await say("Can't reach your sheet", e.message, "Connect again")) await connect();
  }
}
Script.complete();
 
