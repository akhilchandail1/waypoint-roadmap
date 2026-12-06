/* State, shared helpers and routing */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const LEVEL = { core: "Core", rec: "Recommended", opt: "Optional" };
const STATUS = { "": "To do", doing: "Learning", done: "Done", skip: "Skip" };
const safeLink = u => { try { const x = new URL(u); return x.protocol === "https:" && x.hostname.includes("."); } catch { return false; } };
const withHttps = u => u && !/^[a-z]+:/i.test(u) ? "https://" + u : u;

const ALL = STAGES.flatMap((stage, i) => {
  stage.n = i + 1;
  stage.items = stage.topics.map(a => ({ id: a[0], title: a[1], level: a[2], desc: a[3], learn: a[4], project: a[5], links: a[6], stage }));
  return stage.items;
});
const BY_ID = Object.fromEntries(ALL.map(t => [t.id, t]));
const PROJECT_IDEAS = ALL.filter(t => t.project);

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast("Couldn't save. Browser storage is full or blocked."); } }
};
let status = store.get("air.status", {});
let notes = store.get("air.notes", {});
const syncHooks = [];            // called with a topic id after a local change
const changed = id => syncHooks.forEach(fn => fn(id));

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("on"), 3600);
}
function setStatus(id, value) {
  if (value) status[id] = value; else delete status[id];
  store.set("air.status", status);
  changed(id);
}

/* Only a real Discord invite is ever linked from the footer. */
const invite = window.CONFIG?.discord || "";
if (/^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(invite)) { $("discord").href = invite; $("discord").hidden = false; }

/* Progress counts Core and Recommended topics; skipped ones count as cleared. */
const cleared = t => status[t.id] === "done" || status[t.id] === "skip";
function progress(items) {
  const counted = items.filter(t => t.level !== "opt");
  const done = counted.filter(cleared).length;
  return { done, total: counted.length, pct: counted.length ? Math.round(done / counted.length * 100) : 0 };
}
const bar = p => `<span class="bar${p.pct === 100 ? " full" : ""}"><i style="width:${p.pct}%"></i></span>`;
const nextTopic = () => ALL.find(t => status[t.id] === "doing") || ALL.find(t => t.level === "core" && !status[t.id]);

/* Routing. A page is either { title, html(arg), bind(el) } for local data,
   or { title, load(el, arg, alive) } for community data. */
const PAGES = {};
let base = null, shown = null, view = null, token = 0, cleanups = [];
const onLeave = fn => cleanups.push(fn);

function parse() {
  const [, name = "", arg] = location.hash.split("/");
  if (name === "topic" && BY_ID[arg]) return { topic: BY_ID[arg] };
  if (name === "roadmap") return { base: "#/", anchor: arg };
  return { base: PAGES[name] && name ? `#/${name}${arg ? "/" + arg : ""}` : "#/" };
}
function mount() {
  cleanups.splice(0).forEach(fn => fn());
  const [, name = "", arg] = base.split("/");
  const page = PAGES[name || "home"];
  const el = document.createElement("div");
  const mine = ++token;
  $("main").replaceChildren(el);
  view = { page, el, arg };
  document.title = page.title === "AI Engineer Roadmap" ? "Waypoint · AI Engineer Roadmap" : `${page.title} · Waypoint`;
  document.querySelectorAll("[data-nav]").forEach(a => a.toggleAttribute("aria-current", false));
  document.querySelector(`[data-nav="${page.nav || name || "home"}"]`)?.setAttribute("aria-current", "page");
  if (page.html) { el.innerHTML = page.html(arg); page.bind?.(el); }
  else Promise.resolve(page.load(el, arg, () => mine === token)).catch(err => {
    console.error(err);
    if (mine === token) el.innerHTML = `<div class="wrap page"><p class="empty">This page couldn't load. Check your connection and reload.</p></div>`;
  });
}
/* Redraw local pages after progress changes, keeping keyboard focus. */
function render() {
  if (!view?.page.html) return;
  const key = document.activeElement?.dataset?.key;
  view.el.innerHTML = view.page.html(view.arg);
  if (key) view.el.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}
function route() {
  const r = parse();
  if (r.topic) base = base || "#/";
  else base = r.base;
  if (base !== shown) {
    mount();
    if (shown !== null) window.scrollTo({ top: 0, behavior: "instant" });
    shown = base;
  }
  if (r.anchor) $("s-" + r.anchor)?.scrollIntoView();
  if ($("palette").open) $("palette").close();
  if (r.topic) openTopic(r.topic); else if ($("drawer").open) $("drawer").close();
}
document.querySelector(".skip").addEventListener("click", e => { e.preventDefault(); $("main").focus(); });
