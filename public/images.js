const MAX_SIDE = 1600;
const MAX_BYTES = 800 * 1024; // Five photos must fit in one 4.5 MB request on Vercel.

/** Returns a JPEG copy small enough to upload, or the original if it is small already. */
export async function shrink(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    const message = `${file.name} could not be opened as an image`;
    throw Object.assign(new Error('Please check the fields'), { fields: { images: message } });
  }
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_BYTES) return file;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  for (let quality = 0.85; ; quality = Math.max(0.5, quality - 0.1), scale *= 0.85) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob.size <= MAX_BYTES)
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  }
}
