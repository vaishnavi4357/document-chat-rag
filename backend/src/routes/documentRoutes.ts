import fs from 'fs/promises';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../utils/asyncHandler';
import { deleteDocumentById, getDocumentForUser, ingestDocument, listDocuments } from '../services/documentService';

const router = Router();

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'text/plain']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new HttpError(400, 'Only PDF and plain-text (.txt) files are supported'));
      return;
    }
    cb(null, true);
  },
});

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const documents = await listDocuments(req.user!.sub);
    res.json({ documents });
  })
);

router.post(
  '/',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new HttpError(400, 'No file was uploaded (expected multipart field "file")');
    }

    const userId = req.user!.sub;
    const userDir = path.join(env.UPLOAD_DIR, userId);
    await fs.mkdir(userDir, { recursive: true });
    const storedPath = path.join(userDir, `${uuidv4()}${path.extname(req.file.originalname)}`);
    await fs.writeFile(storedPath, req.file.buffer);

    const document = await ingestDocument({
      userId,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      buffer: req.file.buffer,
      storedPath,
    });

    res.status(201).json({ document });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const document = await getDocumentForUser(req.user!.sub, req.params.id);
    res.json({ document });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await deleteDocumentById(req.user!.sub, req.params.id);
    res.status(204).send();
  })
);

export default router;
