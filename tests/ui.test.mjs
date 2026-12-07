// Browser tests of the site against mock-supabase.js, in headless Chrome. Usage: node ui.test.mjs [screenshot-dir]
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import os from 'node:os';
import assert from 'node:assert/strict';

const root = new URL('../site', import.meta.url).pathname;
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-shots-'));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let connected = true;
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
  let body;
  if (p === '/vendor/supabase.js') body = fs.readFileSync(new URL('mock-supabase.js', import.meta.url));
  else if (p === '/config.js') body = connected ? 'window.CONFIG={url:"https://mock.example",key:"mock",emailAuth:true,google:false}' : 'window.CONFIG={url:"",key:""}';
  else if (fs.existsSync(path.join(root, p))) body = fs.readFileSync(path.join(root, p));
  else { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(p)] }); r.end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-prof-'))}`, 'about:blank']);
const endpoint = await new Promise(r => chrome.stderr.on('data', d => { const m = String(d).match(/ws:\/\/\S+/); if (m) r(m[0]); }));
const target = (await (await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const waiting = {}, errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) waiting[m.id](m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}) => new Promise(r => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
const go = async hash => { await js(`location.hash=${JSON.stringify(hash)}`); await sleep(400); };
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
const shot = async name => fs.writeFileSync(`${out}/${name}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
const text = () => js('document.getElementById("main").innerText');
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

try {
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await size(1440, 900); await send('Page.navigate', { url }); await sleep(2000);

  await test('visitor sees the flowchart and a join banner; community pages are gated', async () => {
    assert.equal(await js('document.querySelectorAll(".stage").length'), 18);
    assert.equal(await js('document.querySelectorAll(".chip").length'), 224);
    assert.match(await text(), /Join 2 people/);
    await go('#/chat'); assert.match(await text(), /Sign in to see the community/);
  });
  await test('work done before sign-in is merged with the account', async () => {
    await go('#/topic/py'); await js('document.querySelector("[data-status=done]").click(); drawer.close()'); await sleep(300);
    await js('signIn()'); await sleep(1800);
    assert.deepEqual(await js('[status.py, status.sql]'), ['done', 'done']);
    assert.deepEqual(await js('__db.progress.map(r=>r.topic_id).sort()'), ['py', 'sql']);
    assert.equal(await js('document.querySelector("#account .who").textContent'), 'Test Member');
  });
  await test('roadmap shows member circles; names are text; links are checked', async () => {
    await go('#/'); await sleep(500);
    assert.equal(await js('document.querySelectorAll(".crew,.peeps").length'), 0);
    await js('document.querySelector("[data-showpeople]").click()'); await sleep(500);
    assert.equal(await js('document.querySelector(\'[data-key="open-py"] .peeps\').querySelectorAll(".av").length'), 3);
    assert.match(await js('document.querySelector(\'[data-key="open-py"]\').textContent'), /5 completed, 1 learning/);
    assert.match(await js('document.querySelector("#s-" + STAGES[0].id + " .node").textContent'), /9 completed/);
    await go('#/topic/py'); await sleep(400);
    assert.match(await js('document.getElementById("topic-people").textContent'), /Ravi <b>K<\/b>/);
    assert.equal(await js('document.querySelectorAll("#topic-people a b, #topic-people a:not(.ulink)").length'), 0);
    await js('drawer.close()'); await sleep(200);
  });
  await test('footer links Discord only when a real invite is set', async () => {
    assert.equal(await js('document.getElementById("discord").hidden'), true);
  });
  await test('a failed sync is kept and retried', async () => {
    await js('window.__fail=true; setStatus("tok","doing")'); await sleep(1100);
    assert.ok(await js('"tok" in pending'));
    await js('window.__fail=false; retries=0; flush()'); await sleep(200);
    assert.equal(await js('Object.keys(pending).length'), 0);
    assert.ok(await js('__db.progress.some(r=>r.topic_id==="tok")'));
  });
  await test('upvote, post a project, reply; member text is never run as HTML', async () => {
    await go('#/projects');
    await js('document.querySelector("[data-vote]").click()'); await sleep(300);
    assert.equal(await js('document.querySelector("[data-vote] b").textContent'), '4');
    assert.equal(await js('document.querySelectorAll(".post a[href^=javascript]").length'), 0);
    await js('{ const f=document.querySelector(".compose form"); f.elements.title.value="My agent"; f.elements.description.value="An agent that books meetings."; f.requestSubmit(); f.requestSubmit() }'); await sleep(400);
    assert.equal(await js('__db.projects.filter(p=>p.title==="My agent").length'), 1);
    await go('#/projects/1');
    await js('{ const r=document.querySelector("main form"); r.elements.body.value="Great work"; r.requestSubmit() }'); await sleep(400);
    assert.match(await text(), /Great work/);
    assert.equal(await js('window.__xss'), undefined);
  });
  await test('notes publish only on request; empty "show more" stays hidden', async () => {
    await go('#/topic/rageval');
    await js('{ const n=document.getElementById("note"); n.value="Score retrieval separately"; n.dispatchEvent(new Event("input",{bubbles:true})) }'); await sleep(1100);
    assert.equal(await js('__db.private_notes.length'), 1);
    assert.equal(await js('__db.shares.length'), 1);
    await js('window.confirm=()=>true; drawer.querySelector("[data-act=share-note]").click()'); await sleep(300);
    assert.equal(await js('__db.shares.length'), 2);
    await js('drawer.close()'); await go('#/projects');
    assert.equal(await js('getComputedStyle(document.querySelector("main [data-more]")).display'), 'none');
  });
  await test('chat sends once and unsubscribes when you leave', async () => {
    await go('#/chat');
    await js('{ const f=document.querySelector(".send"); f.elements.body.value="Hi all"; f.requestSubmit() }'); await sleep(300);
    assert.equal(await js('[...document.querySelectorAll(".msg .body")].filter(e=>e.textContent==="Hi all").length'), 1);
    await go('#/community'); assert.ok(await js('__removed') >= 1);
  });
  await test('profile accepts handles and rejects bad links', async () => {
    await go('#/profile');
    await js('{ const f=document.querySelector("main form"); f.elements.github.value="@octocat"; f.elements.linkedin.value="https://linkedin.com/in/test-member/"; f.requestSubmit() }'); await sleep(300);
    assert.deepEqual(await js('[me.github, me.linkedin]'), ['https://github.com/octocat', 'https://www.linkedin.com/in/test-member']);
    assert.equal(await js('toProfileUrl("https://evil.example/x","github")'), undefined);
  });

  await test('shared notes open in the topic panel; members have profiles; chat links to them', async () => {
    await go('#/topic/chunk'); await sleep(300);
    assert.ok(await js('drawer.open'));
    await js('drawer.querySelector(".shared summary").click()');
    assert.match(await js('drawer.querySelector(".shared[open]").innerText'), /Split by headings/);
    await go('#/u/u2'); await sleep(300);
    assert.equal(await js('document.querySelector(".who-card h1").textContent'), 'Ravi <b>K</b>');
    assert.equal(await js('document.querySelectorAll("main a[href^=javascript]").length'), 0);
    await js('document.querySelector("[data-tab=learning]").click()'); await sleep(200);
    assert.match(await text(), /Recent topics/);
    await go('#/u/u2'); await sleep(300);
    assert.deepEqual(await js('[...document.querySelectorAll(".who-links a")].map(a=>a.textContent)'), ['LinkedIn']);
    await js('window.__links = profileLinks({ github: "https://github.com/ravi", linkedin: "https://www.linkedin.com/in/ravi" })');
    assert.match(await js('__links'), />GitHub<.*>LinkedIn</);
    assert.match(await js('headerLinks({}, false)'), /No GitHub or LinkedIn added yet/);
    assert.match(await js('headerLinks({}, true)'), /Add your GitHub or LinkedIn/);
    await go('#/u/nobody'); assert.match(await text(), /isn't available/);
    await go('#/chat'); await sleep(300);
    assert.equal(await js('document.querySelector(".msg > a").getAttribute("href")'), '#/u/u2');
    assert.match(await js('document.querySelector(".flair").textContent'), /Stage 9/);
  });
  await test('roadmap members are hidden until asked for; circles open profiles', async () => {
    await js('store.set("air.showPeople", false); ui.showPeople = false; ui.people = null'); await go('#/community'); await go('#/'); await sleep(500);
    assert.deepEqual(await js('[document.querySelector("[data-showpeople]").checked, document.querySelectorAll(".crew,.peeps").length]'), [false, 0]);
    await js('document.querySelector("[data-showpeople]").click()'); await sleep(400);
    assert.equal(await js('document.querySelectorAll(".node .here").length'), 0);
    await js('document.querySelector(\'.crew a[href="#/u/u2"]\').click()'); await sleep(400);
    assert.equal(await js('location.hash'), '#/u/u2');
    await go('#/'); await sleep(500);
    await js('document.querySelector(\'[data-key="open-py"] .peeps [data-user=u2]\').dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}))'); await sleep(400);
    assert.deepEqual(await js('[location.hash, drawer.open]'), ['#/u/u2', false]);
    await go('#/'); await sleep(500);
    assert.ok(await js('document.querySelector("[data-showpeople]").checked && document.querySelectorAll(".crew").length > 0'));
    await js('document.querySelector("[data-showpeople]").click()'); await sleep(300);
    assert.equal(await js('document.querySelectorAll(".crew,.peeps").length'), 0);
    await js('document.querySelector("[data-showpeople]").click()'); await sleep(400);
  });
  await test('idea forum: suggest, support, join the team and reply', async () => {
    await go('#/forum'); await sleep(300);
    await js('document.querySelector("[data-support]").click()'); await sleep(300);
    assert.equal(await js('document.querySelector("[data-support] b").textContent'), '3');
    await js('document.querySelector("[data-join]").click()'); await sleep(300);
    assert.match(await text(), /2 people working on it/);
    await js('document.querySelector("[data-join]").click()'); await sleep(300);
    assert.match(await text(), /1 person working on it/);
    await go('#/forum/1'); await sleep(300);
    await js('{ document.querySelector("[data-note]").value="I can do the UI <b>"; document.querySelector("[data-join-note]").click() }'); await sleep(300);
    assert.match(await text(), /I can do the UI <b>/);
    await js('{ const f=document.querySelector("main form"); f.elements.body.value="Count me in"; f.requestSubmit() }'); await sleep(300);
    assert.match(await text(), /Count me in/);
    await go('#/forum'); await js('{ const f=document.querySelector(".compose form"); f.elements.title.value="Bug triage bot"; f.elements.description.value="Labels new issues for a repo."; f.requestSubmit() }'); await sleep(400);
    assert.equal(await js('__db.project_ideas.filter(i=>i.title==="Bug triage bot").length'), 1);
  });
  await test('a topic still opens if the community extras fail', async () => {
    await go('#/'); await js('window.__keep = drawTopicShares; drawTopicShares = () => { throw new Error("boom") }; try { openTopic(BY_ID.py) } catch {}');
    assert.ok(await js('drawer.open'));
    await js('drawTopicShares = __keep; drawer.close()'); await sleep(200);
  });
  const pages = [['#/u/u2', 'member'], ['#/forum', 'forum'], ['#/forum/1', 'idea'], ['', 'roadmap'], ['#/community', 'community'], ['#/leaderboard', 'leaderboard'], ['#/projects', 'projects'], ['#/library', 'library'], ['#/chat', 'chat'], ['#/profile', 'profile'], ['#/ideas', 'ideas'], ['#/topic/chunk', 'topic']];
  const fits = () => js('[...document.querySelectorAll(".nav a, .tabs a, .table td")].every(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1 })');
  await test('no page scrolls sideways at five widths; nav, tabs and tables stay on screen', async () => {
    const wide = [];
    for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
      await size(w, h);
      for (const [hash, name] of pages) {
        await go(hash || '#/'); await js('scrollTo({top:0,behavior:"instant"})'); await sleep(150); await shot(`${name}-${w}`);
        if (await js('document.documentElement.scrollWidth > innerWidth') || (name !== 'topic' && !await fits())) wide.push(`${name}@${w}`);
        if (name === 'topic') { await js('drawer.close()'); await sleep(150); }
      }
    }
    assert.deepEqual(wide, []);
  });
  await test('a phone shows the whole map, branches on both sides of the line', async () => {
    await size(390, 844); await go('#/'); await sleep(400);
    assert.ok(await js('(() => { const s = document.querySelector(".stage"), r = q => s.querySelector(q).getBoundingClientRect(); return r(".box.left").right < r(".node").left && r(".node").right < r(".box.right").left && r(".box.left").left >= 0 && r(".box.right").right <= innerWidth })()'));
    await shot('map-390'); await js('scrollTo({top:700,behavior:"instant"})'); await sleep(200); await shot('map-390-scrolled');
    await size(768, 1024); await go('#/community'); await go('#/'); await js('scrollTo({top:500,behavior:"instant"})'); await sleep(300); await shot('map-768');
  });
  await test('signing out removes personal data from the browser', async () => {
    await js('signOut()'); await sleep(800);
    assert.deepEqual(await js('[Object.keys(status).length, localStorage.getItem("air.owner")]'), [0, null]);
  });
  await test('log in rejects bad input, sign up creates a session; fits a phone', async () => {
    await size(390, 844); await go('#/login');
    assert.deepEqual(await js('[...document.querySelectorAll("#account a")].map(a=>a.textContent)'), ['Sign in']);
    assert.ok(await js('document.querySelector(".auth > .btn").disabled'));
    assert.equal(await js('document.documentElement.scrollWidth > innerWidth'), false);
    await js('{ const f=document.querySelector(".auth form"); f.elements.email.value="a@b.co"; f.elements.password.value="wrong-pass"; f.requestSubmit() }'); await sleep(300);
    assert.match(await text(), /don't match/);
    await go('#/signup');
    await js('{ const f=document.querySelector(".auth form"); f.elements.name.value="Asha"; f.elements.email.value="a@b.co"; f.elements.password.value="short"; f.requestSubmit() }'); await sleep(200);
    assert.match(await text(), /at least 8/);
    await js('{ const f=document.querySelector(".auth form"); f.elements.password.value="correct-horse"; f.requestSubmit() }'); await sleep(800);
    assert.equal(await js('__signUp.name'), 'Asha');
    assert.equal(await js('!!document.querySelector("#account .who")'), true);
    assert.notEqual(await js('location.hash'), '#/signup');
    await js('signOut()'); await sleep(600);
  });
  await test('without Supabase settings the roadmap still works', async () => {
    connected = false; await send('Page.navigate', { url: url + '?x=1' }); await sleep(1500);
    assert.equal(await js('document.querySelectorAll(".chip").length'), 224);
    await go('#/chat'); assert.match(await text(), /isn't connected yet/);
    await go('#/login'); assert.match(await text(), /Accounts aren't connected yet/);
  });
  assert.deepEqual(errors, []);
  console.log(`${passed} tests passed. Screenshots: ${out}`);
} finally {
  ws.close(); chrome.kill(); server.close();
}
