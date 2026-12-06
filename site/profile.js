/* Member profile page and the notes members shared on a topic */
const handle = name => "u/" + (String(name).toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "member");
const day = iso => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/* GitHub and LinkedIn under the name. Says so when a member hasn't added any. */
function headerLinks(p, own) {
  const links = profileLinks(p);
  const missing = !p.github || !p.linkedin;
  const hint = own && missing ? '<a href="#/profile">Add your GitHub or LinkedIn</a>' : links.includes("<a ") ? "" : "No GitHub or LinkedIn added yet";
  return `<div class="who-links">${links}${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
}

/* In the topic panel: open a member's note or link without leaving the topic. */
async function drawTopicShares(t) {
  const box = $("topic-shares");
  if (!box || !me) return;
  const current = () => box.isConnected && topic === t;
  const SIZE = 10;
  let rows = [], more = false;
  const item = s => `<details class="shared" data-share-id="${s.id}"><summary>${avatar({ id: s.user_id, name: s.author?.name }, "")}<span><b>${esc(s.title)}</b><small>${esc(s.author?.name || "Member")} · ${when(s.created_at)}${s.url ? " · link" : ""}</small></span></summary>
    <div>${s.body ? `<p class="body">${esc(s.body)}</p>` : ""}<p class="actions">${extLink(s.url, "Open link ↗")}${userLink(s.user_id, "View profile")}</p></div></details>`;
  async function next() {
    const page = await run(sb.from("shares").select(`id,user_id,title,body,url,created_at,${AUTHOR("shares")}`).eq("topic_id", t.id).order("id", { ascending: false }).range(rows.length, rows.length + SIZE - 1));
    if (!current()) return;
    const open = [...box.querySelectorAll("details[open]")].map(d => d.dataset.shareId);
    rows = rows.concat(page); more = page.length === SIZE;
    box.innerHTML = `<h3>Shared by members</h3>${rows.length ? rows.map(item).join("") : '<p class="hint">No shared notes or links on this topic yet.</p>'}${more ? '<button class="btn ghost sm" data-more-shares>Show more</button>' : ""}`;
    open.forEach(id => box.querySelector(`[data-share-id="${CSS.escape(id)}"]`)?.setAttribute("open", ""));
    box.querySelector("[data-more-shares]")?.addEventListener("click", e => { e.target.disabled = true; next().catch(err => { e.target.disabled = false; toast(explain(err)); }); });
  }
  try { await next(); }
  catch (err) { console.error(err); if (current()) box.innerHTML = '<p class="hint">Shared notes couldn\'t load. Reopen the topic to retry.</p>'; }
}

const PROFILE_TABS = [["projects", "Projects"], ["ideas", "Ideas"], ["shares", "Notes and links"], ["replies", "Replies"], ["learning", "Learning"]];
const PROFILE_FEEDS = {
  ideas: {
    table: "project_ideas", cols: "id,user_id,title,description,support_count,builder_count,created_at", empty: "No ideas suggested yet.",
    draw: i => `<article class="reply"><h3><a href="#/forum/${Number(i.id)}">${esc(i.title)}</a></h3><p class="byline"><time datetime="${esc(i.created_at)}">${when(i.created_at)}</time></p><p class="body clamp">${esc(i.description)}</p><p class="hint">▲ ${Number(i.support_count)} · ${Number(i.builder_count)} working on it</p></article>`
  },
  projects: {
    cols: "id,user_id,title,description,upvote_count,reply_count,created_at", empty: "No projects yet.",
    draw: p => `<article class="reply"><h3><a href="#/projects/${p.id}">${esc(p.title)}</a></h3><p class="byline"><time datetime="${esc(p.created_at)}">${when(p.created_at)}</time></p><p class="body clamp">${esc(p.description)}</p><p class="hint">▲ ${Number(p.upvote_count)} · ${Number(p.reply_count)} ${p.reply_count === 1 ? "reply" : "replies"}</p></article>`
  },
  shares: {
    cols: "id,user_id,topic_id,title,body,url,created_at", empty: "Nothing shared yet.",
    draw: s => `<article class="reply">${BY_ID[s.topic_id] ? `<a class="tag core" href="#/topic/${s.topic_id}">${esc(BY_ID[s.topic_id].title)}</a>` : ""}<h3>${esc(s.title)}</h3><p class="byline"><time datetime="${esc(s.created_at)}">${when(s.created_at)}</time></p>${s.body ? `<p class="body">${esc(s.body)}</p>` : ""}<p class="actions">${extLink(s.url, "Open link ↗")}</p></article>`
  },
  replies: {
    table: "project_replies", cols: "id,user_id,project_id,body,created_at,project:projects(title)", empty: "No replies yet.",
    draw: r => `<article class="reply"><p class="byline">Replied on <a href="#/projects/${Number(r.project_id)}">${esc(r.project?.title || "a project")}</a> · <time datetime="${esc(r.created_at)}">${when(r.created_at)}</time></p><p class="body">${esc(r.body)}</p></article>`
  }
};

PAGES.u = {
  title: "Member", nav: "community",
  load: members("Member profile", "", async (el, arg, alive) => {
    const p = /^[\w-]+$/.test(arg || "") ? await run(sb.rpc("member_profile", { member: arg })) : null;
    if (!alive()) return;
    if (!p) { el.innerHTML = shell('<p class="empty">That member isn\'t available. <a href="#/community">Back to the community</a></p>'); return; }
    const own = p.id === userId, ranked = p.rank !== null && p.rank !== undefined;
    document.title = `${p.name} · Waypoint`;
    const stages = STAGES.map(s => ({ s, total: s.items.filter(t => t.level !== "opt").length, n: p.stages[s.n] || 0 })).filter(x => x.n);
    el.innerHTML = shell(`<div class="profile" style="--h:${hue(p.id)}">
      <div class="banner"></div>
      <header class="who-card">${avatar(p, "")}<div><h1>${esc(p.name)}</h1><p>${esc(handle(p.name))}${ranked && p.learning ? ` · learning ${esc(p.learning)}` : ""}</p>${headerLinks(p, own)}</div>${own ? '<a class="btn ghost sm" href="#/profile">Edit profile</a>' : ""}</header>
      <div class="profile-grid">
        <section>
          <div class="seg" role="group" aria-label="Profile sections">${PROFILE_TABS.map(([k, v], i) => `<button data-tab="${k}" aria-pressed="${!i}">${v}</button>`).join("")}</div>
          <div data-panel></div>
        </section>
        <aside class="about">
          ${ranked ? `<dl>${[["Points", p.points], ["Upvotes", p.upvotes], ["Topics done", p.done], ["Rank", "#" + p.rank]].map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${esc(v)}</dd></div>`).join("")}</dl>
          <p><b>Currently at</b><br><a href="#/roadmap/${STAGES[p.stage_no - 1]?.id}">Stage ${Number(p.stage_no)}: ${esc(stageName(p.stage_no))}</a></p>` : '<p class="hint">This member is hidden from the roadmap and leaderboard.</p>'}
          <p><b>Joined</b><br>${day(p.joined)}</p>
        </aside>
      </div></div>`);
    const holder = el.querySelector("[data-panel]");
    async function show(tab) {
      const panel = document.createElement("div");
      holder.replaceChildren(panel);
      if (tab === "learning") {
        panel.innerHTML = `${stages.length ? `<ul class="stage-bars">${stages.map(x => `<li><span>${x.s.n}. ${esc(x.s.name)}</span><span class="num">${x.n}/${x.total}</span>${bar({ pct: Math.round(x.n / x.total * 100) })}</li>`).join("")}</ul>` : ""}
          ${p.recent.length ? `<h2>Recent topics</h2><ul class="recent">${p.recent.filter(r => BY_ID[r.topic_id]).map(r => `<li><a href="#/topic/${r.topic_id}">${esc(BY_ID[r.topic_id].title)}</a><span class="tag ${r.status === "done" ? "done" : "core"}">${STATUS[r.status]}</span></li>`).join("")}</ul>` : '<p class="empty">No topics to show.</p>'}`;
        return;
      }
      const feed = PROFILE_FEEDS[tab];
      panel.innerHTML = '<div class="posts" data-list><p class="empty">Loading…</p></div><button class="btn ghost" data-more hidden>Show more</button>';
      const list = pager(panel, () => alive() && panel.isConnected,
        from => run(sb.from(feed.table || tab).select(feed.cols).eq("user_id", p.id).order("id", { ascending: false }).range(from, from + 19)), feed.draw, feed.empty);
      await list.next(true);
    }
    el.querySelector(".seg").addEventListener("click", e => {
      const b = e.target.closest("[data-tab]");
      if (!b) return;
      el.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-pressed", x === b));
      show(b.dataset.tab).catch(err => toast(explain(err)));
    });
    await show("projects");
  })
};
