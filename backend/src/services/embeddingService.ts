import { openai } from './openaiClient';
import { env } from '../config/env';

const BATCH_SIZE = 64;

/** Embeds many texts, batching requests to stay well under the API's per-request item limit. */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const response = await openai.embeddings.create({
      model: env.OPENAI_EMBEDDING_MODEL,
      input: batch,
    });
    for (const item of response.data) {
      vectors.push(item.embedding);
    }
  }
  return vectors;
}

export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  return vector;
}

/** Postgres/pgvector expects a bracketed literal like "[0.1,0.2,...]" for a vector value. */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(',')}]`;
}
