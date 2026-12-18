import 'server-only';
// LEARN (Autopilot): one adapter per platform, each using that platform's official API with YOUR token.
// Without a token the post simply becomes "ready for you to post" with a Copy button.
const env = (k: string) => process.env[k] || '';

export function canPublish(platform: string): boolean {
  if (platform === 'LinkedIn') return !!env('LINKEDIN_TOKEN');
  if (platform === 'X') return !!env('X_TOKEN');
  if (platform === 'Instagram') return !!(env('IG_TOKEN') && env('IG_USER_ID'));
  return false; // TikTok needs video; Behance and Dribbble have no open posting API
}

async function ok(res: Response) {
  const t = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : {};
}

// LinkedIn's current Posts API (versioned). LINKEDIN_VERSION can be set if LinkedIn retires this month's version.
const LI_VERSION = () => env('LINKEDIN_VERSION') || '202610';
const liHeaders = () => ({ Authorization: `Bearer ${env('LINKEDIN_TOKEN')}`, 'LinkedIn-Version': LI_VERSION(), 'X-Restli-Protocol-Version': '2.0.0', 'Content-Type': 'application/json' });

/** Your LinkedIn member id. Set LINKEDIN_AUTHOR_URN, or let it be read once from the token (needs the openid scope). */
let liAuthor = '';
async function liAuthorUrn(): Promise<string> {
  if (env('LINKEDIN_AUTHOR_URN')) return env('LINKEDIN_AUTHOR_URN');
  if (liAuthor) return liAuthor;
  const me = await ok(await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${env('LINKEDIN_TOKEN')}` } }));
  if (!me?.sub) throw new Error('Could not read your LinkedIn id. Add LINKEDIN_AUTHOR_URN in Netlify.');
  return (liAuthor = `urn:li:person:${me.sub}`);
}

/** Uploads a PDF (the carousel) to LinkedIn and returns its document id. Only PDFs from your own site are accepted. */
async function liUploadPdf(pdfUrl: string): Promise<string> {
  const u = new URL(pdfUrl);
  if (!/^https:$/.test(u.protocol) || !u.pathname.endsWith('.pdf')) throw new Error('Carousel must be a PDF link');
  const init = await ok(await fetch('https://api.linkedin.com/rest/documents?action=initializeUpload', {
    method: 'POST', headers: liHeaders(), body: JSON.stringify({ initializeUploadRequest: { owner: await liAuthorUrn() } }),
  }));
  const uploadUrl: string = init?.value?.uploadUrl; const doc: string = init?.value?.document;
  if (!uploadUrl || !doc) throw new Error('LinkedIn did not return an upload link');
  const file = await fetch(pdfUrl, { signal: AbortSignal.timeout(15_000) });
  if (!file.ok) throw new Error(`Carousel PDF not found (${file.status})`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 100 * 1024 * 1024) throw new Error('Carousel PDF is over LinkedIn\'s 100 MB limit');
  const up = await fetch(uploadUrl, { method: 'PUT', headers: { Authorization: `Bearer ${env('LINKEDIN_TOKEN')}` }, body: bytes });
  if (!up.ok) throw new Error(`Carousel upload failed (${up.status})`);
  return doc;
}

export async function publish(p: { platform: string; text: string; art_url?: string; doc_url?: string; doc_title?: string }): Promise<{ url: string }> {
  if (p.platform === 'LinkedIn') {
    const body: Record<string, unknown> = {
      author: await liAuthorUrn(), commentary: p.text.slice(0, 3000), visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false,
    };
    if (p.doc_url) body.content = { media: { title: (p.doc_title || 'Carousel').slice(0, 200), id: await liUploadPdf(p.doc_url) } };
    const send = () => fetch('https://api.linkedin.com/rest/posts', { method: 'POST', headers: liHeaders(), body: JSON.stringify(body) });
    let res = await send();
    // A freshly uploaded document can take a moment before LinkedIn accepts it in a post: try once more.
    if (!res.ok && p.doc_url && res.status < 500) { await new Promise((r) => setTimeout(r, 2500)); res = await send(); }
    const id = res.headers.get('x-restli-id');
    await ok(res);
    return { url: id ? `https://www.linkedin.com/feed/update/${id}` : '' };
  }
  if (p.platform === 'X') {
    const j = await ok(await fetch('https://api.x.com/2/tweets', { method: 'POST', headers: { Authorization: `Bearer ${env('X_TOKEN')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: p.text }) }));
    return { url: j.data?.id ? `https://x.com/i/web/status/${j.data.id}` : '' };
  }
  if (p.platform === 'Instagram') {
    if (!p.art_url) throw new Error('Instagram needs an image on the post');
    const base = `https://graph.facebook.com/v21.0/${env('IG_USER_ID')}`;
    const c = await ok(await fetch(`${base}/media`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image_url: p.art_url, caption: p.text, access_token: env('IG_TOKEN') }) }));
    await ok(await fetch(`${base}/media_publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creation_id: c.id, access_token: env('IG_TOKEN') }) }));
    return { url: 'https://www.instagram.com/' };
  }
  throw new Error(`${p.platform} cannot be posted by API. Post it yourself.`);
}
