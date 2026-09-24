# licscan-cli

A small TypeScript CLI for auditing `package.json` license declarations. It is intended for local checks and CI jobs that need to reject known copyleft identifiers without installing a dependency tree.

## Behavior
- Walks a directory tree for `package.json` files, skipping `node_modules`, `.git`, `dist`, and `coverage`.
- Reads the modern `license` field and the legacy `licenses` array.
- Matches SPDX identifiers by normalized token, so `GPL-3.0` also rejects `GPL-3.0-only` and `GPL-3.0-or-later`.
- Treats `OR` expressions as denied when any branch matches a denied identifier.
- Reports missing license fields only when `--include-missing` is set.
- Emits text by default and JSON with `--json`.

## Usage
```sh
npm run scan -- . --deny GPL-3.0
```
Default denied identifiers are `GPL-3.0`, `AGPL-3.0`, and `SSPL-1.0`. The `--deny` flag adds more identifiers. `--max-depth` limits recursion; the default is 6.

Example:
```text
DENY  packages/app/package.json  GPL-3.0-only
MISS  packages/tool/package.json  (missing)
2 findings
```

## Exit codes
- `0`: no policy violation.
- `1`: denied or requested missing license found.
- `2`: invalid arguments, unreadable file, or malformed manifest.

## Caveats
The scanner examines manifest declarations, not installed dependencies or license files. License expressions are tokenized rather than parsed as a full SPDX grammar, which is sufficient for the deny-list checks above but not a substitute for legal review.

## Tests
```sh
npm test
```
Tests use `node:test` and temporary fixture directories.
