import { genAI } from './geminiClient';
import { env } from '../config/env';

const BATCH_SIZE = 16;

type TaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/**
 * Embeds many texts with Gemini's `gemini-embedding-001`, batching requests
 * to stay comfortably under free-tier rate limits. `taskType` matters: Gemini
 * embeds a search query and the documents it will be matched against
 * differently (asymmetric retrieval), so chunk ingestion and question
 * embedding must use the matching task type to stay comparable via cosine
 * distance.
 */
async function embedBatch(texts: string[], taskType: TaskType): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const response = await genAI.models.embedContent({
      model: env.GEMINI_EMBEDDING_MODEL,
      contents: batch,
      config: {
        taskType,
        outputDimensionality: env.GEMINI_EMBEDDING_DIMENSIONS,
      },
    });
    for (const embedding of response.embeddings ?? []) {
      vectors.push(embedding.values ?? []);
    }
  }
  return vectors;
}

/** Embeds document chunks at ingestion time. */
export async function embedDocumentChunks(texts: string[]): Promise<number[][]> {
  return embedBatch(texts, 'RETRIEVAL_DOCUMENT');
}

/** Embeds a user's question at query time. */
export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedBatch([text], 'RETRIEVAL_QUERY');
  return vector;
}

/** Postgres/pgvector expects a bracketed literal like "[0.1,0.2,...]" for a vector value. */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(',')}]`;
}
