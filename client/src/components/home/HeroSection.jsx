import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { CmsLink } from './CmsLink';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { cloudinaryFilm, mood } from '../../lib/media';
import { EASE, prefersReducedMotion } from '../../animations/motion';

gsap.registerPlugin(ScrollTrigger);

const SLIDES = [mood.hero, mood.udbhav, mood.bestsellers, mood.grid[0], mood.grid[2]];

/** Mixkit free-use clip: a woman choosing a dress in a clothing store. CMS mediaUrl replaces this when set. */
const PUBLIC_HERO_VIDEO = '/hero/dresses.mp4';

export function HeroSection({ section, copy, pending }) {
  const sectionRef = useRef(null);
  const mediaRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [filmReady, setFilmReady] = useState(false);
  const gallery = (section?.config?.images || []).map((img) => img.url).filter(Boolean);
  const wantsImage = section?.mediaType === 'image';
  const wantsVideo = section?.mediaType === 'video' && section?.mediaUrl && section.mediaUrl !== '/hero/hero.mp4';
  const film = wantsVideo ? cloudinaryFilm(section.mediaUrl) : { src: '', poster: '' };
  const videoUrl =
    pending || videoFailed || wantsImage
      ? ''
      : wantsVideo
        ? useOriginal
          ? section.mediaUrl
          : film.src
        : PUBLIC_HERO_VIDEO;
  const poster = film.poster || mood.hero;
  const cmsSlides = wantsImage ? [section.mediaUrl, ...gallery].filter(Boolean) : videoFailed ? gallery : [];
  const slides = cmsSlides.length ? cmsSlides : SLIDES;

  useEffect(() => {
    setVideoFailed(false);
    setUseOriginal(false);
    setFilmReady(false);
    setIndex(0);
  }, [section?.mediaUrl, section?.mediaType]);

  useEffect(() => {
    if (pending || prefersReducedMotion() || videoUrl || slides.length < 2) return undefined;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [pending, videoUrl, slides.length]);

  useEffect(() => {
    if (prefersReducedMotion() || !sectionRef.current || !mediaRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        mediaRef.current,
        { yPercent: 0, scale: 1.12 },
        {
          yPercent: 12,
          scale: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        },
      );
    }, sectionRef);
    return () => ctx.revert();
  }, [videoUrl]);

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-[100svh] items-end overflow-hidden bg-[#0b0d0c] text-[#F5F2EC]"
    >
      <div ref={mediaRef} className="absolute inset-0 will-change-transform">
        {videoUrl ? (
          <>
            <img
              src={poster}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <video
              key={videoUrl}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              poster={poster}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${filmReady ? 'opacity-100' : 'opacity-0'}`}
              aria-hidden="true"
              onCanPlay={() => setFilmReady(true)}
              onError={() => {
                if (!useOriginal && film.src && film.src !== section?.mediaUrl) {
                  setUseOriginal(true);
                  setFilmReady(false);
                  return;
                }
                setVideoFailed(true);
              }}
            >
              <source src={videoUrl} />
            </video>
          </>
        ) : pending ? (
          <img
            src={mood.hero}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <AnimatePresence mode="sync">
            <motion.img
              key={slides[index % slides.length]}
              src={slides[index % slides.length]}
              alt=""
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 0.72, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: EASE }}
              className="absolute inset-0 h-full w-full object-cover"
              fetchPriority="high"
            />
          </AnimatePresence>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/40"
          aria-hidden
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[var(--container)] px-[var(--space-header-x)] pb-16 pt-28 md:pb-24">
        <motion.img
          src="/brand/logo.png"
          alt="TheRuux"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="h-12 w-auto object-contain brightness-0 invert sm:h-16 md:h-20"
        />
        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: EASE, delay: 0.12 }}
          className="mt-1 font-[family-name:var(--font-script)] text-[clamp(1.05rem,3.4vw,2rem)] leading-[1.15] text-white/80"
        >
          {copy?.title || 'Beyond boundaries'}
        </motion.p>
        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE, delay: 0.28 }}
          className="mt-5 max-w-md text-sm text-white/70 md:text-base"
        >
          {copy?.subtitle || 'Minimal on the surface. Personality in the details.'}
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE, delay: 0.4 }}
          className="mt-10"
        >
          <CmsLink
            href={copy?.ctaHref || '/shop'}
            className="inline-flex min-h-11 items-center gap-2 border border-white/45 px-6 py-2.5 text-sm font-medium tracking-wide text-[#F5F2EC] btn-hover active:scale-[0.98]"
          >
            <span>{copy?.ctaLabel || 'Explore'}</span>

            <span
              className="inline-flex h-7 w-7 items-center justify-center border border-[#5F6F64]/40"
              aria-hidden
            >
              <ArrowRight size={16} weight="bold" />
            </span>
          </CmsLink>

        </motion.div>

        {!videoUrl && slides.length > 1 ? (
          <div className="mt-10 flex gap-2" aria-hidden>
            {slides.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => setIndex(i)}
                className={`h-1 transition-all ${i === index ? 'w-10 bg-[#F5F2EC]' : 'w-4 bg-white/35'}`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
