import type { NextConfig } from 'next';

// LEARN (lesson 2): we use the proven caching model (static pages + on-demand revalidation) because
// Netlify fully supports it today. Cache Components ('use cache') can be switched on later.
const nextConfig: NextConfig = {
  // Pages you've already opened in the admin come back instantly for 30 seconds (saving anything clears this).
  experimental: { staleTimes: { dynamic: 30 } },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600],
    // Images uploaded from the admin live in Supabase Storage.
    remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/object/public/**' }],
  },
  // Private pitch pages (/p/<code>) are for one client each: search engines are told never to list them,
  // and the code is never sent to other sites as a referrer.
  async headers() {
    return [{ source: '/p/:token*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }, { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'private, no-store' }] }];
  },
};

export default nextConfig;
