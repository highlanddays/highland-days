import { PERF_REPORT } from '../config/graphics';
import { reportRow, type PerfReportRow, type ReportContext, type SessionStats } from './report';

export interface ReportTarget {
  url: string;
  key: string;
}

export function reportTarget(url: string | undefined, key: string | undefined): ReportTarget | null {
  if (!url || !key || !url.startsWith('https://')) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

export async function postReport(target: ReportTarget, row: PerfReportRow, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await fetcher(`${target.url}/rest/v1/${PERF_REPORT.table}`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: target.key,
        Authorization: `Bearer ${target.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export interface ReporterPorts {
  context: () => ReportContext;
  enabled: () => boolean;
  send: (target: ReportTarget, row: PerfReportRow) => Promise<boolean>;
}

export class PerfReporter {
  target: ReportTarget | null;
  sent = 0;
  private readonly session: SessionStats;
  private readonly ports: ReporterPorts;

  constructor(session: SessionStats, target: ReportTarget | null, ports: ReporterPorts) {
    this.session = session;
    this.target = target;
    this.ports = ports;
  }

  preview(): PerfReportRow | null {
    const summary = this.session.summary();
    return summary ? reportRow(summary, this.ports.context()) : null;
  }

  flush(): PerfReportRow | null {
    const target = this.target;
    if (!target || !this.ports.enabled()) {
      this.session.reset();
      return null;
    }
    const row = this.preview();
    if (!row) return null;
    this.session.reset();
    this.sent++;
    void this.ports.send(target, row);
    return row;
  }
}
