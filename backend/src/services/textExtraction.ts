import pdfParse from 'pdf-parse';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

interface PdfTextItem {
  str: string;
  transform: number[];
}

interface PdfPageProxy {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
}

/**
 * Reconstructs line order from PDF.js text items by grouping items that share
 * an (approximate) y-coordinate into a line, then sorting those items by x.
 * This is a best-effort way to keep simple tables and multi-column layouts
 * readable as rows instead of one giant run-on string -- it does not
 * reconstruct real table cell structure (see README "risks" section).
 */
function reconstructLines(items: PdfTextItem[]): string {
  const lineMap = new Map<number, Array<{ x: number; str: string }>>();
  for (const item of items) {
    const y = Math.round(item.transform[5]);
    const x = item.transform[4];
    const bucket = lineMap.get(y) ?? [];
    bucket.push({ x, str: item.str });
    lineMap.set(y, bucket);
  }

  const sortedY = Array.from(lineMap.keys()).sort((a, b) => b - a);
  const lines = sortedY.map((y) =>
    (lineMap.get(y) ?? [])
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
  return lines.filter((line) => line.length > 0).join('\n');
}

export async function extractPdfPages(buffer: Buffer): Promise<{ pages: ExtractedPage[]; pageCount: number }> {
  const pages: ExtractedPage[] = [];
  let pageCounter = 0;

  async function pagerender(pageData: unknown): Promise<string> {
    pageCounter += 1;
    const page = pageData as PdfPageProxy;
    const textContent = await page.getTextContent();
    const text = reconstructLines(textContent.items);
    pages.push({ pageNumber: pageCounter, text });
    return text;
  }

  const data = await pdfParse(buffer, { pagerender });
  return { pages, pageCount: data.numpages };
}
