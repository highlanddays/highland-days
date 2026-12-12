import { randomBytes } from 'node:crypto';

export const SUPABASE_PROJECT = 'highland-days';
export const SUPABASE_REGION = 'ap-southeast-1';
export const SUPABASE_API = 'https://api.supabase.com/v1';
export const READY_STATUS = 'ACTIVE_HEALTHY';
const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export interface ApiKey {
  name: string;
  api_key: string | null;
}

export interface ProjectKeys {
  anon: string;
  service: string;
}

export const projectUrl = (ref: string): string => `https://${ref}.supabase.co`;

export function keysFrom(keys: readonly ApiKey[]): ProjectKeys | null {
  const anon = keys.find((k) => k.name === 'anon')?.api_key;
  const service = keys.find((k) => k.name === 'service_role')?.api_key;
  return anon && service ? { anon, service } : null;
}

export function passwordFrom(bytes: Uint8Array, length = 32): string {
  const out = [...bytes].filter((b) => b < 248).map((b) => BASE62[b % 62] ?? '');
  if (out.length < length) throw new Error(`butuh ${String(length)} byte acak yang layak`);
  return out.slice(0, length).join('');
}

export const newDbPassword = (): string => passwordFrom(randomBytes(64));

export function projectEnv(ref: string, keys: ProjectKeys): Record<string, string> {
  const url = projectUrl(ref);
  return {
    SUPABASE_URL: url,
    VITE_SUPABASE_URL: url,
    VITE_SUPABASE_ANON_KEY: keys.anon,
    SUPABASE_SERVICE_ROLE_KEY: keys.service,
  };
}

export class SupabaseApi {
  private readonly token: string;
  private readonly fetcher: typeof fetch;

  constructor(token: string, fetcher: typeof fetch = fetch) {
    this.token = token;
    this.fetcher = fetcher;
  }

  async call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const response = await this.fetcher(`${SUPABASE_API}${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (!response.ok) throw new Error(`API Supabase ${init.method ?? 'GET'} ${path} → HTTP ${String(response.status)}`);
    const text = await response.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  organizations(): Promise<{ id: string; name: string }[]> {
    return this.call('/organizations');
  }

  projects(): Promise<{ id: string; name: string; status: string; region: string }[]> {
    return this.call('/projects');
  }

  create(org: string, password: string): Promise<{ id: string; status: string }> {
    return this.call('/projects', {
      method: 'POST',
      body: { name: SUPABASE_PROJECT, organization_id: org, db_pass: password, region: SUPABASE_REGION },
    });
  }

  status(ref: string): Promise<{ status: string }> {
    return this.call(`/projects/${ref}`);
  }

  keys(ref: string): Promise<ApiKey[]> {
    return this.call(`/projects/${ref}/api-keys?reveal=true`);
  }

  auth(ref: string): Promise<{ disable_signup?: boolean; mailer_autoconfirm?: boolean }> {
    return this.call(`/projects/${ref}/config/auth`);
  }

  closeSignup(ref: string): Promise<unknown> {
    return this.call(`/projects/${ref}/config/auth`, { method: 'PATCH', body: { disable_signup: true, mailer_autoconfirm: false } });
  }
}

export async function waitReady(
  api: Pick<SupabaseApi, 'status'>,
  ref: string,
  { tries = 60, delayMs = 10_000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)) } = {},
): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if ((await api.status(ref)).status === READY_STATUS) return true;
    await sleep(delayMs);
  }
  return false;
}
