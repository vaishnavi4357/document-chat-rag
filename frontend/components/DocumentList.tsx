'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { DocumentSummary } from '@/lib/types';

const STATUS_STYLES: Record<DocumentSummary['status'], string> = {
  processing: 'bg-amber-100 text-amber-800',
  ready: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
};

function formatSize(bytes: string): string {
  const n = Number(bytes);
  if (Number.isNaN(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

interface DocumentListProps {
  documents: DocumentSummary[];
  onDeleted: (id: string) => void;
}

export function DocumentList({ documents, onDeleted }: DocumentListProps) {
  const { token } = useAuth();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!confirm('Delete this document? This permanently removes the file and everything learned from it.')) {
      return;
    }
    setError(null);
    setDeletingId(id);
    try {
      await apiFetch(`/api/documents/${id}`, { method: 'DELETE', token });
      onDeleted(id);
    } catch {
      setError('Could not delete this document. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  if (documents.length === 0) {
    return <p className="mt-6 text-center text-sm text-slate-500">No documents yet. Upload one to get started.</p>;
  }

  return (
    <div className="mt-6 space-y-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {documents.map((doc) => (
        <div
          key={doc.id}
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm"
        >
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-800">{doc.original_filename}</p>
            <p className="text-xs text-slate-500">
              v{doc.version} &middot; {formatSize(doc.size_bytes)}
              {doc.page_count ? ` \u00b7 ${doc.page_count} pages` : ''}
            </p>
            {doc.status === 'failed' && doc.error_message && (
              <p className="mt-1 text-xs text-red-600">{doc.error_message}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[doc.status]}`}>
              {doc.status}
            </span>
            <button
              type="button"
              onClick={() => handleDelete(doc.id)}
              disabled={deletingId === doc.id}
              className="text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
            >
              {deletingId === doc.id ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
