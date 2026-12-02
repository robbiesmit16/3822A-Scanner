/**
 * Download each official form from Bader and compare it with the copy in this repo.
 * Exit code 0 = all unchanged. Writes a Markdown report of any problems to $REPORT (default: forms-report.md)
 * and prints one line per form. Used by .github/workflows/check-forms.yml.
 *
 * SharePoint "anyone" links redirect to the file and set a FedAuth cookie on the way;
 * the cookie must be sent back on the redirected request, or the download returns 401.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('forms/manifest.json', 'utf8'));
const REPORT = process.env.REPORT ?? 'forms-report.md';
const DOWNLOAD_DIR = process.env.DOWNLOAD_DIR ?? 'forms-download';
mkdirSync(DOWNLOAD_DIR, { recursive: true });

async function download(url) {
  let cookies = [];
  let current = `${url}${url.includes('?') ? '&' : '?'}download=1`;
  for (let hop = 0; hop < 10; hop++) {
    const res = await fetch(current, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (form-version-check)', ...(cookies.length ? { Cookie: cookies.join('; ') } : {}) },
    });
    for (const c of res.headers.getSetCookie?.() ?? []) cookies.push(c.split(';')[0]);
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location'), current).toString();
      continue;
    }
    return { status: res.status, type: res.headers.get('content-type') ?? '', body: Buffer.from(await res.arrayBuffer()) };
  }
  throw new Error('Too many redirects');
}

const looksLike = {
  pdf: (b) => b.subarray(0, 5).toString() === '%PDF-',
  docx: (b) => b[0] === 0x50 && b[1] === 0x4b, // ZIP container
};

const problems = [];
for (const form of manifest.forms) {
  if (!form.url) {
    console.log(`${form.name}: skipped (no download link in the manifest yet)`);
    continue;
  }
  let result;
  try {
    result = await download(form.url);
  } catch (err) {
    problems.push({ form, kind: 'broken', detail: `Download failed: ${err.message}` });
    console.log(`${form.name}: BROKEN (${err.message})`);
    continue;
  }
  if (result.status !== 200 || !looksLike[form.expect](result.body)) {
    const detail = `HTTP ${result.status}, content-type \`${result.type}\`, ${result.body.length} bytes — not a ${form.expect.toUpperCase()}. The sharing link has probably been removed or restricted.`;
    problems.push({ form, kind: 'broken', detail });
    console.log(`${form.name}: BROKEN (${detail})`);
    continue;
  }
  const sha = createHash('sha256').update(result.body).digest('hex');
  if (sha !== form.sha256) {
    const file = `${DOWNLOAD_DIR}/${form.path.split('/').pop()}`;
    writeFileSync(file, result.body);
    problems.push({ form, kind: 'changed', detail: `New SHA-256 \`${sha}\` (was \`${form.sha256}\`). The new file is attached to the workflow run as an artifact.` });
    console.log(`${form.name}: CHANGED (${sha})`);
  } else {
    console.log(`${form.name}: unchanged`);
  }
}

if (problems.length) {
  const lines = ['The weekly check of the official forms on Bader found a problem.', ''];
  for (const p of problems) {
    lines.push(`### ${p.form.name} (v${p.form.version} in this repo) — ${p.kind === 'changed' ? 'form has changed' : 'link broken'}`, '');
    lines.push(`- Link: ${p.form.url}`, `- ${p.detail}`);
    lines.push(
      p.kind === 'changed'
        ? `- To do: ${p.form.onChange}`
        : '- To do: find the current link on the Bader homepage and update `forms/manifest.json`. Until then the site keeps using the copy in this repo.',
      '',
    );
  }
  lines.push('Parents can keep using the site meanwhile, but it may be producing an out-of-date form version.');
  writeFileSync(REPORT, lines.join('\n'));
  process.exitCode = 1;
}
