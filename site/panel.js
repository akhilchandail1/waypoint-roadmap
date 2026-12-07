/* Topic panel, search and theme */
const drawer = $("drawer"), palette = $("palette"), q = $("q"), results = $("results");
let topic = null;

function openTopic(t) {
  topic = t;
  const s = status[t.id] || "", note = notes[t.id] || { t: "", l: [] };
  const i = ALL.indexOf(t), prev = ALL[i - 1], next = ALL[i + 1];
  drawer.innerHTML = `
   <div class="d-head"><small>Stage ${t.stage.n} · ${esc(t.stage.name)}</small><h2 id="d-title">${esc(t.title)}</h2><p>${esc(t.desc)}</p><span class="tag ${t.level}">${LEVEL[t.level]}</span>
    <button class="iconbtn d-close" data-act="close" aria-label="Close topic">✕</button></div>
   <div class="d-body">
    <h3>Status</h3><div class="seg" role="group" aria-label="Status">${Object.entries(STATUS).map(([k, v]) => `<button data-status="${k}" aria-pressed="${s === k}">${v}</button>`).join("")}</div>
    ${t.learn.length ? `<h3>What to learn</h3><ul>${t.learn.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${t.project ? `<h3>Build this</h3><p class="build">${esc(t.project)}</p>` : ""}
    <h3>Study here</h3><div class="res">${t.links.map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}<span>${esc(new URL(url).hostname.replace("www.", ""))} ↗</span></a>`).join("")}</div>
    <h3>My notes <span class="saved" id="saved" role="status"></span></h3>
    <textarea id="note" maxlength="20000" aria-label="My notes" placeholder="What you learned, open questions, code snippets">${esc(note.t)}</textarea>
    <h3>My links</h3><div class="mylinks" id="mylinks"></div>
    <form class="addl" id="addl" novalidate><input id="lu" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://" aria-label="Link address"><input id="ln" maxlength="120" placeholder="Label (optional)" aria-label="Link label"><button class="btn sm">Add link</button></form>
    <p class="error" id="lerr" role="alert"></p>
    ${sb ? `<h3>Community</h3><p class="hint">Notes and links stay private until you publish them.</p><div class="actions">${me ? '<button class="btn sm" data-act="share-note">Publish my note</button>' : '<button class="btn sm" data-signin>Sign in to publish</button>'}<a class="btn ghost sm" href="#/library/${t.id}">See what others shared</a></div><section id="topic-shares" aria-live="polite"></section><section id="topic-people" aria-live="polite"></section>` : ""}
   </div>
   <div class="d-foot">${prev ? `<a class="btn ghost sm" href="#/topic/${prev.id}" data-step>← Previous</a>` : "<span></span>"}${next ? `<a class="btn ghost sm" href="#/topic/${next.id}" data-step>Next topic →</a>` : ""}</div>`;
  drawLinks();
  if (!drawer.open) drawer.showModal();   // open first: community extras must never block the topic
  drawer.querySelector(".d-body").scrollTop = 0;
  drawTopicShares(t);
  drawTopicPeople(t);
}
function drawLinks() {
  const list = notes[topic.id]?.l || [];
  $("mylinks").innerHTML = list.map((k, i) => `<div><a href="${esc(k.u)}" target="_blank" rel="noopener">${esc(k.n || k.u)}</a>${me ? `<button class="btn ghost sm" data-share="${i}">Publish</button>` : ""}<button class="btn ghost sm" data-del="${i}">Remove</button></div>`).join("");
}
function saveNote(change) {
  const n = notes[topic.id] || { t: "", l: [] };
  change(n);
  if (n.t.trim() || n.l.length) notes[topic.id] = n; else delete notes[topic.id];
  store.set("air.notes", notes);
  changed(topic.id);
}
drawer.addEventListener("click", e => {
  if (e.target === drawer) return drawer.close();
  const step = e.target.closest("[data-step]");
  if (step) { e.preventDefault(); return location.replace(step.getAttribute("href")); }
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.act === "close") drawer.close();
  if (b.dataset.act === "share-note") {
    const text = notes[topic.id]?.t.trim();
    if (!text) return toast("Write a note first.");
    share(b, { topic: topic.id, title: "Notes on " + topic.title, body: text }, "Publish this note so every member can read it?");
  }
  if (b.dataset.share !== undefined) {
    const k = notes[topic.id].l[+b.dataset.share];
    share(b, { topic: topic.id, title: k.n || topic.title, url: k.u }, "Publish this link to the community?");
  }
  if (b.dataset.status !== undefined) {
    setStatus(topic.id, b.dataset.status);
    drawer.querySelectorAll("[data-status]").forEach(x => x.setAttribute("aria-pressed", x === b));
    render();
  }
  if (b.dataset.del !== undefined) { saveNote(n => n.l.splice(+b.dataset.del, 1)); drawLinks(); render(); }
});
async function share(button, item, question) {
  if (!confirm(question)) return;
  button.disabled = true;
  try { await publishShare(item); toast("Published to the community"); drawTopicShares(topic); }
  catch (err) { button.disabled = false; toast(explain(err)); }
}
drawer.addEventListener("input", e => {
  if (e.target.id !== "note") return;
  saveNote(n => { n.t = e.target.value; });
  $("saved").textContent = "Saved";
});
drawer.addEventListener("submit", e => {
  e.preventDefault();
  let u = $("lu").value.trim();
  if (u && !/^[a-z]+:\/\//i.test(u)) u = "https://" + u;
  if (!safeLink(u)) { $("lerr").textContent = "Enter a full https:// link, for example https://youtube.com/watch"; return; }
  if ((notes[topic.id]?.l.length || 0) >= 30) { $("lerr").textContent = "30 links per topic is the limit. Remove one first."; return; }
  saveNote(n => n.l.push({ u, n: $("ln").value.trim() }));
  $("lu").value = $("ln").value = $("lerr").textContent = "";
  drawLinks(); render();
});
drawer.addEventListener("close", () => {
  if (location.hash.startsWith("#/topic/")) location.replace(base);
  render();
});

/* Search */
let active = 0;
function search() {
  const v = q.value.trim().toLowerCase();
  const hits = (v ? ALL.filter(t => `${t.title} ${t.desc} ${t.learn.join(" ")} ${t.stage.name} ${notes[t.id]?.t || ""}`.toLowerCase().includes(v))
    .sort((a, b) => b.title.toLowerCase().includes(v) - a.title.toLowerCase().includes(v)) : ALL.filter(t => t.level === "core")).slice(0, 20);
  active = 0;
  results.innerHTML = hits.length ? hits.map((t, i) => `<a href="#/topic/${t.id}" class="${i ? "" : "act"}"><span>${esc(t.title)}</span><small>${esc(t.stage.name)}</small></a>`).join("") : `<p>No topic matches “${esc(q.value)}”. Try a shorter word.</p>`;
}
function openSearch() { if (drawer.open) return; q.value = ""; search(); palette.showModal(); q.focus(); }
$("open-search").addEventListener("click", openSearch);
q.addEventListener("input", search);
q.addEventListener("keydown", e => {
  const links = [...results.querySelectorAll("a")];
  if (!links.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    active = (active + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
    links.forEach((a, i) => a.classList.toggle("act", i === active));
    links[active].scrollIntoView({ block: "nearest" });
  }
  if (e.key === "Enter") { e.preventDefault(); links[active].click(); }
});
palette.addEventListener("click", e => { if (e.target === palette || e.target.closest("a")) palette.close(); });
document.addEventListener("keydown", e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); if (!palette.open) openSearch(); }
});

/* Theme */
$("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("air.theme", root.dataset.theme); } catch { /* theme still applies for this visit */ }
});
