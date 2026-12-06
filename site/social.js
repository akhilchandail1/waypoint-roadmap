/* Projects with upvotes and replies, shared notes and links, and the chat channel */
const AUTHOR = table => `author:profiles!${table}_user_id_fkey(name,github,linkedin)`;
const when = iso => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const canDelete = row => row.user_id === userId || me?.is_admin;
const delButton = row => canDelete(row) ? `<button class="link danger" data-delete="${row.id}">Delete</button>` : "";
const byline = row => `<p class="byline">${avatar({ id: row.user_id, name: row.author?.name }, "")}${userLink(row.user_id, row.author?.name)} <time datetime="${esc(row.created_at)}">${when(row.created_at)}</time>${profileLinks(row.author || {})}</p>`;
const extLink = (url, label) => url && safeLink(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener nofollow ugc">${label}</a>` : "";

/* Disables the submit button while sending, so a double click can't post twice. */
function onSubmit(form, send) {
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const button = form.querySelector("button:not([type=button])"), error = form.querySelector(".error");
    if (button.disabled) return;
    button.disabled = true; error.textContent = "";
    try { error.textContent = (await send(form.elements)) || ""; }
    catch (err) { error.textContent = explain(err); }
    button.disabled = false;
  });
}
async function remove(table, id, after) {
  if (!confirm("Delete this permanently?")) return;
  try { await run(sb.from(table).delete().eq("id", id)); after(); } catch (err) { toast(explain(err)); }
}
/* A newest-first list that loads page by page. */
function pager(el, alive, fetchPage, draw, emptyText) {
  const list = el.querySelector("[data-list]"), more = el.querySelector("[data-more]");
  let rows = [];
  async function next(reset) {
    const page = await fetchPage(reset ? 0 : rows.length);
    if (!alive()) return;
    rows = reset ? page : rows.concat(page.filter(p => !rows.some(r => r.id === p.id)));
    more.hidden = page.length < 20;
    list.innerHTML = rows.length ? rows.map(draw).join("") : `<p class="empty">${emptyText}</p>`;
  }
  more.addEventListener("click", () => next().catch(err => toast(explain(err))));
  return { next, rows: () => rows, redraw: () => { list.innerHTML = rows.map(draw).join(""); } };
}

/* ---------- projects ---------- */
const projectCard = (p, voted, full) => `<article class="post">
  <button class="vote" data-vote="${p.id}" aria-pressed="${voted.has(p.id)}" aria-label="Upvote ${esc(p.title)}, ${p.upvote_count} votes"><span aria-hidden="true">▲</span><b class="num">${p.upvote_count}</b></button>
  <div><h3>${full ? esc(p.title) : `<a href="#/projects/${p.id}">${esc(p.title)}</a>`}</h3>${byline(p)}
  <p class="body ${full ? "" : "clamp"}">${esc(p.description)}</p>
  <p class="actions">${extLink(p.repo_url, "Code")}${extLink(p.demo_url, "Live demo")}${full ? "" : `<a href="#/projects/${p.id}">${p.reply_count} ${p.reply_count === 1 ? "reply" : "replies"}</a>`}${delButton(p)}</p></div></article>`;

async function myVotes(ids) {
  if (!ids.length) return [];
  return (await run(sb.from("project_votes").select("project_id").eq("user_id", userId).in("project_id", ids))).map(v => v.project_id);
}
async function toggleVote(button, project, voted, redraw) {
  if (button.disabled) return;
  button.disabled = true;
  const had = voted.has(project.id);
  try {
    if (had) await run(sb.from("project_votes").delete().eq("project_id", project.id).eq("user_id", userId));
    else await run(sb.from("project_votes").upsert({ project_id: project.id, user_id: userId }, { ignoreDuplicates: true }));
    had ? voted.delete(project.id) : voted.add(project.id);
    project.upvote_count = (await run(sb.from("projects").select("upvote_count").eq("id", project.id).single())).upvote_count;
    redraw();
  } catch (err) { button.disabled = false; toast(explain(err)); }
}
const PROJECT_COLS = `id,user_id,title,description,repo_url,demo_url,upvote_count,reply_count,created_at,${AUTHOR("projects")}`;
const PROJECT_SUB = "Show what you built. Upvote and reply to help each other improve.";

async function projectList(el, alive) {
  let sort = "top";
  const voted = new Set();
  el.innerHTML = shell(`${head("Projects", PROJECT_SUB)}${projectTabs("community")}
    <details class="compose"><summary class="btn">Post a project</summary><form class="form" novalidate>
      <label class="field">Project name<input name="title" maxlength="100"></label>
      <label class="field">What it does and what you learned<textarea name="description" maxlength="4000"></textarea></label>
      <label class="field">Code link (optional)<input name="repo" inputmode="url" placeholder="https://github.com/you/project"></label>
      <label class="field">Live demo (optional)<input name="demo" inputmode="url" placeholder="https://"></label>
      <p class="error" role="alert"></p><div class="actions"><button class="btn">Publish project</button></div></form></details>
    <div class="seg" role="group" aria-label="Sort projects"><button data-sort="top" aria-pressed="true">Most upvoted</button><button data-sort="new" aria-pressed="false">Newest</button></div>
    <div class="posts" data-list><p class="empty">Loading…</p></div><button class="btn ghost" data-more hidden>Show more projects</button>`);
  const list = pager(el, alive, async from => {
    let query = sb.from("projects").select(PROJECT_COLS);
    if (sort === "top") query = query.order("upvote_count", { ascending: false });
    const rows = await run(query.order("id", { ascending: false }).range(from, from + 19));
    (await myVotes(rows.map(r => r.id))).forEach(id => voted.add(id));
    return rows;
  }, p => projectCard(p, voted), "No projects yet. Post the first one.");
  const form = el.querySelector("form");
  onSubmit(form, async f => {
    const row = { user_id: userId, title: f.title.value.trim(), description: f.description.value.trim(), repo_url: withHttps(f.repo.value.trim()) || null, demo_url: withHttps(f.demo.value.trim()) || null };
    if (row.title.length < 3) return "Give the project a name of at least 3 characters.";
    if (row.description.length < 10) return "Describe it in at least 10 characters.";
    if ([row.repo_url, row.demo_url].some(u => u && !safeLink(u))) return "Links must be full https:// addresses.";
    await run(sb.from("projects").insert(row));
    form.reset(); el.querySelector("details").open = false;
    sort = "new"; el.querySelectorAll("[data-sort]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === sort));
    await list.next(true); toast("Project published");
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.sort) { sort = b.dataset.sort; el.querySelectorAll("[data-sort]").forEach(x => x.setAttribute("aria-pressed", x === b)); list.next(true).catch(err => toast(explain(err))); }
    if (b.dataset.vote) toggleVote(b, list.rows().find(p => p.id === +b.dataset.vote), voted, list.redraw);
    if (b.dataset.delete) remove("projects", b.dataset.delete, () => list.next(true));
  });
  await list.next(true);
}

async function projectDetail(el, id, alive) {
  const project = await run(sb.from("projects").select(PROJECT_COLS).eq("id", id).maybeSingle());
  if (!alive()) return;
  if (!project) { el.innerHTML = shell('<p class="empty">That project no longer exists. <a href="#/projects">Back to projects</a></p>'); return; }
  const voted = new Set(await myVotes([project.id]));
  el.innerHTML = shell(`<p><a href="#/projects">← All projects</a></p><div class="posts" data-project></div>
    <h2>Replies</h2><div class="posts" data-list></div><button class="btn ghost" data-more hidden>Show older replies</button>
    <form class="form" novalidate><label class="field">Your reply<textarea name="body" maxlength="2000"></textarea></label><p class="error" role="alert"></p><div class="actions"><button class="btn">Post reply</button></div></form>`);
  const drawProject = () => { el.querySelector("[data-project]").innerHTML = projectCard(project, voted, true); };
  drawProject();
  const replies = pager(el, alive, from => run(sb.from("project_replies").select(`id,user_id,body,created_at,${AUTHOR("project_replies")}`).eq("project_id", project.id).order("id", { ascending: false }).range(from, from + 19)),
    r => `<article class="reply">${byline(r)}<p class="body">${esc(r.body)}</p>${delButton(r)}</article>`, "No replies yet.");
  onSubmit(el.querySelector("form"), async f => {
    const body = f.body.value.trim();
    if (!body) return "Write a reply first.";
    await run(sb.from("project_replies").insert({ user_id: userId, project_id: project.id, body }));
    f.body.value = ""; await replies.next(true);
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.vote) toggleVote(b, project, voted, drawProject);
    if (b.dataset.delete) {
      const isProject = b.closest("[data-project]");
      remove(isProject ? "projects" : "project_replies", b.dataset.delete, () => isProject ? (location.hash = "#/projects") : replies.next(true));
    }
  });
  await replies.next(true);
}
PAGES.projects = {
  title: "Projects",
  load: members("Projects", PROJECT_SUB, (el, arg, alive) => /^\d+$/.test(arg || "") ? projectDetail(el, arg, alive) : projectList(el, alive))
};

/* ---------- shared notes and links ---------- */
const SHARE_SUB = "Notes and links that members chose to publish.";
async function publishShare({ topic = null, title, body = "", url = null }) {
  await run(sb.from("shares").insert({ user_id: userId, topic_id: topic, title: title.slice(0, 120), body: body.slice(0, 5000), url }));
}
const shareCard = s => `<article class="reply">${s.topic_id && BY_ID[s.topic_id] ? `<a class="tag core" href="#/topic/${s.topic_id}">${esc(BY_ID[s.topic_id].title)}</a>` : ""}<h3>${esc(s.title)}</h3>${byline(s)}${s.body ? `<p class="body">${esc(s.body)}</p>` : ""}<p class="actions">${extLink(s.url, "Open link ↗")}${delButton(s)}</p></article>`;

PAGES.library = {
  title: "Shared notes and links", nav: "community",
  load: members("Shared notes and links", SHARE_SUB, async (el, arg, alive) => {
    const only = BY_ID[arg] ? arg : "";
    el.innerHTML = shell(`${head("Shared notes and links", SHARE_SUB)}${communityTabs("lib")}
      <details class="compose"><summary class="btn">Share something</summary><form class="form" novalidate>
        <label class="field">Title<input name="title" maxlength="120"></label>
        <label class="field">Topic (optional)<select name="topic"><option value="">No topic</option>${STAGES.map(s => `<optgroup label="${esc(s.name)}">${s.items.map(t => `<option value="${t.id}" ${t.id === only ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <label class="field">Link<input name="url" inputmode="url" placeholder="https://"></label>
        <label class="field">Note<textarea name="body" maxlength="5000"></textarea></label>
        <p class="error" role="alert"></p><div class="actions"><button class="btn">Publish</button></div></form></details>
      ${only ? `<p class="filtered">Showing ${esc(BY_ID[only].title)}. <a href="#/library">Show everything</a></p>` : ""}
      <div class="posts" data-list><p class="empty">Loading…</p></div><button class="btn ghost" data-more hidden>Show more</button>`);
    const list = pager(el, alive, from => {
      let query = sb.from("shares").select(`id,user_id,topic_id,title,body,url,created_at,${AUTHOR("shares")}`);
      if (only) query = query.eq("topic_id", only);
      return run(query.order("id", { ascending: false }).range(from, from + 19));
    }, shareCard, "Nothing shared yet. Publish the first note or link.");
    const form = el.querySelector("form");
    onSubmit(form, async f => {
      const title = f.title.value.trim(), body = f.body.value.trim(), url = withHttps(f.url.value.trim()) || null;
      if (!title) return "Add a title.";
      if (!url && !body) return "Add a link or a note.";
      if (url && !safeLink(url)) return "Links must be full https:// addresses.";
      await publishShare({ topic: f.topic.value || null, title, body, url });
      form.reset(); el.querySelector("details").open = false; await list.next(true); toast("Published");
    });
    el.addEventListener("click", e => { const b = e.target.closest("[data-delete]"); if (b) remove("shares", b.dataset.delete, () => list.next(true)); });
    await list.next(true);
  })
};

/* ---------- chat ---------- */
const CHAT_SUB = "One channel for everyone following the roadmap.";
PAGES.chat = {
  title: "Chat",
  load: members("Community chat", CHAT_SUB, async (el, _arg, alive) => {
    const COLS = `id,user_id,body,created_at,${AUTHOR("messages")}`;
    const msgs = new Map(), flair = new Map();
    el.innerHTML = shell(`${head("Community chat", CHAT_SUB)}<div class="chat"><p class="live" data-live role="status">Connecting…</p>
      <div class="log" data-log tabindex="0" aria-label="Messages"><button class="btn ghost sm" data-older hidden>Load older messages</button><div data-items aria-live="polite"></div></div>
      <form class="send" novalidate><textarea name="body" maxlength="2000" rows="2" aria-label="Message" placeholder="Write a message. Enter sends, Shift+Enter adds a line."></textarea><button class="btn">Send</button><p class="error" role="alert"></p></form></div>`);
    const log = el.querySelector("[data-log]"), items = el.querySelector("[data-items]"), older = el.querySelector("[data-older]");
    function message(m) {
      const name = m.author?.name || "Member", f = flair.get(m.user_id);
      return `<article class="msg ${m.user_id === userId ? "mine" : ""}" style="--h:${hue(m.user_id)}"><a href="#/u/${encodeURIComponent(m.user_id)}" aria-label="${esc(name)}'s profile">${avatar({ id: m.user_id, name }, "")}</a>
        <div class="bubble"><p class="byline">${userLink(m.user_id, name)}${f ? `<span class="flair">Stage ${Number(f.stage_no)} · ${Number(f.points)} pts</span>` : " "}<time datetime="${esc(m.created_at)}">${when(m.created_at)}</time></p><p class="body">${esc(m.body)}</p>${delButton(m)}</div></article>`;
    }
    function draw(stick) {
      const bottom = stick || log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      const rows = [...msgs.values()].sort((a, b) => a.id - b.id);
      items.innerHTML = rows.length ? rows.map(message).join("") : '<p class="empty">No messages yet. Say hello.</p>';
      if (bottom) log.scrollTop = log.scrollHeight;
    }
    async function fetchMessages(before) {
      let query = sb.from("messages").select(COLS).order("id", { ascending: false }).limit(50);
      if (before) query = query.lt("id", before);
      const rows = await run(query);
      if (!alive()) return;
      rows.forEach(r => msgs.set(r.id, r));
      if (before || msgs.size === rows.length) older.hidden = rows.length < 50;
      draw(!before);
    }
    const channel = sb.channel("community-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async ({ new: row }) => {
        if (msgs.has(row.id)) return;
        try { const full = await run(sb.from("messages").select(COLS).eq("id", row.id).maybeSingle()); if (full && alive()) { msgs.set(full.id, full); draw(); } }
        catch (err) { console.error(err); }
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, ({ old }) => { if (msgs.delete(old.id)) draw(); })
      .subscribe(state => {
        if (!alive()) return;
        el.querySelector("[data-live]").textContent = state === "SUBSCRIBED" ? "Live" : "Reconnecting…";
        if (state === "SUBSCRIBED") fetchMessages().catch(err => toast(explain(err)));   // fill any gap
      });
    onLeave(() => sb.removeChannel(channel));
    const form = el.querySelector("form");
    onSubmit(form, async f => {
      const body = f.body.value.trim();
      if (!body) return;
      const row = await run(sb.from("messages").insert({ user_id: userId, body }).select(COLS).single());
      f.body.value = ""; msgs.set(row.id, row); draw(true);
    });
    form.elements.body.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    el.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (b?.dataset.delete) remove("messages", b.dataset.delete, () => { msgs.delete(+b.dataset.delete); draw(); });
      if (b && "older" in b.dataset) fetchMessages(Math.min(...msgs.keys())).catch(err => toast(explain(err)));
    });
    run(sb.rpc("leaderboard", { page_size: 100 }))   // stage and points next to names; chat works without them
      .then(rows => { if (!alive()) return; rows.forEach(r => flair.set(r.id, r)); if (msgs.size) draw(); })
      .catch(err => console.error(err));
    await fetchMessages();
  })
};

/* Everything is registered: start. */
addEventListener("hashchange", route);
startAuth();
route();
