// Fills the LOCAL Supabase stack with made-up members and activity. Safe to re-run.
// Usage: node scripts/seed-demo.mjs   (after `supabase start`)
import { execFileSync } from 'node:child_process';

const API = 'http://127.0.0.1:54321';
const DB = 'supabase_db_ai_engineer';
const PASSWORD = 'demo-pass-1234';
const DOMAIN = '@demo.example.test';

// [login, name, topics done, days since joining]. The first is the one to log in with.
const MEMBERS = [
  ['demo', 'Demo User', 34, 40], ['asha', 'Asha Verma', 168, 120], ['rohan', 'Rohan Mehta', 141, 110],
  ['mei', 'Mei Lin', 119, 96], ['diego', 'Diego Alvarez', 97, 90], ['sara', 'Sara Haddad', 83, 75],
  ['tunde', 'Tunde Bakare', 66, 70], ['nina', 'Nina Kowalski', 52, 55], ['kenji', 'Kenji Sato', 41, 48],
  ['priya', 'Priya Nair', 27, 30], ['liam', 'Liam O’Connor', 15, 18], ['fatima', 'Fatima Noor', 6, 5]
];

// [author, title, description, voters, days ago]
const PROJECTS = [
  ['asha', 'Docs Q&A with citations', 'A RAG app over product docs that shows the passage behind every answer.', ['demo', 'rohan', 'mei', 'diego', 'sara', 'tunde', 'nina'], 21],
  ['rohan', 'Eval harness for prompts', 'Runs a fixed question set against each prompt version and reports regressions.', ['asha', 'mei', 'diego', 'kenji', 'priya'], 14],
  ['mei', 'Meeting notes agent', 'Turns a transcript into decisions and action items, then drafts the follow-up.', ['asha', 'sara', 'nina', 'demo'], 9],
  ['diego', 'MCP server for a recipe box', 'Exposes saved recipes as tools so an assistant can plan a week of meals.', ['rohan', 'tunde'], 4],
  ['demo', 'Semantic search for bookmarks', 'Embeds saved links and finds them again by meaning instead of keywords.', ['asha', 'priya', 'liam'], 2]
];
// [project title, author, text, days ago]
const REPLIES = [
  ['Docs Q&A with citations', 'demo', 'The citations are a great touch. Which chunk size worked best?', 20],
  ['Docs Q&A with citations', 'asha', 'Splitting on headings, then capping at about 400 tokens.', 19],
  ['Eval harness for prompts', 'mei', 'Does it handle judge-model scoring as well as exact match?', 12],
  ['Semantic search for bookmarks', 'asha', 'Try adding a reranker. It made a big difference for me.', 1]
];
// [author, topic id, title, body, link, days ago]
const SHARES = [
  ['asha', 'chunk', 'Chunking checklist', 'Split on structure first, size second. Keep the heading with each chunk.', null, 12],
  ['rohan', 'rageval', 'Score retrieval separately', 'Measure whether the right passage was found before judging the answer.', null, 8],
  ['mei', 'tok', 'Seeing tokens helps', 'Paste your prompt into a tokenizer once. The costs make much more sense.', null, 6],
  ['sara', 'py', 'Python refresher', 'The official tutorial is enough to get going.', 'https://docs.python.org/3/tutorial/', 3],
  ['demo', 'sql', 'SQL practice', 'Window functions were the part worth extra time.', 'https://www.postgresql.org/docs/current/tutorial-window.html', 1]
];
// [author, title, description, supporters, builders as [login, note], days ago]
const IDEAS = [
  ['nina', 'Study buddy from your notes', 'Quizzes you on the topics you marked as learning, using your own notes.', ['demo', 'asha', 'liam', 'priya', 'fatima'], [['nina', 'Backend and retrieval'], ['liam', 'Happy to test']], 11],
  ['tunde', 'Pull request explainer', 'Summarises a pull request in plain words and lists the risky parts first.', ['rohan', 'diego', 'kenji'], [['tunde', ''], ['diego', 'I can write the MCP server']], 6],
  ['priya', 'Job post skill matcher', 'Compares a job post with your roadmap progress and suggests what to learn next.', ['demo', 'sara'], [], 2]
];
// [idea title, author, text, days ago]
const IDEA_TALK = [
  ['Study buddy from your notes', 'liam', 'I would use this daily. Can I help with testing?', 9],
  ['Study buddy from your notes', 'nina', 'Yes please. First version this weekend.', 8]
];
// [author, text, minutes ago]
const CHAT = [
  ['asha', 'Morning all. Who is working on RAG this week?', 2900], ['nina', 'Me. Stuck on retrieval quality.', 2890],
  ['asha', 'Check the chunking note I shared, then look at reranking.', 2880], ['diego', 'Shipped my first MCP server last night.', 1500],
  ['tunde', 'Nice! Was auth painful?', 1490], ['diego', 'Less than expected. I kept it local for now.', 1485],
  ['priya', 'Any tips for learning embeddings?', 600], ['kenji', 'Build a tiny search over your own notes. It clicks fast.', 590],
  ['liam', 'Just joined. Starting with Python and SQL.', 240], ['rohan', 'Welcome Liam. Take it one stage at a time.', 235],
  ['fatima', 'Hello from a new member 👋', 45], ['mei', 'Demo day on Friday, post your projects.', 12]
];

// Placeholder handles so link buttons have something to show. The demo login is left empty to try adding your own.
const LINKED = MEMBERS.slice(1).map(([login]) => login);
const links = login => ({ github: `https://github.com/waypoint-demo-${login}`, linkedin: `https://www.linkedin.com/in/waypoint-demo-${login}` });

const lit = v => v === null ? 'null' : `'${String(v).replaceAll("'", "''")}'`;
const psql = sql => execFileSync('docker', ['exec', '-i', DB, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8' });

const env = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const secret = env.match(/^SECRET_KEY="?([^"\n]+)/m)?.[1] ?? env.match(/^SERVICE_ROLE_KEY="?([^"\n]+)/m)?.[1];
if (!secret) throw new Error('Local Supabase is not running. Run `supabase start` first.');

// Removing demo accounts cascades to everything they made.
psql(`delete from auth.users where email like '%${DOMAIN}';`);

const ids = {};
for (const [login, name] of MEMBERS) {
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { apikey: secret, authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: login + DOMAIN, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } })
  });
  if (!res.ok) throw new Error(`Could not create ${login}: ${res.status} ${await res.text()}`);
  ids[login] = (await res.json()).id;
}
const user = login => lit(ids[login]);
const ago = (n, unit) => `now() - interval '${n} ${unit}'`;
const project = title => `(select id from public.projects where title = ${lit(title)} and user_id in (${Object.values(ids).map(lit)}))`;

const sql = ['begin;', 'alter table public.progress disable trigger progress_touch;'];
MEMBERS.forEach(([login, , done, joined], i) => {
  sql.push(`update public.profiles set created_at = ${ago(joined, 'days')} where id = ${user(login)};`);
  if (LINKED.includes(login)) sql.push(`update public.profiles set github = ${lit(links(login).github)}, linkedin = ${lit(links(login).linkedin)} where id = ${user(login)};`);
  // Topics in roadmap order: the first `done` are finished, the next one is being learned.
  sql.push(`insert into public.progress (user_id, topic_id, status, updated_at)
    select ${user(login)}, id, case when n <= ${done} then 'done' else 'doing' end,
      case when n <= ${done} then now() - make_interval(days => ${i % 6} + (${done} - n::int) / 6) else ${ago(i + 1, 'hours')} end
    from (select id, row_number() over (order by stage_no, array_position(array['core','rec','opt'], level), id) as n from public.topics) t
    where n <= ${done + 1};`);
});
sql.push('alter table public.progress enable trigger progress_touch;');
for (const [who, title, description, voters, days] of PROJECTS) {
  sql.push(`insert into public.projects (user_id, title, description, created_at) values (${user(who)}, ${lit(title)}, ${lit(description)}, ${ago(days, 'days')});`);
  for (const voter of voters) sql.push(`insert into public.project_votes (project_id, user_id) values (${project(title)}, ${user(voter)});`);
}
for (const [title, who, body, days] of REPLIES) sql.push(`insert into public.project_replies (project_id, user_id, body, created_at) values (${project(title)}, ${user(who)}, ${lit(body)}, ${ago(days, 'days')});`);
for (const [who, topic, title, body, url, days] of SHARES) sql.push(`insert into public.shares (user_id, topic_id, title, body, url, created_at) values (${user(who)}, ${lit(topic)}, ${lit(title)}, ${lit(body)}, ${lit(url)}, ${ago(days, 'days')});`);
const idea = title => `(select id from public.project_ideas where title = ${lit(title)} and user_id in (${Object.values(ids).map(lit)}))`;
for (const [who, title, description, supporters, builders, days] of IDEAS) {
  sql.push(`insert into public.project_ideas (user_id, title, description, created_at) values (${user(who)}, ${lit(title)}, ${lit(description)}, ${ago(days, 'days')});`);
  for (const s of supporters) sql.push(`insert into public.idea_supports (idea_id, user_id) values (${idea(title)}, ${user(s)});`);
  for (const [b, note] of builders) sql.push(`insert into public.idea_builders (idea_id, user_id, note) values (${idea(title)}, ${user(b)}, ${lit(note)});`);
}
for (const [title, who, body, days] of IDEA_TALK) sql.push(`insert into public.idea_replies (idea_id, user_id, body, created_at) values (${idea(title)}, ${user(who)}, ${lit(body)}, ${ago(days, 'days')});`);
for (const [who, body, minutes] of CHAT) sql.push(`insert into public.messages (user_id, body, created_at) values (${user(who)}, ${lit(body)}, ${ago(minutes, 'minutes')});`);
sql.push(`insert into public.private_notes (user_id, topic_id, body) values (${user('demo')}, 'chunk', 'Try heading-based splitting on my bookmarks project.');`, 'commit;');
psql(sql.join('\n'));

console.log(psql(`select 'members ' || count(*) from public.profiles union all select 'progress ' || count(*) from public.progress
  union all select 'projects ' || count(*) from public.projects union all select 'replies ' || count(*) from public.project_replies
  union all select 'shares ' || count(*) from public.shares union all select 'messages ' || count(*) from public.messages union all select 'ideas ' || count(*) from public.project_ideas;`).trim());
console.log(`\nLog in: demo${DOMAIN} / ${PASSWORD}`);
