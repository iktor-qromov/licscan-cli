import { readdir, readFile } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { join, relative } from 'node:path';

export interface Finding {
  path: string;
  license: string | null;
  denied: boolean;
  missing: boolean;
}

export interface ScanError {
  path: string;
  message: string;
}

export interface ScanOptions {
  root: string;
  deny: string[];
  includeMissing: boolean;
  maxDepth: number;
}

export interface ScanResult {
  root: string;
  findings: Finding[];
  errors: ScanError[];
}

const SKIP = new Set(['node_modules', 'dist', 'coverage', 'out']);

export function normalizeLicense(value: string): string {
  return value.trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, ' ');
}

function denyKey(value: string): string {
  return normalizeLicense(value).replace(/-only$/, '').replace(/-or-later$/, '');
}

export function extractLicense(manifest: unknown): string | null {
  if (typeof manifest !== 'object' || manifest === null) return null;
  const record = manifest as Record<string, unknown>;
  const direct = record.license;
  if (typeof direct === 'string' && direct.trim() !== '') return direct.trim();
  if (typeof direct === 'object' && direct !== null) {
    const type = (direct as Record<string, unknown>).type;
    if (typeof type === 'string' && type.trim() !== '') return type.trim();
  }
  const legacy = record.licenses;
  if (Array.isArray(legacy)) {
    const parts = legacy
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (typeof entry === 'object' && entry !== null) {
          const type = (entry as Record<string, unknown>).type;
          return typeof type === 'string' ? type : null;
        }
        return null;
      })
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '');
    if (parts.length > 0) return parts.join(' OR ');
  }
  return null;
}

export function matchesDenied(license: string, deny: string[]): boolean {
  if (deny.length === 0) return false;
  const tokens = normalizeLicense(license).match(/[a-z0-9.+-]+/g) ?? [];
  const denied = deny.map(denyKey).filter((value) => value !== '');
  return tokens.some((token) => {
    const key = denyKey(token);
    return denied.some((entry) => key === entry || key.startsWith(`${entry}-`));
  });
}

async function inspectManifest(path: string, options: ScanOptions, result: ScanResult): Promise<void> {
  try {
    const raw = await readFile(path, 'utf8');
    const manifest = JSON.parse(raw) as unknown;
    const license = extractLicense(manifest);
    const displayPath = relative(options.root, path) || 'package.json';
    if (license === null) {
      if (options.includeMissing) {
        result.findings.push({ path: displayPath, license: null, denied: false, missing: true });
      }
      return;
    }
    if (matchesDenied(license, options.deny)) {
      result.findings.push({ path: displayPath, license, denied: true, missing: false });
    }
  } catch (error) {
    result.errors.push({ path: relative(options.root, path) || 'package.json', message: messageOf(error) });
  }
}

async function walk(directory: string, depth: number, options: ScanOptions, result: ScanResult): Promise<void> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    result.errors.push({ path: relative(options.root, directory) || '.', message: messageOf(error) });
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (SKIP.has(entry.name) || depth >= options.maxDepth) continue;
      await walk(fullPath, depth + 1, options, result);
    } else if (entry.isFile() && entry.name === 'package.json') {
      await inspectManifest(fullPath, options, result);
    }
  }
}

export async function scanDirectory(options: ScanOptions): Promise<ScanResult> {
  const result: ScanResult = { root: options.root, findings: [], errors: [] };
  await walk(options.root, 0, options, result);
  result.findings.sort((left, right) => left.path.localeCompare(right.path));
  result.errors.sort((left, right) => left.path.localeCompare(right.path));
  return result;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
