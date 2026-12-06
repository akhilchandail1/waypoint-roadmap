// Checks scripts/build-env.mjs: values are written, and a secret key is refused.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, copyFileSync, renameSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url), out = new URL('site/env.js', root), backup = new URL('site/env.js.bak', root);
const had = existsSync(out);
if (had) renameSync(out, backup);
const run = env => spawnSync('node', [new URL('scripts/build-env.mjs', root).pathname], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
try {
  let r = run({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x', GOOGLE_AUTH: 'true', EMAIL_AUTH: 'false' });
  assert.equal(r.status, 0, r.stderr);
  const env = JSON.parse(readFileSync(out, 'utf8').match(/window\.ENV = (\{[\s\S]*\});/)[1]);
  assert.deepEqual(env, { url: 'https://abc.supabase.co', key: 'sb_publishable_x', emailAuth: false, google: true });
  console.log('ok - env.js is built from environment values');

  rmSync(out);
  r = run({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /secret key/); assert.equal(existsSync(out), false);
  const jwt = 'h.' + Buffer.from('{"role":"service_role"}').toString('base64url') + '.s';
  r = run({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_PUBLISHABLE_KEY: jwt });
  assert.notEqual(r.status, 0); assert.equal(existsSync(out), false);
  console.log('ok - secret and service_role keys are refused');
} finally {
  rmSync(out, { force: true });
  if (had) renameSync(backup, out);
}
console.log('2 tests passed');
