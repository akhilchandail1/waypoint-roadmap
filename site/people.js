/* Member circles on the roadmap and in the topic panel. Initials only: no photos are stored. */
const initials = name => {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map(w => [...w][0] || "").join("").toUpperCase();
};
const hue = id => ([...String(id)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 9973, 7) * 137) % 360;   // 137 spreads similar ids apart
const avatar = (p, state) => `<span class="av ${state}${p.id === userId ? " you" : ""}" style="--h:${hue(p.id)}" data-user="${esc(p.id)}" title="${esc(p.name)}${p.id === userId ? " (you)" : ""}" aria-hidden="true">${esc(initials(p.name))}</span>`;
function stack(list = [], total = 0, state = "", max = 5) {
  const shownPeople = list.slice(0, max), rest = total - shownPeople.length;
  return `<span class="stack">${shownPeople.map(p => avatar(p, state)).join("")}${rest > 0 ? `<span class="av more" aria-hidden="true">+${rest}</span>` : ""}</span>`;
}

const userLink = (id, name) => `<a class="ulink" href="#/u/${encodeURIComponent(id)}">${esc(name || "Member")}</a>`;

/* Under a topic chip */
function chipPeople(id) {
  const t = ui.people?.topics[id];
  if (!t) return "";
  const done = t.done_count || 0, doing = t.doing_count || 0;
  const list = [...(t.doing || []).map(p => [p, "doing"]), ...(t.done || []).map(p => [p, "done"])].slice(0, 3);
  const rest = done + doing - list.length;
  const label = [done && `${done} completed`, doing && `${doing} learning`].filter(Boolean).join(", ");
  return `<span class="peeps"><span class="stack">${list.map(([p, s]) => avatar(p, s)).join("")}${rest > 0 ? `<span class="av more" aria-hidden="true">+${rest}</span>` : ""}</span><span class="vh">, ${label}</span></span>`;
}

/* Inside a stage node: one circle per member, each opening their profile */
function stagePeople(n) {
  const s = ui.people?.stages[n];
  if (!s) return "";
  const group = (kind, state, word) => {
    const total = s[kind + "_count"] || 0;
    if (!total) return "";
    const list = (s[kind] || []).slice(0, 8), rest = total - list.length;
    return `<div class="crew" role="group" aria-label="${total} ${word}">${list.map(p => `<a href="#/u/${encodeURIComponent(p.id)}" data-key="crew-${n}-${kind}-${esc(p.id)}" aria-label="${esc(p.name)}, ${word}">${avatar(p, state)}</a>`).join("")}${rest > 0 ? `<a href="#/leaderboard/${n}" aria-label="${rest} more"><span class="av more">+${rest}</span></a>` : ""}<span class="vh">${total} ${word}</span></div>`;
  };
  return group("here", "doing", "here now") + group("finished", "done", "completed");
}

async function loadPeople() {
  if (!sb) return;
  try {
    await authReady;
    ui.people = me && ui.showPeople ? await run(sb.rpc("roadmap_people")) : null;   // not fetched while members are hidden
  } catch (err) { ui.people = null; console.error(err); /* the roadmap still works without circles */ }
  render();
}

/* Full list in the topic panel */
async function drawTopicPeople(t) {
  const box = $("topic-people");
  if (!box || !me) return;
  const current = () => box.isConnected && topic === t;
  const SIZE = 30;
  let rows = [], total = 0;
  const person = p => `<li>${avatar(p, p.status)}<span>${userLink(p.id, p.name)}${p.id === userId ? " (you)" : ""}${profileLinks(p)}</span></li>`;
  const section = (status, title) => {
    const list = rows.filter(r => r.status === status);
    return list.length ? `<h4>${title}</h4><ul class="people">${list.map(person).join("")}</ul>` : "";
  };
  async function next() {
    const page = await run(sb.rpc("topic_people", { on_topic: t.id, page_size: SIZE, page_offset: rows.length }));
    if (!current()) return;
    rows = rows.concat(page);
    total = page.length ? Number(page[0].total) : rows.length;
    box.innerHTML = `<h3>Members on this topic</h3>${rows.length ? section("doing", "Learning now") + section("done", "Completed") : '<p class="hint">Nobody has started this topic yet.</p>'}${rows.length < total ? '<button class="btn ghost sm" data-more-people>Show more members</button>' : ""}`;
    box.querySelector("[data-more-people]")?.addEventListener("click", e => { e.target.disabled = true; next().catch(err => { e.target.disabled = false; toast(explain(err)); }); });
  }
  try { await next(); }
  catch (err) { console.error(err); if (current()) box.innerHTML = ""; }
}

/* Redraw the circles once a progress change has reached the database. */
addEventListener("progress-synced", () => {
  if (shown === "#/") loadPeople();
  if ($("drawer").open && topic) drawTopicPeople(topic);
});
