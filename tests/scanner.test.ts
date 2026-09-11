import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractLicense, matchesDenied, scanDirectory } from '../src/scanner.ts';
import { exitCodeFor, renderReport } from '../src/report.ts';

async function fixture(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'licscan-'));
}

test('extractLicense reads string and legacy fields', () => {
  assert.equal(extractLicense({ license: 'MIT' }), 'MIT');
  assert.equal(extractLicense({ license: { type: 'Apache-2.0' } }), 'Apache-2.0');
  assert.equal(extractLicense({ licenses: [{ type: 'MIT' }, { type: 'ISC' }] }), 'MIT OR ISC');
  assert.equal(extractLicense({}), null);
});

test('matchesDenied handles suffixes and OR expressions', () => {
  const deny = ['GPL-3.0', 'AGPL-3.0'];
  assert.equal(matchesDenied('GPL-3.0-only', deny), true);
  assert.equal(matchesDenied('MIT OR GPL-3.0-or-later', deny), true);
  assert.equal(matchesDenied('MIT OR Apache-2.0', deny), false);
  assert.equal(matchesDenied('LGPL-3.0-only', deny), false);
});

test('scanDirectory finds denied and missing manifests', async () => {
  const root = await fixture();
  try {
    await mkdir(join(root, 'packages', 'app'), { recursive: true });
    await mkdir(join(root, 'packages', 'tool'), { recursive: true });
    await mkdir(join(root, 'node_modules', 'skip'), { recursive: true });
    await writeFile(join(root, 'packages', 'app', 'package.json'), JSON.stringify({ license: 'GPL-3.0-only' }));
    await writeFile(join(root, 'packages', 'tool', 'package.json'), JSON.stringify({ name: 'tool' }));
    await writeFile(join(root, 'node_modules', 'skip', 'package.json'), JSON.stringify({ license: 'GPL-3.0' }));
    const result = await scanDirectory({ root, deny: ['GPL-3.0'], includeMissing: true, maxDepth: 6 });
    assert.equal(result.findings.length, 2);
    assert.equal(result.findings.some((finding) => finding.denied), true);
    assert.equal(result.findings.some((finding) => finding.missing), true);
    assert.equal(result.findings.some((finding) => finding.path.includes('node_modules')), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('scanDirectory reports malformed manifests', async () => {
  const root = await fixture();
  try {
    await writeFile(join(root, 'package.json'), '{not json');
    const result = await scanDirectory({ root, deny: ['GPL-3.0'], includeMissing: false, maxDepth: 2 });
    assert.equal(result.errors.length, 1);
    assert.equal(exitCodeFor(result), 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('report rendering and exit codes follow findings', () => {
  const result = {
    root: '/repo',
    findings: [{ path: 'package.json', license: 'GPL-3.0', denied: true, missing: false }],
    errors: [],
  };
  const text = renderReport(result, { json: false });
  assert.equal(text.includes('DENY  package.json  GPL-3.0'), true);
  assert.equal(exitCodeFor(result), 1);
  const parsed = JSON.parse(renderReport(result, { json: true }));
  assert.equal(parsed.findings[0].denied, true);
});
