'use client';

import { useState } from 'react';
import { Citation } from '@/lib/types';

export function CitationList({ citations }: { citations: Citation[] }) {
  const [expanded, setExpanded] = useState<number | null>(null);

  if (citations.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {citations.map((citation) => (
        <div key={citation.marker} className="relative">
          <button
            type="button"
            onClick={() => setExpanded(expanded === citation.marker ? null : citation.marker)}
            className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
          >
            [{citation.marker}] {citation.documentTitle}
            {citation.pageNumber ? `, p.${citation.pageNumber}` : ''}
          </button>
          {expanded === citation.marker && (
            <div className="absolute z-10 mt-1 w-72 rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-600 shadow-lg">
              {citation.snippet}
              {citation.snippet.length >= 280 ? '...' : ''}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
