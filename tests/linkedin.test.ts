import { describe, it, expect, vi, beforeEach } from 'vitest';

// LinkedIn posting, checked against LinkedIn's documented Posts and Documents APIs with a fake network.
describe('LinkedIn posting', () => {
  const calls: { url: string; method: string; body?: any; headers: Record<string, string> }[] = [];
  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv('LINKEDIN_TOKEN', 'test-token');
    vi.stubEnv('LINKEDIN_AUTHOR_URN', 'urn:li:person:abc');
    vi.stubGlobal('fetch', async (u: string, init: RequestInit = {}) => {
      const url = String(u);
      calls.push({ url, method: init.method || 'GET', body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body, headers: (init.headers || {}) as Record<string, string> });
      if (url.includes('initializeUpload')) return new Response(JSON.stringify({ value: { uploadUrl: 'https://www.linkedin.com/dms-uploads/x', document: 'urn:li:document:D1' } }), { status: 200 });
      if (url.endsWith('.pdf')) return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
      if (url.includes('dms-uploads')) return new Response('', { status: 201 });
      if (url.includes('/rest/posts')) return new Response('', { status: 201, headers: { 'x-restli-id': 'urn:li:share:1' } });
      return new Response('not found', { status: 404 });
    });
  });

  it('posts text with the PDF carousel', async () => {
    const { publish } = await import('../src/lib/autopilot/platforms');
    const r = await publish({ platform: 'LinkedIn', text: 'Hello', doc_url: 'https://thenoskshade.netlify.app/assets/social/x/linkedin-carousel.pdf', doc_title: 'My post' });
    expect(r.url).toBe('https://www.linkedin.com/feed/update/urn:li:share:1');
    const init = calls.find((c) => c.url.includes('initializeUpload'))!;
    expect(init.body).toEqual({ initializeUploadRequest: { owner: 'urn:li:person:abc' } });
    expect(init.headers['LinkedIn-Version']).toMatch(/^\d{6}$/);
    expect(calls.find((c) => c.url.includes('dms-uploads'))!.method).toBe('PUT');
    const post = calls.find((c) => c.url.includes('/rest/posts'))!;
    expect(post.body).toMatchObject({ author: 'urn:li:person:abc', commentary: 'Hello', visibility: 'PUBLIC', lifecycleState: 'PUBLISHED', content: { media: { title: 'My post', id: 'urn:li:document:D1' } } });
  });

  it('posts text only when there is no carousel', async () => {
    const { publish } = await import('../src/lib/autopilot/platforms');
    await publish({ platform: 'LinkedIn', text: 'Just words' });
    expect(calls.some((c) => c.url.includes('initializeUpload'))).toBe(false);
    expect(calls.find((c) => c.url.includes('/rest/posts'))!.body.content).toBeUndefined();
  });

  it('refuses a carousel that is not a PDF', async () => {
    const { publish } = await import('../src/lib/autopilot/platforms');
    await expect(publish({ platform: 'LinkedIn', text: 'x', doc_url: 'https://evil.test/file.exe' })).rejects.toThrow(/PDF/);
    expect(calls.some((c) => c.url.includes('/rest/posts'))).toBe(false);
  });
});

describe('LinkedIn author id', () => {
  it('is read from the token when LINKEDIN_AUTHOR_URN is not set', async () => {
    vi.resetModules();
    vi.stubEnv('LINKEDIN_TOKEN', 't'); vi.stubEnv('LINKEDIN_AUTHOR_URN', '');
    const seen: any[] = [];
    vi.stubGlobal('fetch', async (u: string, init: RequestInit = {}) => {
      if (String(u).includes('userinfo')) return new Response(JSON.stringify({ sub: 'XYZ' }), { status: 200 });
      seen.push(JSON.parse(String(init.body))); return new Response('', { status: 201 });
    });
    const { publish } = await import('../src/lib/autopilot/platforms');
    await publish({ platform: 'LinkedIn', text: 'Hi' });
    expect(seen[0].author).toBe('urn:li:person:XYZ');
  });
});
