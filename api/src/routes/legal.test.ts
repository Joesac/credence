import { describe, expect, it } from 'vitest';
import { legalRouter } from './legal';

describe('legal pages', () => {
  it('serves the privacy policy as HTML', async () => {
    const res = await legalRouter.request('/legal/privacy');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');

    const html = await res.text();
    expect(html).toContain('<title>Privacy Policy');
    expect(html).toContain('Effervetech Company Limited');
    expect(html).toContain('support@effervetech.com');
    // Account deletion route must be discoverable from the policy.
    expect(html).toContain('Deleting your account');
  });

  it('serves the terms of service as HTML', async () => {
    const res = await legalRouter.request('/legal/terms');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');

    const html = await res.text();
    expect(html).toContain('<title>Terms of Service');
    expect(html).toContain('governed by the laws of the Republic of Ghana');
  });

  it('serves an index linking both documents', async () => {
    const res = await legalRouter.request('/legal');
    expect(res.status).toBe(200);

    const html = await res.text();
    expect(html).toContain('href="/legal/privacy"');
    expect(html).toContain('href="/legal/terms"');
    expect(html).toContain('href="/legal/account-deletion"');
  });

  it('serves an account deletion request page for the Play Store', async () => {
    const res = await legalRouter.request('/legal/account-deletion');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');

    const html = await res.text();
    expect(html).toContain('Account Deletion Request');
    expect(html).toContain('within <strong>30 days</strong>');
    expect(html).toContain('support@effervetech.com');
  });
});
