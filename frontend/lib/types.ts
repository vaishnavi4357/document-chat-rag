export interface DocumentSummary {
  id: string;
  title: string;
  original_filename: string;
  status: 'processing' | 'ready' | 'failed';
  error_message: string | null;
  version: number;
  page_count: number | null;
  size_bytes: string;
  created_at: string;
  updated_at: string;
}

export interface Citation {
  marker: number;
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[] | null;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}
