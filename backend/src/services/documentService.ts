import fs from 'fs/promises';
import { pool } from '../db/pool';
import { extractPdfPages } from './textExtraction';
import { chunkPages, TextChunk } from './chunking';
import { embedDocumentChunks, toVectorLiteral } from './embeddingService';
import { HttpError } from '../utils/asyncHandler';

export interface DocumentRecord {
  id: string;
  user_id: string;
  title: string;
  original_filename: string;
  stored_path: string;
  mime_type: string;
  size_bytes: string;
  version: number;
  status: 'processing' | 'ready' | 'failed';
  error_message: string | null;
  page_count: number | null;
  created_at: Date;
  updated_at: Date;
}

function normalizeTitle(filename: string): string {
  return filename.trim().toLowerCase();
}

export async function listDocuments(userId: string): Promise<DocumentRecord[]> {
  const result = await pool.query<DocumentRecord>(
    'SELECT * FROM documents WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return result.rows;
}

export async function ingestDocument(params: {
  userId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
  storedPath: string;
}): Promise<DocumentRecord> {
  const { userId, originalFilename, mimeType, sizeBytes, buffer, storedPath } = params;
  const title = normalizeTitle(originalFilename);

  // Versioning: a second upload with the same (normalized) filename
  // supersedes the first. We remove the old version's chunks, DB row and
  // file *before* inserting the new row, so retrieval can never mix answers
  // from two versions of "the same" document and a stale version can never
  // be queried once a newer one exists.
  const existing = await pool.query<DocumentRecord>(
    'SELECT * FROM documents WHERE user_id = $1 AND title = $2',
    [userId, title]
  );
  let nextVersion = 1;
  if (existing.rows[0]) {
    nextVersion = existing.rows[0].version + 1;
    await deleteDocumentById(userId, existing.rows[0].id);
  }

  const insertResult = await pool.query<DocumentRecord>(
    `INSERT INTO documents (user_id, title, original_filename, stored_path, mime_type, size_bytes, version, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'processing')
     RETURNING *`,
    [userId, title, originalFilename, storedPath, mimeType, sizeBytes, nextVersion]
  );
  const document = insertResult.rows[0];

  // Fire-and-forget: the HTTP response returns immediately with status
  // 'processing'; the frontend polls GET /documents until it flips to
  // 'ready' or 'failed'.
  processDocument(document.id, mimeType, buffer).catch(async (err) => {
    // eslint-disable-next-line no-console
    console.error(`[documentService] processing failed for ${document.id}:`, err);
    await pool.query(
      "UPDATE documents SET status = 'failed', error_message = $2, updated_at = now() WHERE id = $1",
      [document.id, err instanceof Error ? err.message : 'Unknown error']
    );
  });

  return document;
}

async function processDocument(documentId: string, mimeType: string, buffer: Buffer): Promise<void> {
  const docResult = await pool.query<DocumentRecord>('SELECT * FROM documents WHERE id = $1', [documentId]);
  const document = docResult.rows[0];
  if (!document) return;

  let pages: { pageNumber: number; text: string }[];
  let pageCount: number;

  if (mimeType === 'application/pdf') {
    const extracted = await extractPdfPages(buffer);
    pages = extracted.pages;
    pageCount = extracted.pageCount;
  } else {
    pages = [{ pageNumber: 1, text: buffer.toString('utf-8') }];
    pageCount = 1;
  }

  const chunks: TextChunk[] = chunkPages(pages);
  if (chunks.length === 0) {
    throw new Error('No extractable text was found in this document.');
  }

  const vectors = await embedDocumentChunks(chunks.map((c) => c.content));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      await client.query(
        `INSERT INTO chunks (document_id, user_id, chunk_index, page_number, content, embedding)
         VALUES ($1, $2, $3, $4, $5, $6::vector)`,
        [documentId, document.user_id, i, chunk.pageNumber, chunk.content, toVectorLiteral(vectors[i])]
      );
    }
    await client.query(
      "UPDATE documents SET status = 'ready', page_count = $2, updated_at = now() WHERE id = $1",
      [documentId, pageCount]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getDocumentForUser(userId: string, documentId: string): Promise<DocumentRecord> {
  const result = await pool.query<DocumentRecord>(
    'SELECT * FROM documents WHERE id = $1 AND user_id = $2',
    [documentId, userId]
  );
  const document = result.rows[0];
  if (!document) throw new HttpError(404, 'Document not found');
  return document;
}

/**
 * Hard-deletes a document: DB row (chunks cascade via FK), and the file on
 * disk. "When I delete something, I expect it to be gone" -- no soft-delete
 * flag, no orphaned embeddings, no orphaned file.
 */
export async function deleteDocumentById(userId: string, documentId: string): Promise<void> {
  const result = await pool.query<DocumentRecord>(
    'SELECT * FROM documents WHERE id = $1 AND user_id = $2',
    [documentId, userId]
  );
  const document = result.rows[0];
  if (!document) throw new HttpError(404, 'Document not found');

  await pool.query('DELETE FROM documents WHERE id = $1', [document.id]);
  await fs.rm(document.stored_path, { force: true });
}
