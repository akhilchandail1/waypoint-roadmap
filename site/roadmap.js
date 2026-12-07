/* The flowchart roadmap and the build ideas list */
const ui = { hideOpt: store.get("air.hideOpt", false), showPeople: store.get("air.showPeople", false), ideas: "all", followers: null, people: null };

const fitMap = () => document.documentElement.style.setProperty("--fit", Math.min(1, (document.documentElement.clientWidth - 24) / 640));
fitMap();
addEventListener("resize", fitMap);

function chip(t) {
  const s = status[t.id] || "";
  const mark = s ? `<span class="vh">, ${STATUS[s]}</span>` : "";
  return `<a class="chip ${t.level} ${s}" href="#/topic/${t.id}" data-key="open-${t.id}">${esc(t.title)}${mark}${ui.showPeople ? chipPeople(t.id) : ""}</a>`;
}
function box(title, items, side) {
  return items.length ? `<div class="box ${side}"><h3>${title}</h3><div class="chips">${items.map(chip).join("")}</div></div>` : "";
}
function stageRow(s) {
  const items = s.items.filter(t => !ui.hideOpt || t.level !== "opt" || status[t.id]);
  const core = items.filter(t => t.level === "core"), more = items.filter(t => t.level !== "core");
  const flip = s.n % 2 === 0, p = progress(s.items);
  return `<section class="stage" id="s-${s.id}" aria-labelledby="h-${s.id}">
    ${box("Core topics", core, flip ? "right" : "left")}
    <div class="node ${p.pct === 100 ? "full" : ""}"><span class="num">${s.n}</span><h2 id="h-${s.id}">${esc(s.name)}</h2>
      ${bar(p)}<small>${p.done} of ${p.total} done</small>
      ${ui.showPeople ? stagePeople(s.n) : ""}</div>
    ${box("Explore next", more, flip ? "left" : "right")}
  </section>`;
}
function banner() {
  if (!sb) return "";
  if (me) return `<div class="join"><p>You're following this roadmap.</p><a class="btn sm" href="#/community">See who is where</a></div>`;
  const n = ui.followers;
  return `<div class="join"><p>${n > 1 ? `Join ${n} people following this roadmap.` : "Follow this roadmap and appear on the leaderboard."}</p><button class="btn sm" data-signin>Sign in</button></div>`;
}

PAGES.home = {
  title: "AI Engineer Roadmap",
  html() {
    const p = progress(ALL), nx = nextTopic();
    return `<div class="wrap road-head">
      <p class="eyebrow">Waypoint community</p>
      <h1>AI Engineer Roadmap</h1>
      <p class="lead">${ALL.length} topics in ${STAGES.length} stages, from developer to AI engineer. Click any topic to see what to learn, what to build and where to study.</p>
      ${banner()}
      <div class="road-progress"><span class="num">${p.pct}%</span>${bar(p)}${nx ? `<a href="#/topic/${nx.id}">${status[nx.id] === "doing" ? "Continue" : "Next"}: <b>${esc(nx.title)}</b></a>` : "<span>Roadmap complete</span>"}</div>
      <div class="legend">
        ${ui.people && ui.showPeople ? '<span class="key-note">Circles are members: blue ring learning, green ring completed. Select one to open their profile.</span>' : ""}
        <span class="key core">Core</span><span class="key rec">Recommended</span><span class="key opt">Optional</span><span class="key done">Done</span><span class="key doing">Learning</span>
        <label class="check"><input type="checkbox" data-hideopt data-key="hideopt" ${ui.hideOpt ? "checked" : ""}>Hide optional</label>
        ${me ? `<label class="check"><input type="checkbox" data-showpeople data-key="showpeople" ${ui.showPeople ? "checked" : ""}>Show members</label>` : ""}
      </div>
    </div>
    <div class="wrap flow">
      ${PHASES.map(([id, name]) => `<p class="phase-mark">${esc(name)}</p>${STAGES.filter(s => s.phase === id).map(stageRow).join("")}`).join("")}
    </div>`;
  },
  bind(el) {
    el.addEventListener("change", e => {
      if (e.target.matches("[data-hideopt]")) { ui.hideOpt = e.target.checked; store.set("air.hideOpt", ui.hideOpt); render(); }
      if (e.target.matches("[data-showpeople]")) { ui.showPeople = e.target.checked; store.set("air.showPeople", ui.showPeople); render(); loadPeople(); }
    });
    el.addEventListener("click", e => {
      const face = e.target.closest(".peeps [data-user]");   // a circle on a topic opens that member, not the topic
      if (face) { e.preventDefault(); location.hash = "#/u/" + encodeURIComponent(face.dataset.user); }
    });
    loadFollowers();
    loadPeople();
  }
};
async function loadFollowers() {
  if (!sb) return;
  try {
    await authReady;
    if (me) return render();   // shows the member filter; circles arrive with loadPeople
    ui.followers = Number(await run(sb.rpc("member_count")));
    render();
  } catch (err) { console.error(err); /* the roadmap still works without community numbers */ }
}

const projectTabs = active => `<nav class="tabs" aria-label="Project sections"><a href="#/projects" ${active === "community" ? 'aria-current="page"' : ""}>Community projects</a><a href="#/forum" ${active === "forum" ? 'aria-current="page"' : ""}>Idea forum</a><a href="#/ideas" ${active === "ideas" ? 'aria-current="page"' : ""}>Build ideas</a></nav>`;

PAGES.ideas = {
  title: "Build ideas", nav: "projects",
  html() {
    const list = PROJECT_IDEAS.filter(t => ui.ideas === "all" || (ui.ideas === "done") === (status[t.id] === "done"));
    return `<div class="wrap page"><header class="page-head"><h1>Build ideas</h1><p>${PROJECT_IDEAS.length} hands-on tasks from the roadmap. Build one, then post it for the community.</p></header>
      ${projectTabs("ideas")}
      <div class="seg" role="group" aria-label="Filter ideas">${[["all", "All"], ["open", "Not done"], ["done", "Done"]].map(([k, v]) => `<button data-ideas="${k}" data-key="ideas-${k}" aria-pressed="${ui.ideas === k}">${v}</button>`).join("")}</div>
      ${list.length ? `<div class="grid">${list.map(t => `<a class="card" href="#/topic/${t.id}" data-key="open-${t.id}"><span class="num">Stage ${t.stage.n} · ${esc(t.stage.name)}</span><h4>${esc(t.title)}</h4><p>${esc(t.project)}</p><footer><span class="tag ${t.level}">${LEVEL[t.level]}</span>${status[t.id] ? `<span class="tag ${status[t.id]}">${STATUS[status[t.id]]}</span>` : ""}</footer></a>`).join("")}</div>` : '<p class="empty">Nothing here yet. Mark a topic as done to see it in this list.</p>'}</div>`;
  },
  bind(el) {
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-ideas]");
      if (b) { ui.ideas = b.dataset.ideas; render(); }
    });
  }
};
