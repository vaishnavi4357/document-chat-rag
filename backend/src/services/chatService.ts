import { pool } from '../db/pool';
import { openai } from './openaiClient';
import { embedText, toVectorLiteral } from './embeddingService';
import { env } from '../config/env';
import { HttpError } from '../utils/asyncHandler';

const TOP_K = 8;

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  content: string;
  distance: number;
}

export interface Citation {
  marker: number;
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  snippet: string;
}

export interface ChatResult {
  conversationId: string;
  answer: string;
  citations: Citation[];
}

async function retrieveChunks(userId: string, question: string): Promise<RetrievedChunk[]> {
  const queryVector = await embedText(question);
  const result = await pool.query<{
    id: string;
    content: string;
    page_number: number | null;
    document_id: string;
    title: string;
    distance: number;
  }>(
    `SELECT c.id, c.content, c.page_number, c.document_id, d.title, (c.embedding <=> $2::vector) AS distance
     FROM chunks c
     JOIN documents d ON d.id = c.document_id
     WHERE c.user_id = $1 AND d.status = 'ready'
     ORDER BY c.embedding <=> $2::vector ASC
     LIMIT $3`,
    [userId, toVectorLiteral(queryVector), TOP_K]
  );

  return result.rows.map((row) => ({
    chunkId: row.id,
    documentId: row.document_id,
    documentTitle: row.title,
    pageNumber: row.page_number,
    content: row.content,
    distance: row.distance,
  }));
}

function buildSystemPrompt(): string {
  return [
    'You are a document question-answering assistant.',
    'Answer ONLY using the numbered SOURCE excerpts provided below the question. Do not use outside knowledge.',
    'Every factual claim must end with a citation marker like [1] or [2] referencing the source it came from.',
    "If the sources do not contain enough information to answer confidently, say clearly that you don't know, instead of guessing. A wrong answer is worse than no answer.",
    'Be concise and direct.',
  ].join(' ');
}

function buildContextBlock(chunks: RetrievedChunk[]): string {
  return chunks
    .map((chunk, i) => {
      const pageLabel = chunk.pageNumber ? `, page ${chunk.pageNumber}` : '';
      return `[${i + 1}] (${chunk.documentTitle}${pageLabel}):\n${chunk.content}`;
    })
    .join('\n\n');
}

export function extractUsedMarkers(answer: string): Set<number> {
  const markers = new Set<number>();
  const matches = answer.matchAll(/\[(\d+)\]/g);
  for (const match of matches) {
    markers.add(Number(match[1]));
  }
  return markers;
}

async function getOrCreateConversation(userId: string, conversationId: string | undefined, firstMessage: string): Promise<string> {
  if (conversationId) {
    const existing = await pool.query('SELECT id FROM conversations WHERE id = $1 AND user_id = $2', [
      conversationId,
      userId,
    ]);
    if (existing.rows[0]) return conversationId;
    throw new HttpError(404, 'Conversation not found');
  }

  const title = firstMessage.slice(0, 60);
  const created = await pool.query<{ id: string }>(
    'INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING id',
    [userId, title]
  );
  return created.rows[0].id;
}

export async function answerQuestion(userId: string, conversationId: string | undefined, question: string): Promise<ChatResult> {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new HttpError(400, 'Question must not be empty');
  }

  const resolvedConversationId = await getOrCreateConversation(userId, conversationId, trimmed);

  await pool.query(
    'INSERT INTO messages (conversation_id, user_id, role, content) VALUES ($1, $2, $3, $4)',
    [resolvedConversationId, userId, 'user', trimmed]
  );

  const chunks = await retrieveChunks(userId, trimmed);

  if (chunks.length === 0) {
    const fallback =
      "I don't have any processed documents to search yet. Upload a document and wait for it to finish processing, then ask again.";
    await pool.query(
      'INSERT INTO messages (conversation_id, user_id, role, content, citations) VALUES ($1, $2, $3, $4, $5)',
      [resolvedConversationId, userId, 'assistant', fallback, JSON.stringify([])]
    );
    return { conversationId: resolvedConversationId, answer: fallback, citations: [] };
  }

  const contextBlock = buildContextBlock(chunks);
  const completion = await openai.chat.completions.create({
    model: env.OPENAI_CHAT_MODEL,
    temperature: 0,
    messages: [
      { role: 'system', content: buildSystemPrompt() },
      {
        role: 'user',
        content: `SOURCES:\n${contextBlock}\n\nQUESTION: ${trimmed}`,
      },
    ],
  });

  const answer = completion.choices[0]?.message?.content?.trim() ?? "I couldn't generate an answer.";
  const usedMarkers = extractUsedMarkers(answer);

  const citations: Citation[] = chunks
    .map((chunk, i) => ({
      marker: i + 1,
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      pageNumber: chunk.pageNumber,
      snippet: chunk.content.slice(0, 280),
    }))
    .filter((citation) => usedMarkers.has(citation.marker));

  await pool.query(
    'INSERT INTO messages (conversation_id, user_id, role, content, citations) VALUES ($1, $2, $3, $4, $5)',
    [resolvedConversationId, userId, 'assistant', answer, JSON.stringify(citations)]
  );
  await pool.query('UPDATE conversations SET updated_at = now() WHERE id = $1', [resolvedConversationId]);

  return { conversationId: resolvedConversationId, answer, citations };
}

export async function listConversations(userId: string) {
  const result = await pool.query(
    'SELECT id, title, created_at, updated_at FROM conversations WHERE user_id = $1 ORDER BY updated_at DESC',
    [userId]
  );
  return result.rows;
}

export async function getConversationMessages(userId: string, conversationId: string) {
  const conversation = await pool.query('SELECT id FROM conversations WHERE id = $1 AND user_id = $2', [
    conversationId,
    userId,
  ]);
  if (!conversation.rows[0]) {
    throw new HttpError(404, 'Conversation not found');
  }
  const result = await pool.query(
    'SELECT id, role, content, citations, created_at FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
    [conversationId]
  );
  return result.rows;
}
