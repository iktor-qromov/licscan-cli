import type { ScanResult } from './scanner.ts';

export interface ReportOptions {
  json: boolean;
}

export function exitCodeFor(result: ScanResult): number {
  if (result.errors.length > 0) return 2;
  if (result.findings.some((finding) => finding.denied || finding.missing)) return 1;
  return 0;
}

export function renderReport(result: ScanResult, options: ReportOptions): string {
  if (options.json) {
    const payload = { root: result.root, findings: result.findings, errors: result.errors };
    return `${JSON.stringify(payload, null, 2)}\n`;
  }
  const lines: string[] = [];
  for (const finding of result.findings) {
    const label = finding.denied ? 'DENY' : 'MISS';
    const license = finding.license ?? '(missing)';
    lines.push(`${label}  ${finding.path}  ${license}`);
  }
  for (const error of result.errors) {
    lines.push(`ERR   ${error.path}  ${error.message}`);
  }
  if (lines.length === 0) return 'clean\n';
  lines.push(`${result.findings.length + result.errors.length} findings`);
  return `${lines.join('\n')}\n`;
}
