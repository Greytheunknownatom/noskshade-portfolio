import { describe, it, expect } from 'vitest';
import { composeUrl, postText, ownPicture } from '../src/app/admin/(panel)/autopilot/PostButton';

describe('Post button: opens the network with your post, nothing else', () => {
  it('LinkedIn and X open their own post box with the text filled in', () => {
    expect(composeUrl('LinkedIn', 'Hi & bye')).toBe('https://www.linkedin.com/feed/?shareActive=true&text=Hi%20%26%20bye');
    expect(composeUrl('X', 'New post #1')).toBe('https://x.com/intent/post?text=New%20post%20%231');
  });
  it('the others open the network itself, and an unknown one gets no button', () => {
    expect(new URL(composeUrl('Instagram', 'x')).hostname).toBe('www.instagram.com');
    expect(new URL(composeUrl('TikTok', 'x')).hostname).toBe('www.tiktok.com');
    expect(composeUrl('Evil', 'x')).toBe('');
  });
  it('text in the post can never change where it goes', () => {
    const u = new URL(composeUrl('LinkedIn', 'https://evil.test/?a=1&shareActive=false#x'));
    expect(u.hostname).toBe('www.linkedin.com');
    expect(u.searchParams.get('shareActive')).toBe('true');
    expect(u.searchParams.get('text')).toBe('https://evil.test/?a=1&shareActive=false#x');
  });
  it('adds the link for LinkedIn and X only when missing, never for Instagram', () => {
    expect(postText('X', 'New case study', 'https://thenoskshade.netlify.app/blog/a')).toBe('New case study\n\nhttps://thenoskshade.netlify.app/blog/a');
    expect(postText('X', 'See https://thenoskshade.netlify.app/blog/a', 'https://thenoskshade.netlify.app/blog/a')).toBe('See https://thenoskshade.netlify.app/blog/a');
    expect(postText('Instagram', 'Caption', 'https://thenoskshade.netlify.app/blog/a')).toBe('Caption');
    expect(postText('LinkedIn', 'Hi', 'javascript:alert(1)')).toBe('Hi');
  });
  it('only saves pictures from your own site', () => {
    const me = 'https://thenoskshade.netlify.app';
    expect(ownPicture('https://thenoskshade.netlify.app/assets/social/nnoo-ready/slide-01.jpg', me)).toBe('/assets/social/nnoo-ready/slide-01.jpg');
    expect(ownPicture('https://evil.test/assets/x.jpg', me)).toBe('');
    expect(ownPicture('https://thenoskshade.netlify.app/admin/secret.jpg', me)).toBe('');
    expect(ownPicture('https://thenoskshade.netlify.app/assets/x.svg', me)).toBe('');
    expect(ownPicture('', me)).toBe('');
  });
});
