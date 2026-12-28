import multer from 'multer';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export function imageType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
    return 'webp';
  return null;
}

const messages = {
  LIMIT_FILE_SIZE: 'Each image must be 5 MB or smaller',
  LIMIT_FILE_COUNT: 'Upload at most 5 images',
  LIMIT_UNEXPECTED_FILE: 'Upload at most 5 images',
  LIMIT_FIELD_VALUE: 'One of the text fields is too long',
};
const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 30, fieldSize: 64 * 1024 },
}).array('images', 5);

export const receiveImages = (req, res, next) =>
  parse(req, res, (err) => {
    if (!err) return next();
    const message = messages[err.code] || 'The upload could not be read';
    res.status(400).json({ error: message, fields: { images: message } });
  });

/** Stores photos on this computer's disk, served from /uploads. */
export function diskStorage(dir) {
  mkdirSync(dir, { recursive: true });
  return {
    async put(name, buffer) {
      writeFileSync(join(dir, name), buffer);
      return '/uploads/' + name;
    },
    async remove(urls) {
      for (const url of urls)
        if (url.startsWith('/uploads/'))
          try {
            unlinkSync(join(dir, url.slice(9)));
          } catch {}
    },
  };
}

/** Stores photos in a public Vercel Blob store. */
export function blobStorage(load = () => import('@vercel/blob')) {
  return {
    async put(name, buffer, type) {
      const { put } = await load();
      const contentType = type === 'jpg' ? 'image/jpeg' : `image/${type}`;
      return (await put(`uploads/${name}`, buffer, { access: 'public', contentType })).url;
    },
    async remove(urls) {
      const stored = urls.filter((url) => url.startsWith('https://'));
      if (!stored.length) return;
      try {
        const { del } = await load();
        await del(stored);
      } catch (error) {
        console.error('Could not delete photos:', error.message);
      }
    },
  };
}

/** Stores the files, runs `commit(urls)`, and removes the new files if anything fails. */
export async function storeImages(storage, files, commit) {
  const urls = [];
  try {
    for (const file of files) {
      const type = imageType(file.buffer);
      const name = `${randomBytes(20).toString('hex')}.${type}`;
      urls.push(await storage.put(name, file.buffer, type));
    }
    return await commit(urls);
  } catch (error) {
    await storage.remove(urls);
    throw error;
  }
}
