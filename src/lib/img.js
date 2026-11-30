// Сжатая версия картинки из Supabase Storage (render/image, resize=contain).
// Размеры совпадают с warmImage.js, поэтому обычно отдаются из кэша CDN.
export function img(url, width = 600, quality = 75) {
  if (!url || !url.includes('/storage/v1/object/public/')) return url;
  const base = url.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/');
  return `${base}?width=${width}&quality=${quality}&resize=contain`;
}
