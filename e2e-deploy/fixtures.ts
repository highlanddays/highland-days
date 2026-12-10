import { test as base } from '@playwright/test';

const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
export const bypassHeaders: Record<string, string> = secret
  ? { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' }
  : {};

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    if (secret && baseURL) {
      const host = new URL(baseURL).host;
      await context.route(
        (url) => url.host === host,
        (route) => route.continue({ headers: { ...route.request().headers(), ...bypassHeaders } }),
      );
    }
    await use(context);
  },
  request: async ({ playwright, baseURL }, use) => {
    const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: bypassHeaders });
    await use(request);
    await request.dispose();
  },
});

export { expect } from '@playwright/test';
