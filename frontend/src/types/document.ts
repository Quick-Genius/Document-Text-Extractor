export type DocumentStatus =
  | 'PENDING'
  | 'QUEUED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface JobInfo {
  id: string;
  status: string;
  retryCount?: number;
  maxRetries?: number;
  createdAt?: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  errorMessage?: string;
}

export interface ProcessedData {
  id: string;
  extractedText?: string | null;
  title?: string | null;
  category?: string | null;
  summary?: string | null;
  keywords?: string[] | null;
  metadata?: Record<string, unknown> | null;
  confidenceScore?: number | null;
  isReviewed: boolean;
  isFinalized: boolean;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  filename: string;
  originalName: string;
  fileType: string;
  fileSize: number;
  filePath: string;
  status: DocumentStatus;
  uploadedAt: string;
  updatedAt?: string | null;
  job?: JobInfo | null;
  processedData?: ProcessedData | null;
  queuePosition?: number | null;
}

export interface PaginationInfo {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface DocumentListResponse {
  documents: DocumentRecord[];
  pagination?: PaginationInfo | null;
}

export interface DashboardStats {
  active_jobs: number;
  storage_used_mb: number;
  success_rate: number;
}

export interface DocumentFilters {
  status?: string;
  search?: string;
  sort_by?: string;
  order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface WebSocketMessage {
  type: 'progress' | 'job_completed' | 'job_failed' | 'pong';
  jobId: string;
  eventType?: string;
  message?: string;
  progress?: number;
  error?: string;
  data?: {
    status?: string;
    message?: string;
    progress?: number;
    timestamp?: number;
  };
}
