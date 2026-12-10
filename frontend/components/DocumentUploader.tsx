'use client';

import { useRef, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { DocumentSummary } from '@/lib/types';

interface DocumentUploaderProps {
  onUploaded: (document: DocumentSummary) => void;
}

const ACCEPTED_TYPES = ['application/pdf', 'text/plain'];

export function DocumentUploader({ onUploaded }: DocumentUploaderProps) {
  const { token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Only PDF and plain-text (.txt) files are supported.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const data = await apiFetch<{ document: DocumentSummary }>('/api/documents', {
        method: 'POST',
        formData,
        token,
      });
      onUploaded(data.document);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <input
        ref={fileInputRef}
        id="file-upload"
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        className="hidden"
        onChange={handleFileChange}
        disabled={uploading}
      />
      <label
        htmlFor="file-upload"
        className="inline-block cursor-pointer rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
      >
        {uploading ? 'Uploading...' : 'Upload a document'}
      </label>
      <p className="mt-2 text-xs text-slate-500">PDF or .txt. Re-uploading a file with the same name replaces the old version.</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
