declare module 'pdf-parse' {
  interface PdfParseResult {
    numpages: number;
    numrender: number;
    info: Record<string, unknown>;
    metadata: unknown;
    text: string;
    version: string;
  }

  interface PdfParseOptions {
    pagerender?: (pageData: unknown) => Promise<string>;
    max?: number;
  }

  function pdfParse(data: Buffer, options?: PdfParseOptions): Promise<PdfParseResult>;
  export = pdfParse;
}
