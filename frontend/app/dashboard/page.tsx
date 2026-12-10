'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { DocumentSummary } from '@/lib/types';
import { ProtectedPage } from '@/components/ProtectedPage';
import { DocumentUploader } from '@/components/DocumentUploader';
import { DocumentList } from '@/components/DocumentList';

const POLL_INTERVAL_MS = 3000;

function DashboardContent() {
  const { token } = useAuth();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchDocuments = useCallback(async () => {
    const data = await apiFetch<{ documents: DocumentSummary[] }>('/api/documents', { token });
    setDocuments(data.documents);
  }, [token]);

  useEffect(() => {
    fetchDocuments().finally(() => setLoading(false));
  }, [fetchDocuments]);

  // Poll while any document is still processing, so status badges update
  // without the user needing to refresh the page.
  useEffect(() => {
    const hasProcessing = documents.some((doc) => doc.status === 'processing');
    if (hasProcessing && !pollRef.current) {
      pollRef.current = setInterval(() => {
        fetchDocuments();
      }, POLL_INTERVAL_MS);
    }
    if (!hasProcessing && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [documents, fetchDocuments]);

  function handleUploaded(document: DocumentSummary) {
    setDocuments((prev) => [document, ...prev.filter((d) => d.title !== document.title)]);
  }

  function handleDeleted(id: string) {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-800">Your documents</h1>
      <p className="mt-1 text-sm text-slate-500">
        Only you can see these documents and anything answered from them.
      </p>
      <div className="mt-6">
        <DocumentUploader onUploaded={handleUploaded} />
      </div>
      {loading ? (
        <p className="mt-6 text-center text-sm text-slate-400">Loading...</p>
      ) : (
        <DocumentList documents={documents} onDeleted={handleDeleted} />
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedPage>
      <DashboardContent />
    </ProtectedPage>
  );
}
