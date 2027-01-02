// Test-only: a small in-memory stand-in for the Supabase REST API, behind globalThis.fetch. It reads
// the same URL filters the real one gets from supabase-js (eq, like, ilike, in, ov, gte, lte, is.null, not.is.null,
// or=(...), json paths, order, limit), so a test can seed rows and see which ones a route picks.
// Email (Brevo) and Telegram calls are collected, any other host throws. An unknown filter throws too.

const read = (row, path) => {
  const [col, ...keys] = path.split(/->>?/);
  let v = row[col];
  for (const k of keys) v = v == null ? null : v[k];
  if (v === undefined) return null;
  return path.includes('->>') && v !== null ? String(v) : v;
};
const like = (v, pattern) => {
  let re = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === '\\') { i += 1; re += pattern[i].replace(/\W/g, '\\$&'); }
    else if (c === '%' || c === '*') re += '.*';
    else if (c === '_') re += '.';
    else re += c.replace(/\W/g, '\\$&');
  }
  return v != null && new RegExp(`^${re}$`, 'is').test(String(v));
};
function matches(row, path, expr) {
  const [, not, op, want] = expr.match(/^(not\.)?(\w+)\.(.*)$/s);
  const v = read(row, path);
  let ok;
  if (op === 'is' && want === 'null') ok = v === null;
  else if (op === 'eq') ok = v !== null && String(v) === want;
  else if (op === 'gte' || op === 'lte' || op === 'gt') {
    const [a, b] = [Date.parse(v), Date.parse(want)];
    ok = op === 'gte' ? a >= b : op === 'lte' ? a <= b : a > b;
  } else if (op === 'ilike' || op === 'like') ok = like(v, want);
  else if (op === 'in') ok = v !== null && want.replace(/^\(|\)$/g, '').split(',').map((w) => w.replace(/^"|"$/g, '')).includes(String(v));
  else if (op === 'ov') ok = (v || []).some((x) => JSON.parse(want.replace(/^\{(.*)\}$/s, '[$1]')).includes(x));
  else throw new Error(`fake-rest: unknown filter ${path}=${expr}`);
  return not ? !ok : ok;
}
const orParts = (s) => s.replace(/^\(|\)$/g, '').split(',').map((p) => p.match(/^([^.]+)\.(.*)$/).slice(1));

export function fakeRest(tables = {}) {
  const world = { tables, emails: [], alerts: [], telegramOk: true, mailOk: true, fail: null, unique: {}, writes: 0 };
  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  let ids = 0;

  world.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url || input);
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.host === 'api.brevo.com') { if (!world.mailOk) return json({ message: 'refused' }, 500); world.emails.push(body); return json({ messageId: 'm' }, 201); }
    if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return world.telegramOk ? json({ ok: true }) : json({ ok: false }, 500); }
    if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
    const table = url.pathname.replace('/rest/v1/', '');
    const method = init.method || 'GET';
    if (world.fail?.(table, method, url)) return json({ message: 'broken' }, 400);
    const rows = (tables[table] ||= []);
    if (method === 'POST') {
      world.writes += 1;
      const added = [].concat(body).map((r) => ({ id: `${table}-${ids += 1}`, created_at: new Date().toISOString(), ...r }));
      const key = world.unique[table]; // a unique index: row -> its key, or null when the index leaves it out
      if (key && added.some((r) => key(r) !== null && rows.some((o) => key(o) === key(r)))) return json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409);
      rows.push(...added);
      return json(/object/.test(new Headers(init.headers).get('accept')) ? added[0] : added, 201);
    }
    let hit = rows.filter((row) => [...url.searchParams].every(([k, v]) => {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) return true;
      if (k === 'or') return orParts(v).some(([p, e]) => matches(row, p, e));
      return matches(row, k, v);
    }));
    if (method === 'PATCH') { world.writes += 1; hit.forEach((r) => Object.assign(r, body)); return new Response(null, { status: 204 }); }
    if (method === 'DELETE') { world.writes += 1; tables[table] = rows.filter((r) => !hit.includes(r)); return new Response(null, { status: 204 }); }
    const [by, dir] = (url.searchParams.get('order') || '').split('.');
    if (by) hit = [...hit].sort((a, b) => (Date.parse(a[by]) - Date.parse(b[by])) * (dir === 'desc' ? -1 : 1));
    const total = hit.length;
    if (url.searchParams.get('limit')) hit = hit.slice(0, Number(url.searchParams.get('limit')));
    const range = { 'content-range': `0-${hit.length}/${total}` };
    return method === 'HEAD' ? new Response(null, { status: 200, headers: range }) : json(hit, 200, range);
  };
  return world;
}

/** Env for the routes: a database, mail and Telegram that only exist here. */
export const FAKE_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1', CRON_SECRET: 'cron',
};
