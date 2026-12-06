// In-browser stand-in for supabase-js, used only by ui.test.mjs.
(() => {
  const user = 'u1', now = new Date().toISOString();
  const db = window.__db = JSON.parse(sessionStorage.getItem('mock.db') || 'null') || {
    profiles: [{ id: 'u1', name: 'Test Member', github: null, linkedin: null, listed: true, is_admin: false }],
    progress: [{ user_id: 'u1', topic_id: 'sql', status: 'done' }], private_notes: [], project_votes: [], project_replies: [],
    project_ideas: [{ id: 1, user_id: 'u2', title: 'Study buddy', description: 'Quizzes you from your notes.', support_count: 2, builder_count: 1, reply_count: 0, created_at: now, author: { name: 'Ravi' } }], idea_supports: [], idea_replies: [],
    idea_builders: [{ idea_id: 1, user_id: 'u2', note: '', created_at: now, author: { name: 'Ravi' } }],
    projects: [{ id: 1, user_id: 'u2', title: 'Docs RAG <img src=x onerror="window.__xss=1">', description: 'Answers questions from my docs with citations.', repo_url: 'https://github.com/x/y', demo_url: 'javascript:alert(1)', upvote_count: 3, reply_count: 0, created_at: now, author: { name: 'Ravi', github: 'https://github.com/ravi' } }],
    shares: [{ id: 1, user_id: 'u2', topic_id: 'chunk', title: 'Chunking tips', body: 'Split by headings.', url: null, created_at: now, author: { name: 'Ravi' } }],
    messages: [{ id: 1, user_id: 'u2', body: 'Hello everyone', created_at: now, author: { name: 'Ravi' } }]
  };
  let next = 100;
  function from(table) {
    let op = 'select', payload, one = false; const filters = [];
    const match = r => filters.every(f => f(r));
    const b = {
      select: () => b, order: () => b, range: () => b, limit: () => b,
      eq: (k, v) => (filters.push(r => String(r[k]) === String(v)), b), in: (k, v) => (filters.push(r => v.includes(r[k])), b), lt: (k, v) => (filters.push(r => r[k] < v), b),
      single: () => (one = true, b), maybeSingle: () => (one = true, b),
      insert: p => (op = 'insert', payload = p, b), upsert: p => (op = 'upsert', payload = p, b), update: p => (op = 'update', payload = p, b), delete: () => (op = 'delete', b),
      then(ok, bad) {
        if (window.__fail) return Promise.resolve({ data: null, error: { message: 'offline' } }).then(ok, bad);
        let rows = db[table].filter(match);
        if (op === 'insert' || op === 'upsert') {
          rows = [].concat(payload).map(p => ({ id: ++next, created_at: now, upvote_count: 0, reply_count: 0, author: { name: 'Test Member' }, ...p }));
          for (const r of rows) { if (table === 'progress' || table === 'private_notes') db[table] = db[table].filter(x => x.topic_id !== r.topic_id); db[table].push(r); if (table === 'project_votes') db.projects.find(p => p.id === r.project_id).upvote_count++; if (table === 'idea_supports') db.project_ideas.find(p => p.id === r.idea_id).support_count++; if (table === 'idea_builders') { r.author = { name: 'Test Member' }; db.project_ideas.find(p => p.id === r.idea_id).builder_count++; } }
        }
        if (op === 'update') rows.forEach(r => Object.assign(r, payload));
        if (op === 'delete') { db[table] = db[table].filter(r => !match(r)); if (table === 'project_votes') rows.forEach(r => db.projects.find(p => p.id === r.project_id).upvote_count--); if (table === 'idea_builders') rows.forEach(r => db.project_ideas.find(p => p.id === r.idea_id).builder_count--); }
        sessionStorage.setItem('mock.db', JSON.stringify(db));
        return Promise.resolve({ data: structuredClone(one ? rows[0] ?? null : rows), error: null }).then(ok, bad);
      }
    };
    return b;
  }
  const member = (rank, id, name, points) => ({ rank, id, name, github: 'https://github.com/' + id, linkedin: null, points, done: points / 10, stage_no: rank === 1 ? 9 : 1, learning: rank === 1 ? 'Chunking' : null });
  const ravi = { id: 'u2', name: 'Ravi <b>K</b>' };
  const people = { stages: { 1: { here: [{ id: 'u1', name: 'Test Member' }], here_count: 1, finished: [ravi], finished_count: 9 } }, topics: { py: { done: [ravi], done_count: 5, doing: [{ id: 'u1', name: 'Test Member' }], doing_count: 1 } } };
  const onTopic = [{ ...ravi, github: 'javascript:alert(1)', linkedin: null, status: 'done', total: 1 }];
  const profile = { id: 'u2', name: 'Ravi <b>K</b>', github: 'javascript:alert(1)', linkedin: 'https://www.linkedin.com/in/ravi', joined: now, listed: true, rank: 1, points: 120, done: 12, stage_no: 9, learning: 'Chunking', upvotes: 3, stages: { 1: 2 }, recent: [{ topic_id: 'py', status: 'done', at: now }] };
  const rpc = (name, args) => Promise.resolve({ error: null, data: name === 'member_profile' ? (args.member === 'u2' ? profile : null) : name === 'roadmap_people' ? people : name === 'topic_people' ? onTopic : name === 'member_count' ? 2 : name === 'community_overview' ? { members: 2, completed: 13, active_week: 2, projects: 1, stages: { 1: 1, 9: 1 } } : [member(1, 'u2', 'Ravi', 120), member(2, 'u1', 'Test Member', 10)] });
  const signedIn = () => localStorage.getItem('mock.signedin') === '1';
  let listener;
  window.supabase = { createClient: () => ({
    from, rpc,
    auth: {
      onAuthStateChange(fn) { listener = fn; setTimeout(() => { fn('INITIAL_SESSION', signedIn() ? { user: { id: user } } : null); if (signedIn()) fn('SIGNED_IN', { user: { id: user } }); }, 30); },
      async signInWithOAuth() { localStorage.setItem('mock.signedin', '1'); listener('SIGNED_IN', { user: { id: user } }); return { error: null }; },
      async signUp({ email, options }) { window.__signUp = { email, name: options.data.full_name }; localStorage.setItem('mock.signedin', '1'); listener('SIGNED_IN', { user: { id: user } }); return { data: { session: {} }, error: null }; },
      async signInWithPassword({ password }) { if (password !== 'correct-horse') return { data: {}, error: { code: 'invalid_credentials' } }; localStorage.setItem('mock.signedin', '1'); listener('SIGNED_IN', { user: { id: user } }); return { data: { session: {} }, error: null }; },
      async signOut() { localStorage.removeItem('mock.signedin'); listener('SIGNED_OUT', null); return { error: null }; }
    },
    channel() { const c = { on: () => c, subscribe(fn) { setTimeout(() => fn('SUBSCRIBED'), 20); return c; } }; return c; },
    removeChannel() { window.__removed = (window.__removed || 0) + 1; }
  }) };
})();
