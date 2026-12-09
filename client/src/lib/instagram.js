const SHORTCODE = /instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i;
const VIDEO_FILE = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;
const REEL = /instagram\.com\/(?:reel|reels|tv)\//i;

/** Public post or reel permalink → embeddable frame. Tracking query strings are dropped. */
export function isVideoMedia(url) {
  const value = String(url || '');
  return VIDEO_FILE.test(value) || /\/video\/upload\//i.test(value);
}

export function instagramEmbed(url) {
  const raw = String(url || '');
  const match = raw.match(SHORTCODE);
  if (!match) return null;
  const code = match[1];
  const reel = REEL.test(raw);
  const path = reel ? 'reel' : 'p';
  return {
    kind: reel ? 'reel' : 'post',
    href: `https://www.instagram.com/${path}/${code}/`,
    embed: `https://www.instagram.com/${path}/${code}/embed`,
  };
}
