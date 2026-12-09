import { Play } from '@phosphor-icons/react';
import { prefersReducedMotion } from '../../animations/motion';
import { instagramEmbed, isVideoMedia } from '../../lib/instagram';
import { InstagramFrame } from './InstagramFrame';

const REEL = /instagram\.com\/(reel|reels|tv)\//i;

function buildTiles(product) {
  return (product?.instagramLinks || []).flatMap((link, index) => {
    const href = link.url || '';
    const file = link.thumbUrl || '';
    const posted = instagramEmbed(href);
    if (file) {
      const video = isVideoMedia(file);
      return [{
        id: link.id || `ig-${index}`,
        href: posted?.href || '',
        thumb: file,
        video,
        reel: video || REEL.test(href),
        caption: link.caption || (video ? 'Instagram reel' : 'Instagram photo'),
      }];
    }
    if (!posted) return [];
    return [{
      id: link.id || `ig-${index}`,
      href: posted.href,
      embed: posted.embed,
      thumb: '',
      video: false,
      reel: posted.kind === 'reel',
      caption: link.caption || (posted.kind === 'reel' ? 'Instagram reel' : 'Instagram photo'),
    }];
  });
}

function MediaTile({ tile, reduced }) {
  const frame = (
    <>
      {tile.video ? (
        <video
          src={tile.thumb}
          muted
          loop
          playsInline
          autoPlay={!reduced}
          className="h-full w-full object-cover"
        />
      ) : (
        <img
          src={tile.thumb}
          alt={tile.caption}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-editorial)] group-hover:scale-[1.03]"
        />
      )}
      {tile.reel ? (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 bg-black/55 px-2 py-1 text-[10px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[#F5F2EC]">
          <Play size={12} weight="fill" />
          Reel
        </span>
      ) : null}
    </>
  );
  const className = 'group relative block aspect-[4/5] overflow-hidden bg-[var(--color-bg-muted)]';
  if (!tile.href) return <div className={className}>{frame}</div>;
  return (
    <a href={tile.href} target="_blank" rel="noreferrer" className={className}>
      {frame}
    </a>
  );
}

export function ProductInstagram({ product }) {
  const tiles = buildTiles(product);
  const reduced = prefersReducedMotion();
  if (!tiles.length) return null;

  return (
    <section className="mt-16 border-t border-[var(--color-border)] pt-12">
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
        Inspiration
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-wide">Seen on Instagram</h2>
      <p className="mt-2 max-w-xl text-sm text-[var(--color-text-muted)]">
        Photos and reels for styling. Open any frame on Instagram.
      </p>
      <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <li key={tile.id}>
            {tile.embed ? (
              <div className="mx-auto w-full max-w-[420px] overflow-hidden bg-white">
                <InstagramFrame url={tile.href} title={tile.caption} />
              </div>
            ) : (
              <MediaTile tile={tile} reduced={reduced} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
