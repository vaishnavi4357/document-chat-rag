export interface TextChunk {
  pageNumber: number | null;
  content: string;
}

const CHUNK_SIZE = 1000; // characters
const CHUNK_OVERLAP = 150; // characters

/**
 * Splits each page's text into overlapping fixed-size windows. Chunks never
 * cross a page boundary, which keeps the page-number citation attached to a
 * chunk accurate (a requirement from "I need to see where each answer came
 * from").
 */
export function chunkPages(pages: { pageNumber: number; text: string }[]): TextChunk[] {
  const chunks: TextChunk[] = [];

  for (const page of pages) {
    const normalized = page.text.replace(/\n{3,}/g, '\n\n').trim();
    if (!normalized) continue;

    if (normalized.length <= CHUNK_SIZE) {
      chunks.push({ pageNumber: page.pageNumber, content: normalized });
      continue;
    }

    let start = 0;
    while (start < normalized.length) {
      const end = Math.min(start + CHUNK_SIZE, normalized.length);
      const slice = normalized.slice(start, end).trim();
      if (slice) {
        chunks.push({ pageNumber: page.pageNumber, content: slice });
      }
      if (end === normalized.length) break;
      start = end - CHUNK_OVERLAP;
    }
  }

  return chunks;
}
