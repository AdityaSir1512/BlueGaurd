import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, Request, Response } from 'express';
import multer from 'multer';
import { getR2Config, getUploadStorageMode, uploadImageToR2 } from '../services/r2Storage';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const localStorage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, UPLOADS_DIR),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  }
});

const storage = getUploadStorageMode() === 'r2'
  ? multer.memoryStorage()
  : localStorage;

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    callback(null, allowedTypes.includes(file.mimetype));
  }
});

const router = Router();

router.post('/', (req: Request, res: Response) => {
  upload.single('image')(req, res, async (error) => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller' : error.message });
    }
    if (error) return res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are accepted' });
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'An image file is required' });

    try {
      const r2Config = getR2Config();
      if (r2Config) {
        const imageUrl = await uploadImageToR2(file, r2Config);
        return res.status(201).json({
          imageUrl,
          originalName: file.originalname,
          contentType: file.mimetype,
          size: file.size,
          storage: 'cloudflare-r2'
        });
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ error: 'Production image storage is not configured' });
      }

      return res.status(201).json({
        imageUrl: `/uploads/${file.filename}`,
        originalName: file.originalname,
        contentType: file.mimetype,
        size: file.size,
        storage: 'local-development'
      });
    } catch (storageError) {
      console.error('Image storage error:', storageError);
      return res.status(503).json({ error: 'Image storage is unavailable. Try again later.' });
    }
  });
});

export default router;
