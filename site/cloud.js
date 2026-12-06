/* Supabase: client, sign-in and progress sync */
const timedFetch = (url, opts = {}) => fetch(url, { ...opts, signal: opts.signal ?? AbortSignal.timeout(15000) });
const sb = window.CONFIG?.url && window.CONFIG?.key && window.supabase
  ? window.supabase.createClient(CONFIG.url, CONFIG.key, { auth: { flowType: "pkce" }, global: { fetch: timedFetch } })
  : null;
let me = null;           // signed-in member's profile
let userId = null;
let authDone;
const authReady = new Promise(resolve => { authDone = resolve; });

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
function explain(err) {
  console.error(err);
  if (String(err?.message).includes("rate_limited")) return "You're posting too fast. Wait a little and try again.";
  if (err?.code === "23514") return "Something in that form isn't valid. Check the lengths and links.";
  if (err?.code === "42501") return "You don't have permission to do that.";
  return "That didn't go through. Check your connection and try again.";
}

/* ---------- sync: local first, queued writes, safe to retry ---------- */
let pending = store.get("air.pending", {});
let seq = Date.now(), flushing = null, retries = 0, timer = null;
const savePending = () => store.set("air.pending", pending);
function schedule(ms = 800) { clearTimeout(timer); timer = setTimeout(flush, ms); }
syncHooks.push(id => {
  if (!store.get("air.owner", null)) return;   // anonymous work is merged at first sign-in
  pending[id] = ++seq; savePending(); schedule();
});

function flush() {
  if (!flushing) flushing = push().finally(() => { flushing = null; });
  return flushing;
}
async function push() {
  const batch = { ...pending }, ids = Object.keys(batch).filter(id => BY_ID[id]);
  if (!me || !ids.length) return;
  const mine = ids.filter(id => status[id]), gone = ids.filter(id => !status[id]);
  const withNote = ids.filter(id => notes[id]), noNote = ids.filter(id => !notes[id]);
  try {
    if (mine.length) await run(sb.from("progress").upsert(mine.map(id => ({ user_id: userId, topic_id: id, status: status[id] }))));
    if (gone.length) await run(sb.from("progress").delete().eq("user_id", userId).in("topic_id", gone));
    if (withNote.length) await run(sb.from("private_notes").upsert(withNote.map(id => ({ user_id: userId, topic_id: id, body: notes[id].t, links: notes[id].l }))));
    if (noNote.length) await run(sb.from("private_notes").delete().eq("user_id", userId).in("topic_id", noNote));
    for (const id of Object.keys(batch)) if (pending[id] === batch[id]) delete pending[id];
    savePending(); retries = 0;
    dispatchEvent(new Event("progress-synced"));
    if (Object.keys(pending).length) schedule();
  } catch (err) {
    console.error(err);
    if (retries === 0) toast("Couldn't sync. Your changes are kept here and will retry.");
    if (retries < 6) schedule(1000 * 2 ** retries++ + Math.random() * 500);
  }
}
addEventListener("online", () => { retries = 0; flush(); });

async function merge() {
  const owner = store.get("air.owner", null);
  if (owner && owner !== userId) { status = {}; notes = {}; pending = {}; }   // another person's data on a shared device
  const first = owner !== userId;
  const [rows, noteRows] = await Promise.all([
    run(sb.from("progress").select("topic_id,status").eq("user_id", userId)),
    run(sb.from("private_notes").select("topic_id,body,links").eq("user_id", userId))
  ]);
  const remoteS = Object.fromEntries(rows.map(r => [r.topic_id, r.status]));
  const remoteN = Object.fromEntries(noteRows.map(r => [r.topic_id, { t: r.body, l: r.links }]));
  const s = {}, n = {};
  for (const { id } of ALL) {
    const keepLocal = pending[id] || (first && !remoteS[id] && !remoteN[id] && (status[id] || notes[id]));
    if (keepLocal) pending[id] = pending[id] || ++seq;
    const st = keepLocal ? status[id] : remoteS[id], nt = keepLocal ? notes[id] : remoteN[id];
    if (st) s[id] = st;
    if (nt) n[id] = nt;
  }
  status = s; notes = n;
  store.set("air.status", s); store.set("air.notes", n); store.set("air.owner", userId);
  savePending();
  await flush();
}

/* ---------- auth ---------- */
function rememberPage() {
  if (!isAuthHash(location.hash)) sessionStorage.setItem("air.return", location.hash || "#/");
}
async function signIn() {
  if (!sb) return toast("Sign-in isn't set up yet.");
  rememberPage();
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
  if (error) toast(explain(error));
}
async function signOut() {
  await flush();
  if (Object.keys(pending).length && !confirm("Some changes haven't synced and will be lost if you sign out. Sign out anyway?")) return;
  const { error } = await sb.auth.signOut();
  if (error) return toast(explain(error));
  status = {}; notes = {}; pending = {};
  ["air.status", "air.notes", "air.pending", "air.owner"].forEach(k => localStorage.removeItem(k));
  location.hash = "#/";
}
function drawAccount() {
  const el = $("account");
  el.hidden = false;
  el.innerHTML = me ? `<a class="btn ghost sm who" href="#/u/${encodeURIComponent(userId)}">${esc(me.name)}</a>` : '<a class="btn ghost sm" href="#/login" data-signin>Log in</a><a class="btn sm" href="#/signup" data-signin="signup">Sign up</a>';
}
async function onSession(session) {
  const id = session?.user?.id ?? null;
  if (id === userId) { if (!id) authDone(); return; }   // the first call for a member resolves authReady
  userId = id; me = null;
  try {
    if (id) {
      me = await run(sb.from("profiles").select("id,name,github,linkedin,listed,is_admin").eq("id", id).single());
      await merge();
      const back = sessionStorage.getItem("air.return");
      sessionStorage.removeItem("air.return");
      if (back) location.hash = back;
      else if (isAuthHash(location.hash)) location.hash = "#/community";
    }
  } catch (err) { toast(explain(err)); }
  authDone();
  drawAccount();
  if (shown !== null) mount();
  if ($("drawer").open) openTopic(topic);
}
function startAuth() {
  drawAccount();
  if (!sb) return authDone();
  sb.auth.onAuthStateChange((_event, session) => setTimeout(() => onSession(session), 0));
  const failed = new URLSearchParams(location.search).get("error_description");
  if (failed) toast("Sign-in failed: " + failed.slice(0, 120));
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-signin]");
  if (!el) return;
  e.preventDefault();
  rememberPage();
  location.hash = el.dataset.signin === "signup" ? "#/signup" : "#/login";
});
