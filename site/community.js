/* Community dashboard, leaderboard and profile */
const head = (title, sub) => `<header class="page-head"><h1>${title}</h1><p>${sub}</p></header>`;
const shell = html => `<div class="wrap page">${html}</div>`;
const profileLinks = p => `<span class="plinks">${p.github && safeLink(p.github) ? `<a href="${esc(p.github)}" target="_blank" rel="noopener nofollow">GitHub</a>` : ""}${p.linkedin && safeLink(p.linkedin) ? `<a href="${esc(p.linkedin)}" target="_blank" rel="noopener nofollow">LinkedIn</a>` : ""}</span>`;
const stageName = n => STAGES[n - 1]?.name ?? "Getting started";

/* Wraps a page that needs a signed-in member. */
function members(title, sub, load) {
  return async (el, arg, alive) => {
    el.innerHTML = shell(head(title, sub) + '<p class="empty">Loading…</p>');
    await authReady;
    if (!alive()) return;
    if (!sb) { el.innerHTML = shell(head(title, sub) + '<p class="empty">The community isn\'t connected yet. Add your Supabase URL and key in config.js.</p>'); return; }
    if (!me) { el.innerHTML = shell(head(title, sub) + '<div class="empty"><p>Sign in to see the community. Your name, and the topics you complete or are learning, will be visible to other members.</p><div class="actions"><button class="btn" data-signin>Log in</button><button class="btn ghost" data-signin="signup">Sign up</button></div></div>'); return; }
    await load(el, arg, alive);
  };
}
const communityTabs = active => `<nav class="tabs" aria-label="Community sections"><a href="#/community" ${active === "dash" ? 'aria-current="page"' : ""}>Dashboard</a><a href="#/library" ${active === "lib" ? 'aria-current="page"' : ""}>Shared notes and links</a></nav>`;

function memberTable(rows) {
  return `<div class="table"><table><thead><tr><th>Rank</th><th>Member</th><th>Currently at</th><th class="r">Done</th><th class="r">Points</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.id === userId ? "mine" : ""}"><td class="num">${r.rank}</td><td>${avatar(r, "")}${userLink(r.id, r.name)}${r.id === userId ? ' <span class="tag core">You</span>' : ""}${profileLinks(r)}</td><td><a href="#/roadmap/${STAGES[r.stage_no - 1]?.id}">Stage ${r.stage_no}: ${esc(stageName(r.stage_no))}</a>${r.learning ? `<small>Learning ${esc(r.learning)}</small>` : ""}</td><td class="num r">${r.done}</td><td class="num r">${r.points}</td></tr>`).join("")}</tbody></table></div>`;
}

PAGES.community = {
  title: "Community",
  load: members("Community", "Who is following the roadmap, and where they are on it.", async (el, _arg, alive) => {
    const [o, top] = await Promise.all([run(sb.rpc("community_overview")), run(sb.rpc("leaderboard", { page_size: 5 }))]);
    if (!alive()) return;
    const most = Math.max(1, ...Object.values(o.stages));
    el.innerHTML = shell(`${head("Community", "Who is following the roadmap, and where they are on it.")}${communityTabs("dash")}
      <dl class="tiles">${[["Members", o.members], ["Topics completed", o.completed], ["Active this week", o.active_week], ["Projects posted", o.projects]].map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${Number(v)}</dd></div>`).join("")}</dl>
      <div class="two">
        <section><h2>Where members are</h2><ol class="spread">${STAGES.map(s => { const c = o.stages[s.n] || 0; return `<li><a href="#/leaderboard/${s.n}"><span class="num">${s.n}</span><span>${esc(s.name)}</span><span class="num">${c}</span><span class="bar"><i style="width:${c / most * 100}%"></i></span></a></li>`; }).join("")}</ol></section>
        <section><h2>Top members</h2>${top.length ? `<ol class="top5">${top.map(r => `<li><span class="num">${r.rank}</span><span>${avatar(r, "")}${userLink(r.id, r.name)}<small>Stage ${r.stage_no}: ${esc(stageName(r.stage_no))}</small></span><span class="num">${r.points}</span></li>`).join("")}</ol>` : '<p class="empty">No members yet.</p>'}<a class="btn ghost sm" href="#/leaderboard">Full leaderboard</a></section>
      </div>`);
  })
};

PAGES.leaderboard = {
  title: "Leaderboard",
  load: members("Leaderboard", "10 points for each core topic done, 6 for recommended, 3 for optional.", async (el, arg, alive) => {
    const stage = STAGES[Number(arg) - 1] ? Number(arg) : null;
    const SIZE = 50;
    let rows = [], more = false;
    el.innerHTML = shell(`${head("Leaderboard", "10 points for each core topic done, 6 for recommended, 3 for optional. Progress is self-reported.")}
      <label class="field inline">Show members at <select data-stage><option value="">any stage</option>${STAGES.map(s => `<option value="${s.n}" ${s.n === stage ? "selected" : ""}>Stage ${s.n}: ${esc(s.name)}</option>`).join("")}</select></label>
      <div data-list><p class="empty">Loading…</p></div><button class="btn ghost" data-more hidden>Show more members</button>`);
    async function next() {
      const page = await run(sb.rpc("leaderboard", { page_size: SIZE, page_offset: rows.length, on_stage: stage }));
      if (!alive()) return;
      rows = rows.concat(page); more = page.length === SIZE;
      el.querySelector("[data-list]").innerHTML = rows.length ? memberTable(rows) : '<p class="empty">Nobody is on this stage right now.</p>';
      el.querySelector("[data-more]").hidden = !more;
    }
    el.querySelector("[data-stage]").addEventListener("change", e => { location.hash = "#/leaderboard" + (e.target.value ? "/" + e.target.value : ""); });
    el.querySelector("[data-more]").addEventListener("click", () => next().catch(err => toast(explain(err))));
    await next();
  })
};

/* Accepts a handle or a full link. Returns null when empty, undefined when invalid. */
function toProfileUrl(value, kind) {
  const v = value.trim();
  if (!v) return null;
  const handle = v.replace(/^(https?:\/\/)?(www\.)?(github\.com\/|linkedin\.com\/in\/)/i, "").replace(/^@/, "").split(/[/?#]/)[0];
  if (kind === "github") return /^[A-Za-z0-9-]{1,39}$/.test(handle) ? "https://github.com/" + handle : undefined;
  return /^[^\s.:]{1,100}$/.test(handle) ? "https://www.linkedin.com/in/" + handle : undefined;
}

PAGES.profile = {
  title: "Your profile",
  load: members("Your profile", "Your name and profile links are all that other members see about you.", async el => {
    el.innerHTML = shell(`${head("Your profile", "Your name and profile links are all that other members see about you. No bio, no photo. While you are listed, members can see which topics you have completed or are learning.")}
      <form class="form" novalidate>
        <label class="field">Name<input name="name" maxlength="60" value="${esc(me.name)}" required></label>
        <label class="field">GitHub username or link<input name="github" value="${esc(me.github || "")}" placeholder="octocat" autocapitalize="off" spellcheck="false"></label>
        <label class="field">LinkedIn handle or link<input name="linkedin" value="${esc(me.linkedin || "")}" placeholder="linkedin.com/in/your-name" autocapitalize="off" spellcheck="false"></label>
        <label class="check"><input type="checkbox" name="listed" ${me.listed ? "checked" : ""}>Show me on the roadmap, dashboard and leaderboard</label>
        <p class="error" role="alert"></p>
        <div class="actions"><button class="btn">Save profile</button><a class="btn ghost" href="#/u/${encodeURIComponent(userId)}">View public profile</a><button type="button" class="btn ghost" data-out>Sign out</button></div>
      </form>`);
    const form = el.querySelector("form"), error = form.querySelector(".error");
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const f = form.elements, name = f.name.value.trim();
      const github = toProfileUrl(f.github.value, "github"), linkedin = toProfileUrl(f.linkedin.value, "linkedin");
      error.textContent = !name ? "Enter your name." : github === undefined ? "That GitHub username isn't valid." : linkedin === undefined ? "That LinkedIn handle or link isn't valid." : "";
      if (error.textContent) return;
      const patch = { name, github, linkedin, listed: f.listed.checked };
      try {
        await run(sb.from("profiles").update(patch).eq("id", userId));
        Object.assign(me, patch); drawAccount(); toast("Profile saved");
        f.github.value = github || ""; f.linkedin.value = linkedin || "";
      } catch (err) { error.textContent = explain(err); }
    });
    el.querySelector("[data-out]").addEventListener("click", signOut);
  })
};
