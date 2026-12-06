/* Idea forum: suggest a project, support it, join in building it, discuss it */
const FORUM_SUB = "Suggest a project, support the ones you like, and team up on them.";
const IDEA_COLS = () => `id,user_id,title,description,support_count,builder_count,reply_count,created_at,${AUTHOR("project_ideas")}`;
const BUILDER_COLS = () => `idea_id,user_id,note,created_at,${AUTHOR("idea_builders")}`;
const plural = (n, one, many) => `${Number(n)} ${n === 1 ? one : many}`;

const faces = (list, total) => `<span class="faces">${list.slice(0, 5).map(b => `<a href="#/u/${encodeURIComponent(b.user_id)}" aria-label="${esc(b.author?.name || "Member")}'s profile">${avatar({ id: b.user_id, name: b.author?.name }, "doing")}</a>`).join("")}${total > Math.min(list.length, 5) ? `<span class="av more">+${total - Math.min(list.length, 5)}</span>` : ""}</span>`;

function ideaCard(idea, state, full) {
  const builders = state.builders.get(idea.id) || [], joined = state.joined.has(idea.id);
  return `<article class="post">
    <button class="vote" data-support="${idea.id}" aria-pressed="${state.supported.has(idea.id)}" aria-label="Support ${esc(idea.title)}, ${Number(idea.support_count)} supporting"><span aria-hidden="true">▲</span><b class="num">${Number(idea.support_count)}</b></button>
    <div><h3>${full ? esc(idea.title) : `<a href="#/forum/${idea.id}">${esc(idea.title)}</a>`}</h3>${byline(idea)}
    <p class="body ${full ? "" : "clamp"}">${esc(idea.description)}</p>
    <div class="crewline">${idea.builder_count ? `${faces(builders, idea.builder_count)}<span>${plural(idea.builder_count, "person", "people")} working on it</span>` : "<span>Nobody is working on it yet</span>"}</div>
    <p class="actions"><button class="btn sm ${joined ? "" : "ghost"}" data-join="${idea.id}" aria-pressed="${joined}">${joined ? "✓ You're working on it" : "I'm working on it too"}</button>${full ? "" : `<a href="#/forum/${idea.id}">${plural(idea.reply_count, "reply", "replies")}</a>`}${delButton(idea)}</p></div></article>`;
}

/* What this member supports or builds, plus builder circles, for the ideas on screen. */
async function loadIdeaState(state, ids) {
  if (!ids.length) return;
  const [supported, joined, builders] = await Promise.all([
    run(sb.from("idea_supports").select("idea_id").eq("user_id", userId).in("idea_id", ids)),
    run(sb.from("idea_builders").select("idea_id").eq("user_id", userId).in("idea_id", ids)),
    run(sb.from("idea_builders").select(BUILDER_COLS()).in("idea_id", ids).order("created_at", { ascending: true }).limit(200))
  ]);
  ids.forEach(id => { state.supported.delete(id); state.joined.delete(id); state.builders.set(id, builders.filter(b => b.idea_id === id)); });
  supported.forEach(r => state.supported.add(r.idea_id));
  joined.forEach(r => state.joined.add(r.idea_id));
}

/* Support and "working on it" are both on/off rows owned by the member. */
async function toggleIdea(button, table, idea, state, redraw, note = "") {
  if (button.disabled) return;
  button.disabled = true;
  const had = (table === "idea_supports" ? state.supported : state.joined).has(idea.id);
  try {
    if (had) await run(sb.from(table).delete().eq("idea_id", idea.id).eq("user_id", userId));
    else {
      const row = { idea_id: idea.id, user_id: userId, ...(table === "idea_builders" ? { note } : {}) };
      const { error } = await sb.from(table).insert(row);
      if (error && error.code !== "23505") throw error;   // already there: a repeat click is fine
    }
    Object.assign(idea, await run(sb.from("project_ideas").select("support_count,builder_count,reply_count").eq("id", idea.id).single()));
    await loadIdeaState(state, [idea.id]);
    redraw();
  } catch (err) { button.disabled = false; toast(explain(err)); }
}
const newIdeaState = () => ({ supported: new Set(), joined: new Set(), builders: new Map() });

async function ideaList(el, alive) {
  let sort = "top";
  const state = newIdeaState();
  el.innerHTML = shell(`${head("Idea forum", FORUM_SUB)}${projectTabs("forum")}
    <details class="compose"><summary class="btn">Suggest an idea</summary><form class="form" novalidate>
      <label class="field">Idea<input name="title" maxlength="100" placeholder="A study buddy that quizzes you from your notes"></label>
      <label class="field">What should it do, and who do you need?<textarea name="description" maxlength="4000"></textarea></label>
      <p class="error" role="alert"></p><div class="actions"><button class="btn">Post idea</button></div></form></details>
    <div class="seg" role="group" aria-label="Sort ideas"><button data-sort="top" aria-pressed="true">Most supported</button><button data-sort="new" aria-pressed="false">Newest</button></div>
    <div class="posts" data-list><p class="empty">Loading…</p></div><button class="btn ghost" data-more hidden>Show more ideas</button>`);
  const list = pager(el, alive, async from => {
    let query = sb.from("project_ideas").select(IDEA_COLS());
    if (sort === "top") query = query.order("support_count", { ascending: false });
    const rows = await run(query.order("id", { ascending: false }).range(from, from + 19));
    await loadIdeaState(state, rows.map(r => r.id));
    return rows;
  }, idea => ideaCard(idea, state), "No ideas yet. Suggest the first one.");
  const form = el.querySelector("form");
  onSubmit(form, async f => {
    const title = f.title.value.trim(), description = f.description.value.trim();
    if (title.length < 3) return "Give the idea a name of at least 3 characters.";
    if (description.length < 10) return "Describe it in at least 10 characters.";
    await run(sb.from("project_ideas").insert({ user_id: userId, title, description }));
    form.reset(); el.querySelector("details").open = false;
    sort = "new"; el.querySelectorAll("[data-sort]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === sort));
    await list.next(true); toast("Idea posted");
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const find = id => list.rows().find(r => r.id === +id);
    if (b.dataset.sort) { sort = b.dataset.sort; el.querySelectorAll("[data-sort]").forEach(x => x.setAttribute("aria-pressed", x === b)); list.next(true).catch(err => toast(explain(err))); }
    if (b.dataset.support) toggleIdea(b, "idea_supports", find(b.dataset.support), state, list.redraw);
    if (b.dataset.join) toggleIdea(b, "idea_builders", find(b.dataset.join), state, list.redraw);
    if (b.dataset.delete) remove("project_ideas", b.dataset.delete, () => list.next(true));
  });
  await list.next(true);
}

async function ideaDetail(el, id, alive) {
  const idea = await run(sb.from("project_ideas").select(IDEA_COLS()).eq("id", id).maybeSingle());
  if (!alive()) return;
  if (!idea) { el.innerHTML = shell('<p class="empty">That idea no longer exists. <a href="#/forum">Back to the forum</a></p>'); return; }
  const state = newIdeaState();
  await loadIdeaState(state, [idea.id]);
  if (!alive()) return;
  el.innerHTML = shell(`<p><a href="#/forum">← All ideas</a></p><div class="posts" data-idea></div>
    <h2>Team</h2><div data-team></div>
    <h2>Discussion</h2><div class="posts" data-list></div><button class="btn ghost" data-more hidden>Show older replies</button>
    <form class="form" novalidate><label class="field">Your reply<textarea name="body" maxlength="2000" placeholder="Ask a question, propose a plan, or say how to reach you"></textarea></label><p class="error" role="alert"></p><div class="actions"><button class="btn">Post reply</button></div></form>`);
  function draw() {
    const team = state.builders.get(idea.id) || [];
    el.querySelector("[data-idea]").innerHTML = ideaCard(idea, state, true);
    el.querySelector("[data-team]").innerHTML = `${team.length ? `<ul class="people team">${team.map(b => `<li>${avatar({ id: b.user_id, name: b.author?.name }, "doing")}<span>${userLink(b.user_id, b.author?.name)}${b.note ? `<small>${esc(b.note)}</small>` : ""}${profileLinks(b.author || {})}</span></li>`).join("")}</ul>` : '<p class="hint">No one has joined yet.</p>'}
      ${state.joined.has(idea.id) ? "" : '<div class="joinline"><input data-note maxlength="200" aria-label="How you want to help (optional)" placeholder="How you want to help (optional)"><button class="btn sm" data-join-note>Join the team</button></div>'}`;
  }
  draw();
  const replies = pager(el, alive, from => run(sb.from("idea_replies").select(`id,user_id,body,created_at,${AUTHOR("idea_replies")}`).eq("idea_id", idea.id).order("id", { ascending: false }).range(from, from + 19)),
    r => `<article class="reply">${byline(r)}<p class="body">${esc(r.body)}</p>${delButton(r)}</article>`, "No replies yet.");
  onSubmit(el.querySelector("form"), async f => {
    const body = f.body.value.trim();
    if (!body) return "Write a reply first.";
    await run(sb.from("idea_replies").insert({ user_id: userId, idea_id: idea.id, body }));
    f.body.value = ""; await replies.next(true);
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.support) toggleIdea(b, "idea_supports", idea, state, draw);
    if (b.dataset.join) toggleIdea(b, "idea_builders", idea, state, draw);
    if ("joinNote" in b.dataset) toggleIdea(b, "idea_builders", idea, state, draw, el.querySelector("[data-note]").value.trim());
    if (b.dataset.delete) {
      const isIdea = b.closest("[data-idea]");
      remove(isIdea ? "project_ideas" : "idea_replies", b.dataset.delete, () => isIdea ? (location.hash = "#/forum") : replies.next(true));
    }
  });
  await replies.next(true);
}

PAGES.forum = {
  title: "Idea forum", nav: "projects",
  load: members("Idea forum", FORUM_SUB, (el, arg, alive) => /^\d+$/.test(arg || "") ? ideaDetail(el, arg, alive) : ideaList(el, alive))
};
