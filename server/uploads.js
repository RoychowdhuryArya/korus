import multer from 'multer';
import { unlinkSync, writeFileSync } from 'node:fs';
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

export function removeImages(uploadDir, urls) {
  for (const url of urls)
    if (url.startsWith('/uploads/'))
      try {
        unlinkSync(join(uploadDir, url.slice(9)));
      } catch {}
}

/** Writes the files, runs `commit(urls)`, and removes the new files if anything fails. */
export function storeImages(uploadDir, files, commit) {
  const urls = [];
  try {
    for (const file of files) {
      const name = `${randomBytes(20).toString('hex')}.${imageType(file.buffer)}`;
      urls.push('/uploads/' + name);
      writeFileSync(join(uploadDir, name), file.buffer);
    }
    return commit(urls);
  } catch (error) {
    removeImages(uploadDir, urls);
    throw error;
  }
}
