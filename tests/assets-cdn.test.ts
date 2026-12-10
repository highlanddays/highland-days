import { describe, expect, it } from 'vitest';
import { CDN, branchFor, deployedUrl, headersFile, originFor, stableOrigin } from '../scripts/assets-cdn';

describe('aset di CDN Cloudflare Pages (P0-16)', () => {
  it('header: boleh diambil lintas asal & di-cache setahun karena URL aset selalu ber-?v=hash', () => {
    const h = headersFile();
    expect(h.startsWith('/assets/*\n')).toBe(true);
    expect(h).toContain('Access-Control-Allow-Origin: *');
    expect(h).toContain(`Cache-Control: public, max-age=${String(CDN.maxAge)}, immutable`);
  });

  it('URL deploy dibaca dari keluaran wrangler', () => {
    const out =
      '✨ Success! Uploaded 3 files\n🌎 Deploying...\n✨ Deployment complete! Take a peek over at https://1a2b3c4d.highland-days-aset.pages.dev';
    expect(deployedUrl(out)).toBe('https://1a2b3c4d.highland-days-aset.pages.dev');
    expect(deployedUrl('gagal')).toBeNull();
    expect(deployedUrl('https://x.lain.pages.dev')).toBeNull();
  });

  it('production memakai asal tetap supaya cache pemain bertahan antar rilis; preview memakai URL deploy-nya sendiri', () => {
    const url = 'https://1a2b3c4d.highland-days-aset.pages.dev';
    expect(originFor('production', url)).toBe(stableOrigin());
    expect(stableOrigin()).toBe('https://highland-days-aset.pages.dev');
    expect(originFor('preview', url)).toBe(url);
    expect(branchFor('production')).toBe(CDN.productionBranch);
    expect(branchFor('preview')).not.toBe(CDN.productionBranch);
  });
});
