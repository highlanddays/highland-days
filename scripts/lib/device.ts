import { hostname } from 'node:os';
import { sh } from './proc.ts';

export function deviceName(): string {
  if (process.platform !== 'win32') return hostname();
  const saved = sh('git', ['config', '--get', 'highland.device']);
  return saved.ok && saved.out ? saved.out : hostname();
}
