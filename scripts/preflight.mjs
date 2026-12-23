#!/usr/bin/env node
/**
 * Checks a deployed instance before sharing the link.
 *
 * The failure modes here are all quiet ones: an imprint still full of
 * placeholders, deployment protection left on so nobody can even open the
 * app. None of them show up by clicking around casually. This asks the
 * deployment itself.
 *
 *   node scripts/preflight.mjs https://schmerzverlauf.de
 *   npm run preflight -- https://schmerzverlauf.de
 *
 * Read-only. Exits non-zero if anything blocking is wrong, so CI can gate on it.
 */

const target = process.argv[2]?.replace(/\/$/, '');

if (!target || !/^https?:\/\//.test(target)) {
  console.error('\n  Usage: node scripts/preflight.mjs https://your-deployment.vercel.app\n');
  process.exit(2);
}

const results = [];
const add = (level, name, detail) => results.push({ level, name, detail });
const pass = (name, detail) => add('pass', name, detail);
const warn = (name, detail) => add('warn', name, detail);
const fail = (name, detail) => add('fail', name, detail);

async function get(path) {
  try {
    const response = await fetch(`${target}${path}`, { redirect: 'follow' });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (error) {
    return { ok: false, status: 0, text: '', error: String(error) };
  }
}

console.log(`\nPreflight: ${target}\n`);

// --- The app itself loads -----------------------------------------------------
const root = await get('/');

// Vercel's deployment protection answers every route with an SSO wall. Without
// this the checks below all fail for the same uninformative reason and read as
// a broken configuration, which is the opposite of the truth.
const protectionProbe = await fetch(`${target}/`, { redirect: 'manual' })
  .then((r) => ({ location: r.headers.get('location') ?? '' }))
  .catch(() => ({ location: '' }));

if (/sso-api/.test(protectionProbe.location) || /vercel\.com\/sso-api|Authentication Required/i.test(root.text)) {
  console.error(
    '  Deployment protection is on — every route returns an SSO wall, so nothing\n' +
      '  below can be checked.\n\n' +
      '  Vercel → Project → Settings → Deployment Protection. Production must be\n' +
      '  public so people can actually open the app; leaving it on for previews is fine.\n',
  );
  process.exit(2);
}
if (!root.ok) {
  fail('App reachable', `GET / returned ${root.status || root.error}`);
} else if (!/<div id="root"/.test(root.text)) {
  fail('App reachable', 'GET / did not return the app shell');
} else {
  pass('App reachable', `HTTP ${root.status}`);
}

// A single-page app must serve deep links too, or a bookmark or a shared link
// to any route other than / 404s on refresh.
const deep = await get('/settings');
if (deep.ok && /<div id="root"/.test(deep.text)) {
  pass('SPA rewrite', '/settings serves the app on a direct hit');
} else {
  fail('SPA rewrite', `/settings returned ${deep.status} on a direct hit`);
}

// --- Legal pages --------------------------------------------------------------
// The placeholders are baked into the bundle at build time, so this catches a
// deployment whose VITE_LEGAL_* variables were set after the last build.
const legal = await get('/legal/imprint');
const bundleMatch = root.text.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
const bundle = bundleMatch ? await get(bundleMatch[0]) : null;
const haystack = `${legal.text}${bundle?.text ?? ''}`;

if (!legal.ok) {
  fail('Imprint reachable', `/legal/imprint returned ${legal.status}`);
} else if (/Betreiber:in eintragen|Anschrift eintragen|E-Mail eintragen/.test(haystack)) {
  fail(
    'Imprint filled in',
    'still contains placeholders — set VITE_LEGAL_* and redeploy (they are baked in at build time)',
  );
} else if (!bundle) {
  warn('Imprint filled in', 'could not locate the bundle to check');
} else {
  pass('Imprint filled in', 'no placeholders in the deployed bundle');
}

// --- Security headers ---------------------------------------------------------
const headers = await fetch(target).then((r) => r.headers).catch(() => null);
if (headers) {
  const missing = ['x-content-type-options', 'referrer-policy'].filter((h) => !headers.get(h));
  if (missing.length) warn('Security headers', `missing: ${missing.join(', ')}`);
  else pass('Security headers', 'present');
}

// --- Report -------------------------------------------------------------------
const icon = { pass: '  ok  ', warn: ' warn ', fail: ' FAIL ' };
console.log(results.map((r) => `${icon[r.level]} ${r.name.padEnd(20)} ${r.detail}`).join('\n'));

const failures = results.filter((r) => r.level === 'fail').length;
const warnings = results.filter((r) => r.level === 'warn').length;

console.log('');
if (failures) {
  console.log(`${failures} blocking problem${failures === 1 ? '' : 's'}. Not ready to share.\n`);
  process.exit(1);
}
if (warnings) {
  console.log(`No blockers, ${warnings} warning${warnings === 1 ? '' : 's'} to look at.\n`);
  process.exit(0);
}
console.log('All checks passed.\n');
