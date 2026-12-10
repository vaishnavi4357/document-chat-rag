import { extractUsedMarkers } from './chatService';

describe('extractUsedMarkers', () => {
  it('extracts unique citation markers from an answer', () => {
    const markers = extractUsedMarkers('The policy renews yearly [1]. Payment is due monthly [2][1].');
    expect(markers).toEqual(new Set([1, 2]));
  });

  it('returns an empty set when the answer has no citations', () => {
    const markers = extractUsedMarkers("I don't know based on the provided documents.");
    expect(markers.size).toBe(0);
  });
});
