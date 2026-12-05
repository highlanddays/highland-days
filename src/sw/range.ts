export type ByteRange = { kind: 'full' } | { kind: 'part'; start: number; end: number } | { kind: 'none' };

export function byteRange(header: string | null, size: number): ByteRange {
  const m = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!m || (!m[1] && !m[2])) return { kind: 'full' };
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start >= size || start > end ? { kind: 'none' } : { kind: 'part', start, end };
}

export const isAsset = (url: URL, origin: string, scope: string): boolean =>
  url.origin === origin && url.pathname.startsWith(`${scope}assets/`);
