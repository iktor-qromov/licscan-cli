import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesDenied } from '../src/scanner.ts';

test('deny keys match suffixed identifiers', () => {
  assert.equal(matchesDenied('GPL-3.0-or-later', ['GPL-3.0']), true);
  assert.equal(matchesDenied('AGPL-3.0-only', ['AGPL-3.0']), true);
  assert.equal(matchesDenied('MIT', ['GPL-3.0']), false);
});
