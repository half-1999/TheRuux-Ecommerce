/** Smaller Cloudinary film, plus a still from the first frame so the hero is not black while it buffers. */
export function cloudinaryFilm(url) {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return { src: url || '', poster: '' };
  }
  const raw = url.replace(/\/upload\/(?:(?!v\d)[^/]+\/)*/, '/upload/');
  const withTransform = (transform) => raw.replace('/upload/', `/upload/${transform}/`);
  return {
    src: withTransform('q_auto,w_1600,c_limit'),
    poster: withTransform('so_0,f_jpg,q_auto,w_1600,c_limit').replace(
      /\.(mp4|webm|mov|m4v)(\?.*)?$/i,
      '.jpg',
    ),
  };
}

export const formatInr = (value) => {
  const n = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(n)) return value;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
};
