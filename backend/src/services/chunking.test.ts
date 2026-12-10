import { chunkPages } from './chunking';

describe('chunkPages', () => {
  it('keeps a short page as a single chunk tagged with its page number', () => {
    const chunks = chunkPages([{ pageNumber: 3, text: 'Short page content.' }]);
    expect(chunks).toEqual([{ pageNumber: 3, content: 'Short page content.' }]);
  });

  it('splits a long page into overlapping windows that stay on that page', () => {
    const longText = 'A'.repeat(2500);
    const chunks = chunkPages([{ pageNumber: 1, text: longText }]);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.pageNumber === 1)).toBe(true);
    // Overlap: the end of one chunk should reappear at the start of the next.
    const overlap = chunks[0].content.slice(-100);
    expect(chunks[1].content.startsWith(overlap.slice(0, 50))).toBe(true);
  });

  it('never merges text across a page boundary', () => {
    const chunks = chunkPages([
      { pageNumber: 1, text: 'Page one content.' },
      { pageNumber: 2, text: 'Page two content.' },
    ]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks[1].pageNumber).toBe(2);
  });

  it('skips blank pages', () => {
    const chunks = chunkPages([
      { pageNumber: 1, text: '   \n\n  ' },
      { pageNumber: 2, text: 'Real content.' },
    ]);

    expect(chunks).toHaveLength(1);
    expect(chunks[0].pageNumber).toBe(2);
  });
});
