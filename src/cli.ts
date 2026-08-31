#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { scanDirectory } from './scanner.ts';
import { exitCodeFor, renderReport } from './report.ts';

const DEFAULT_DENY = ['GPL-3.0', 'AGPL-3.0', 'SSPL-1.0'];

const HELP = `Usage: licscan <path> [options]

Options:
  --deny <id>        Add a denied license identifier (repeatable)
  --include-missing  Report manifests without a license field
  --max-depth <n>    Maximum directory depth (default: 6)
  --json             Print machine-readable JSON
  -h, --help         Show this help
`;

function fail(message: string): never {
  process.stderr.write(`licscan: ${message}\n`);
  process.exit(2);
}

async function main(argv: string[]): Promise<number> {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      deny: { type: 'string', multiple: true },
      'include-missing': { type: 'boolean', default: false },
      'max-depth': { type: 'string', default: '6' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (parsed.values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const rootArg = parsed.positionals[0];
  if (!rootArg) fail('missing scan path');
  const maxDepth = Number(parsed.values['max-depth'] ?? '6');
  if (!Number.isInteger(maxDepth) || maxDepth < 0) fail('max-depth must be a non-negative integer');
  const customDeny = parsed.values.deny ?? [];
  const deny = Array.from(new Set([...DEFAULT_DENY, ...customDeny]));
  const result = await scanDirectory({
    root: resolve(rootArg),
    deny,
    includeMissing: parsed.values['include-missing'] === true,
    maxDepth,
  });
  process.stdout.write(renderReport(result, { json: parsed.values.json === true }));
  return exitCodeFor(result);
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    fail(message);
  });
