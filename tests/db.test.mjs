// Runs the migrations in an in-memory Postgres with Supabase auth stubbed. Never touches a real database.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create publication supabase_realtime;
`);
const dir = new URL('../supabase/migrations/', import.meta.url);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
for (const f of [...files, ...files]) await db.exec(fs.readFileSync(new URL(f, dir), 'utf8'));

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
await db.exec(`insert into auth.users values ('${A}', 'a@test.example', '{"full_name":"Asha","avatar_url":"x"}'), ('${B}', 'b@test.example', null)`);

async function as(uid, sql) {
  await db.exec(`reset role; set request.uid = '${uid || ''}'; set role ${uid ? 'authenticated' : 'anon'}`);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
}
const denied = (uid, sql, why = /permission denied|row-level security|violates/) => assert.rejects(as(uid, sql), why, sql);
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

await test('sign-up creates a profile with a name only', async () => {
  assert.deepEqual((await as(A, 'select name from profiles order by name')).map(r => r.name), ['Asha', 'Member']);
});
await test('visitors cannot read members, chat or leaderboard', async () => {
  await denied(null, 'select id from profiles');
  await denied(null, 'select * from messages');
  await denied(null, 'select * from leaderboard()');
  assert.equal(Number((await as(null, 'select member_count() c'))[0].c), 2);
});
await test('members cannot make themselves admin or unban themselves', async () => {
  await denied(A, `update profiles set is_admin = true where id = '${A}'`);
  await denied(A, `update profiles set banned = false where id = '${A}'`);
  await denied(A, 'select banned from profiles');
});
await test('members edit only their own profile; links are validated', async () => {
  await as(B, `update profiles set name = 'hacked' where id = '${A}'`);
  assert.equal((await as(A, `select name from profiles where id = '${A}'`))[0].name, 'Asha');
  await as(A, `update profiles set github = 'https://github.com/asha', linkedin = 'https://www.linkedin.com/in/asha' where id = '${A}'`);
  await denied(A, `update profiles set github = 'javascript:alert(1)' where id = '${A}'`);
  await denied(A, `update profiles set linkedin = 'https://evil.example/in/x' where id = '${A}'`);
});
await test('progress and private notes stay private', async () => {
  await as(A, `insert into progress (user_id, topic_id, status) values ('${A}', 'py', 'done'), ('${A}', 'llm', 'doing')`);
  await as(A, `insert into private_notes (user_id, topic_id, body) values ('${A}', 'py', 'secret')`);
  assert.equal((await as(B, 'select * from progress')).length, 0);
  assert.equal((await as(B, 'select * from private_notes')).length, 0);
  await denied(B, `insert into progress (user_id, topic_id, status) values ('${A}', 'tok', 'done')`);
});
await test('leaderboard scores on the server and honours hiding', async () => {
  const rows = await as(B, 'select * from leaderboard()');
  assert.equal(rows[0].name, 'Asha');
  assert.equal(Number(rows[0].points), 10);
  assert.equal(rows[0].learning, 'Large language models');
  const o = (await as(B, 'select community_overview() o'))[0].o;
  assert.equal(o.members, 2);
  assert.equal((await as(B, `select * from leaderboard(50, 0, ${rows[0].stage_no})`)).length, 1);
  await as(A, `update profiles set listed = false where id = '${A}'`);
  assert.equal((await as(B, 'select * from leaderboard()')).length, 1);
  await denied(B, 'select * from member_stats()');
});
await test('nobody can post as someone else or forge counters', async () => {
  await denied(B, `insert into messages (user_id, body) values ('${A}', 'hi')`);
  await denied(B, `insert into projects (user_id, title, description, upvote_count) values ('${B}', 'abc', 'long enough text', 999)`);
  await denied(B, `insert into shares (user_id, title, url) values ('${B}', 't', 'http://insecure.example')`);
});
await test('upvotes count once, replies are counted, authors alone delete', async () => {
  const [p] = await as(A, `insert into projects (user_id, title, description) values ('${A}', 'RAG bot', 'Answers from my docs') returning id`);
  await as(B, `insert into project_votes values (${p.id}, '${B}')`);
  await denied(B, `insert into project_votes values (${p.id}, '${B}')`, /duplicate/);
  await as(B, `insert into project_replies (user_id, project_id, body) values ('${B}', ${p.id}, 'nice')`);
  let [r] = await as(A, `select upvote_count, reply_count from projects where id = ${p.id}`);
  assert.deepEqual([r.upvote_count, r.reply_count], [1, 1]);
  await denied(B, `update projects set upvote_count = 50`);
  await as(B, `delete from projects where id = ${p.id}`);
  assert.equal((await as(A, 'select id from projects')).length, 1);
  await as(B, `delete from project_votes where project_id = ${p.id}`);
  [r] = await as(A, `select upvote_count from projects where id = ${p.id}`);
  assert.equal(r.upvote_count, 0);
});
await test('chat is rate limited', async () => {
  for (let i = 0; i < 10; i++) await as(B, `insert into messages (user_id, body) values ('${B}', 'm${i}')`);
  await denied(B, `insert into messages (user_id, body) values ('${B}', 'one too many')`, /rate_limited/);
});
await test('admins moderate; banned members cannot post', async () => {
  await db.exec(`update profiles set is_admin = true where id = '${A}'; update profiles set banned = true where id = '${B}'`);
  await denied(B, `insert into shares (user_id, title, body) values ('${B}', 't', 'x')`);
  await as(A, `delete from messages where user_id = '${B}'`);
  assert.equal((await as(A, 'select id from messages')).length, 0);
});
await test('roadmap circles list only listed members, and never skipped topics', async () => {
  await db.exec(`update profiles set listed = true, banned = false; delete from progress`);
  const stage = (await db.query(`select id from topics where stage_no = 1 and level <> 'opt' order by id`)).rows.map(r => r.id);
  for (const [i, t] of stage.entries()) await as(A, `insert into progress (user_id, topic_id, status) values ('${A}', '${t}', '${i ? 'done' : 'skip'}')`);
  await as(B, `insert into progress (user_id, topic_id, status) values ('${B}', '${stage[1]}', 'doing'), ('${B}', '${stage[0]}', 'skip')`);
  const get = async () => (await as(B, 'select roadmap_people() p'))[0].p;
  let p = await get();
  assert.deepEqual(p.stages['1'].finished.map(x => x.name), ['Asha']);
  assert.equal(p.stages['1'].here_count, 1);
  assert.equal(p.topics[stage[1]].done_count, 1);
  assert.equal(p.topics[stage[1]].doing_count, 1);
  assert.equal(p.topics[stage[0]], undefined);
  assert.equal((await as(B, `select * from topic_people('${stage[1]}')`)).length, 2);
  assert.equal((await as(B, `select * from topic_people('${stage[1]}', 1, 1)`)).length, 1);
  assert.equal((await as(B, `select * from topic_people('${stage[0]}')`)).length, 0);
  await db.exec(`update profiles set listed = false where id = '${A}'`);
  p = await get();
  assert.equal(p.stages['1'].finished, undefined);
  assert.equal((await as(B, `select * from topic_people('${stage[1]}')`)).length, 1);
  await denied(null, 'select roadmap_people()');
  await denied(null, `select * from topic_people('${stage[1]}')`);
});
await test('member profiles hide stats for hidden members and nothing for banned ones', async () => {
  const get = async () => (await as(B, `select member_profile('${A}') p`))[0].p;
  let p = await get();
  assert.equal(p.rank, null);
  assert.deepEqual([p.stages, p.recent], [{}, []]);
  await db.exec(`update profiles set listed = true where id = '${A}'`);
  p = await get();
  assert.ok(p.rank >= 1);
  assert.ok(p.recent.length > 0 && p.recent.every(r => r.status !== 'skip'));
  assert.equal(p.email, undefined);
  await db.exec(`update profiles set banned = true where id = '${A}'`);
  assert.equal(await get(), null);
  await db.exec(`update profiles set banned = false where id = '${A}'`);
  await denied(null, `select member_profile('${A}')`);
});
await test('idea forum: counts, privacy of supporters, authorship and visitors', async () => {
  const [i] = await as(A, `insert into project_ideas (user_id, title, description) values ('${A}', 'Idea', 'A longer description') returning id`);
  await as(B, `insert into idea_supports (user_id, idea_id) values ('${B}', ${i.id})`);
  await denied(B, `insert into idea_supports (user_id, idea_id) values ('${B}', ${i.id})`, /duplicate/);
  await as(B, `insert into idea_builders (user_id, idea_id, note) values ('${B}', ${i.id}, 'UI')`);
  await as(B, `insert into idea_replies (user_id, idea_id, body) values ('${B}', ${i.id}, 'hi')`);
  const counts = async () => (await as(A, `select support_count s, builder_count b, reply_count r from project_ideas where id = ${i.id}`))[0];
  assert.deepEqual(await counts(), { s: 1, b: 1, r: 1 });
  assert.equal((await as(A, 'select * from idea_supports')).length, 0);
  assert.equal((await as(A, 'select * from idea_builders')).length, 1);
  await denied(B, `insert into idea_builders (user_id, idea_id) values ('${A}', ${i.id})`);
  await denied(B, `insert into project_ideas (user_id, title, description, support_count) values ('${B}', 'Forged', 'A longer description', 99)`);
  await as(B, `delete from project_ideas where id = ${i.id}`);
  await as(B, `delete from idea_builders where idea_id = ${i.id}`);
  assert.deepEqual(await counts(), { s: 1, b: 0, r: 1 });
  await denied(null, 'select * from project_ideas');
  await db.exec(`update profiles set banned = true where id = '${B}'`);
  await denied(B, `insert into idea_builders (user_id, idea_id) values ('${B}', ${i.id})`);
  await db.exec(`update profiles set banned = false where id = '${B}'`);
});
await test('foreign key names match the joins used by the site', async () => {
  const names = (await db.query(`select conname from pg_constraint where contype = 'f' and confrelid = 'public.profiles'::regclass`)).rows.map(r => r.conname);
  for (const t of ['messages', 'projects', 'shares', 'project_replies', 'project_ideas', 'idea_replies', 'idea_builders']) assert.ok(names.includes(`${t}_user_id_fkey`), t);
});
console.log(`${n} tests passed`);
