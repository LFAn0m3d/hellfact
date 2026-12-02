// Page tests for HELLFACT: renders index.html + app.js in jsdom against an in-memory Supabase mock.
// Run: npm install && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const appJs = readFileSync(new URL('app.js', root), 'utf8');
const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));

const ADMIN = { user_id: 'U1', member_id: 'm1', status: 'approved', is_admin: true };
const MEMBER = { user_id: 'U1', member_id: 'm1', status: 'approved', is_admin: false };

function boot({ session = { user: { id: 'U1', email: 'me@test.local' } }, profiles = [], tasks } = {}) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://example.test/hellfact/#today' });
  const w = dom.window;
  const DB = {
    members: [
      { id: 'm1', name: 'นนร.ศุภณัฐ ก.', year: 'ชั้น 3', ord: 12, classes: [{ d: 1, s: '08:30', e: '12:00', subj: 'ยุทธวิธี' }] },
      { id: 'm2', name: 'นนร.ภูผา ร.', year: 'ชั้น 4', ord: 14, classes: [] },
    ],
    tasks: tasks || [{ id: 't1', title: 'บัตรงานราตรี', owner: 'm2', team: [], start: '', due: '', pri: 'urgent', progress: 0, note: '' }],
    missions: [], gear: [{ id: 'g1', name: 'กล้อง A', code: 'CAM-01', cat: 'ถ่ายภาพ', status: 'ready', holder: '', back: '', note: '' }], gear_log: [], profiles, push_subs: [],
  };
  const emails = { U1: 'me@test.local', U2: 'new@test.local' };
  const query = t => {
    const q = { f: [], select() { return q; }, eq(k, v) { q.f.push([k, v]); return q; },
      maybeSingle() { return Promise.resolve({ data: rows()[0] || null }); },
      upsert(row) { const i = DB[t].findIndex(r => r.id === row.id); if (i >= 0) Object.assign(DB[t][i], row); else DB[t].push(row); return Promise.resolve({ error: null }); },
      insert(row) { DB[t].push({ ...row, status: 'pending', is_admin: false }); return Promise.resolve({ error: null }); },
      update(p) { q.u = p; return q; }, delete() { q.d = true; return q; },
      then(res, rej) { const r = rows(); if (q.u) r.forEach(x => Object.assign(x, q.u)); if (q.d) DB[t] = DB[t].filter(x => !r.includes(x));
        return Promise.resolve({ data: r.map(x => ({ ...x })), error: null }).then(res, rej); } };
    const rows = () => DB[t].filter(r => q.f.every(([k, v]) => r[k] === v));
    return q;
  };
  let authCb;
  w.supabase = { createClient: () => ({
    from: query,
    rpc: async name => name === 'admin_emails' ? { data: Object.entries(emails).map(([user_id, email]) => ({ user_id, email })) }
      : name === 'line_status' ? { data: { token: false, secret: false, group: false } }
      : { data: DB.members.map(({ id, name, year }) => ({ id, name, year })) },
    functions: { invoke: async () => ({ data: { sent: 1 } }) },
    channel: () => ({ on() { return this; }, subscribe() {} }), removeChannel() {},
    auth: { onAuthStateChange(cb) { authCb = cb; setTimeout(() => cb('INITIAL_SESSION', session), 1); },
      signOut: async () => authCb('SIGNED_OUT', null), signInWithPassword: async () => ({ error: null }) },
  }) };
  w.scrollTo = () => {};
  w.crypto.randomUUID = () => 'new-' + Math.random().toString(36).slice(2);
  const errors = [];
  w.addEventListener('error', e => errors.push(e.message));
  w.eval(appJs);
  const $ = s => w.document.querySelector(s);
  const go = async view => { w.location.hash = view; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await tick(); };
  return { w, DB, $, go, errors, close: () => w.close() };
}

test('signed-out visitor sees the login form', async () => {
  const app = boot({ session: null });
  await tick();
  assert.match(app.$('#gate h2').textContent, /เข้าสู่ระบบ/);
  app.close();
});

test('signed-in user without a profile picks a name', async () => {
  const app = boot();
  await tick(80);
  assert.match(app.$('#gate h2').textContent, /เลือกชื่อ/);
  assert.equal(app.w.document.querySelectorAll('[name=mid]').length, 2);
  app.close();
});

test('pending user waits for approval', async () => {
  const app = boot({ profiles: [{ user_id: 'U1', member_id: 'm1', status: 'pending', is_admin: false, requested_name: null }] });
  await tick(80);
  assert.match(app.$('#gate h2').textContent, /รอแอดมินอนุมัติ/);
  app.close();
});

test('every page renders for an approved member', async () => {
  const app = boot({ profiles: [MEMBER] });
  await tick(80);
  for (const v of ['today', 'time', 'tasks', 'plan', 'gear', 'team']) {
    await app.go(v);
    assert.ok(app.$('main').textContent.length > 50, `page ${v} is empty`);
  }
  assert.deepEqual(app.errors, []);
  app.close();
});

test('admin sees join requests with email and can approve a new name', async () => {
  const app = boot({ profiles: [ADMIN, { user_id: 'U2', member_id: null, status: 'pending', is_admin: false, requested_name: 'นนร.ใหม่' }] });
  await tick(80);
  await app.go('team');
  await tick(80);
  assert.match(app.$('main').textContent, /new@test\.local/);
  app.$('[data-act=approve]').click();
  await tick(80);
  const p = app.DB.profiles.find(x => x.user_id === 'U2');
  assert.equal(p.status, 'approved');
  assert.ok(app.DB.members.some(m => m.id === p.member_id && m.name === 'นนร.ใหม่'));
  app.close();
});

test('+10% raises task progress', async () => {
  const app = boot({ profiles: [MEMBER] });
  await tick(80);
  await app.go('tasks');
  app.$('[data-act=prog][data-n="10"]').click();
  await tick();
  assert.equal(app.DB.tasks[0].progress, 10);
  app.close();
});

test('only admins see the delete button', async () => {
  for (const [prof, expected] of [[MEMBER, false], [ADMIN, true]]) {
    const app = boot({ profiles: [prof] });
    await tick(80);
    await app.go('tasks');
    app.$('[data-act=editTask]').click();
    assert.equal(!!app.$('#mdel'), expected, `admin=${prof.is_admin}`);
    app.close();
  }
});

test('task titles are escaped, not rendered as HTML', async () => {
  const app = boot({ profiles: [MEMBER], tasks: [{ id: 'x', title: '<img src=x onerror=alert(1)>', owner: '', team: [], start: '', due: '', pri: 'normal', progress: 0, note: '' }] });
  await tick(80);
  await app.go('tasks');
  assert.equal(app.$('main img'), null);
  assert.match(app.$('main').textContent, /<img src=x/);
  app.close();
});

test('borrow then return logs who, when and condition', async () => {
  const app = boot({ profiles: [MEMBER] });
  await tick(80);
  await app.go('gear');
  app.$('[data-act=borrowGear]').click();
  app.$('[name=who]').value = 'm2';
  app.$('[name=out_at]').value = '2026-12-06T08:15';
  app.$('[name=due]').value = '2026-12-08';
  app.$('[name=cod]').value = 'มีกระเป๋า';
  app.$('#mf').requestSubmit();
  await tick(80);
  assert.equal(app.DB.gear[0].status, 'borrowed');
  assert.equal(app.DB.gear[0].holder, 'm2');
  assert.deepEqual({ ...app.DB.gear_log[0], id: undefined }, { id: undefined, gear_id: 'g1', who: 'm2', out_at: '2026-12-06T08:15', due: '2026-12-08', cond_out: 'สมบูรณ์ · มีกระเป๋า', back_at: '', cond_back: '' });
  assert.match(app.$('main').textContent, /ยังไม่คืน/);

  app.$('[data-act=returnGear]').click();
  app.$('[name=back_at]').value = '2026-12-07T18:00';
  app.$('[name=cb]').value = 'ชำรุด';
  app.$('[name=st]').value = 'repair';
  app.$('#mf').requestSubmit();
  await tick(80);
  assert.equal(app.DB.gear_log[0].back_at, '2026-12-07T18:00');
  assert.equal(app.DB.gear_log[0].cond_back, 'ชำรุด');
  assert.equal(app.DB.gear[0].status, 'repair');
  assert.equal(app.DB.gear[0].holder, '');
  assert.deepEqual(app.errors, []);
  app.close();
});
