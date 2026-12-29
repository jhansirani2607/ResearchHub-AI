import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileWarning,
  FolderOpen,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  fetchPaperStatus,
  fetchUserUploads,
  uploadPaperFiles,
} from '../../services/paperService.js';
import { getApiErrorMessage } from '../../services/api.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  InfoBanner,
} from '../../components/ui/index.js';

const MAX_FILE_SIZE_MB = 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_FILES_PER_BATCH = 10;

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getClientValidationError(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return 'Only PDF files (.pdf) are supported.';
  }
  if (file.size === 0) {
    return 'This PDF file is empty.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `Exceeds ${MAX_FILE_SIZE_MB} MB limit.`;
  }
  return null;
}

function getStatusDisplay(status) {
  switch ((status || '').toLowerCase()) {
    case 'uploading':
      return {
        label: 'Uploading',
        variant: 'brand',
        icon: Loader2,
        spin: true,
      };
    case 'processing':
      return {
        label: 'Processing',
        variant: 'accent',
        icon: Loader2,
        spin: true,
      };
    case 'completed':
      return {
        label: 'Completed',
        variant: 'success',
        icon: CheckCircle2,
        spin: false,
      };
    case 'ocr_required':
      return {
        label: 'OCR Required',
        variant: 'warning',
        icon: FileWarning,
        spin: false,
      };
    case 'failed':
      return {
        label: 'Failed',
        variant: 'danger',
        icon: AlertCircle,
        spin: false,
      };
    default:
      return {
        label: status || 'Unknown',
        variant: 'neutral',
        icon: FileText,
        spin: false,
      };
  }
}

export function UploadPapersPage() {
  const fileInputRef = useRef(null);
  const pollTimerRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error'|'warning', title, message }
  const [rejectedBatchItems, setRejectedBatchItems] = useState([]);

  const [uploads, setUploads] = useState([]);
  const [loadingUploads, setLoadingUploads] = useState(true);
  const [uploadsError, setUploadsError] = useState('');

  const loadUploads = useCallback(async () => {
    setLoadingUploads(true);
    setUploadsError('');
    try {
      const data = await fetchUserUploads(20);
      setUploads(Array.isArray(data) ? data : []);
    } catch (error) {
      setUploadsError(getApiErrorMessage(error));
    } finally {
      setLoadingUploads(false);
    }
  }, []);

  useEffect(() => {
    loadUploads();
  }, [loadUploads]);

  // Poll real backend processing status while any paper is still processing
  useEffect(() => {
    const processingIds = uploads
      .filter((item) => item.status === 'processing' && item.id)
      .map((item) => item.id);

    if (processingIds.length === 0) {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    const pollStatuses = async () => {
      try {
        const updates = await Promise.all(
          processingIds.map((id) => fetchPaperStatus(id).catch(() => null))
        );
        const updateMap = new Map(
          updates.filter(Boolean).map((item) => [item.id, item])
        );
        if (updateMap.size === 0) return;

        setUploads((prev) =>
          prev.map((item) => updateMap.get(item.id) || item)
        );
      } catch {
        // Keep polling cleanly on transient issues
      }
    };

    pollTimerRef.current = setInterval(pollStatuses, 1500);
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [uploads]);

  const addFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setFeedback(null);

    const incoming = Array.from(fileList);
    setSelectedFiles((prev) => {
      const existingKeys = new Set(
        prev.map((entry) => `${entry.file.name}-${entry.file.size}`)
      );
      const next = [...prev];

      for (const file of incoming) {
        const key = `${file.name}-${file.size}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        next.push({
          key,
          file,
          error: getClientValidationError(file),
        });
      }

      if (next.length > MAX_FILES_PER_BATCH) {
        setFeedback({
          type: 'warning',
          title: 'Batch limit applied',
          message: `You can upload up to ${MAX_FILES_PER_BATCH} PDFs at a time. Only the first ${MAX_FILES_PER_BATCH} files were kept.`,
        });
        return next.slice(0, MAX_FILES_PER_BATCH);
      }
      return next;
    });
  };

  const removeSelectedFile = (key) => {
    setSelectedFiles((prev) => prev.filter((item) => item.key !== key));
  };

  const clearSelectedFiles = () => {
    setSelectedFiles([]);
    setRejectedBatchItems([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    addFiles(event.dataTransfer?.files);
  };

  const validFiles = selectedFiles.filter((entry) => !entry.error);
  const invalidCount = selectedFiles.length - validFiles.length;

  const handleUpload = async () => {
    if (validFiles.length === 0 || uploading) return;

    setUploading(true);
    setUploadProgress(0);
    setFeedback(null);
    setRejectedBatchItems([]);

    try {
      const response = await uploadPaperFiles(
        validFiles.map((entry) => entry.file),
        (percent) => setUploadProgress(percent)
      );

      const results = Array.isArray(response?.results) ? response.results : [];
      const rejected = results.filter((item) => item.status === 'failed');
      setRejectedBatchItems(rejected);

      const accepted = response?.accepted_count || 0;
      const rejectedTotal = response?.rejected_count || 0;

      if (accepted > 0 && rejectedTotal === 0) {
        setFeedback({
          type: 'success',
          title: 'Upload received — processing started',
          message: `${accepted} PDF${accepted > 1 ? 's are' : ' is'} now being extracted, chunked, embedded, and indexed in FAISS. Live status updates appear below.`,
        });
      } else if (accepted > 0 && rejectedTotal > 0) {
        setFeedback({
          type: 'warning',
          title: 'Partial upload completed',
          message: `${accepted} file(s) accepted for processing and ${rejectedTotal} file(s) rejected during validation.`,
        });
      }

      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadUploads();
    } catch (error) {
      setFeedback({
        type: 'error',
        title: 'Upload failed',
        message: getApiErrorMessage(error),
      });
    } finally {
      setUploading(false);
    }
  };

  const processingCount = uploads.filter((u) => u.status === 'processing').length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="brand">Workspace · PDF Ingestion</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Upload Research Papers
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Upload single or multiple PDF papers. Text is extracted page by page
            with PyMuPDF, chunked, embedded on CPU, and stored in your private
            FAISS vector index.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/library">
            <Button variant="secondary" size="md" icon={FolderOpen}>
              My Library
            </Button>
          </Link>
        </div>
      </section>

      {/* Honest format & OCR info */}
      <InfoBanner title="Supported PDF requirements" variant="info">
        Maximum <strong>{MAX_FILE_SIZE_MB} MB</strong> per file (up to{' '}
        <strong>{MAX_FILES_PER_BATCH}</strong> files per batch). Text-based PDFs
        are supported. Scanned image-only PDFs with no extractable text are
        automatically flagged as <strong>OCR Required</strong> (OCR is not yet
        implemented).
      </InfoBanner>

      {/* Upload Dropzone & Queue */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Select PDF Files</CardTitle>
            <CardDescription>
              Drag and drop research papers or browse from your computer
            </CardDescription>
          </div>
          {selectedFiles.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={clearSelectedFiles}
              disabled={uploading}
            >
              Clear list
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Drag-and-drop Area */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload PDF dropzone. Press Enter or click to browse files."
            onClick={() => !uploading && fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (!uploading) fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-brand-500 bg-brand-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-brand-400 hover:bg-brand-50/30'
            } ${uploading ? 'pointer-events-none opacity-70' : ''}`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-100 bg-white text-brand-600 shadow-sm">
              <UploadCloud className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              {isDragging
                ? 'Drop your PDF files here'
                : 'Drag and drop PDF files here'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              PDF only · Up to {MAX_FILE_SIZE_MB} MB each · Multiple files supported
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Upload}
              className="mt-4"
              onClick={(event) => {
                event.stopPropagation();
                fileInputRef.current?.click();
              }}
              disabled={uploading}
            >
              Browse Files
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={(event) => addFiles(event.target.files)}
            />
          </div>

          {/* Feedback Banners */}
          {feedback && (
            <InfoBanner
              variant={feedback.type}
              title={feedback.title}
            >
              {feedback.message}
            </InfoBanner>
          )}

          {/* Rejected files inside a partial batch */}
          {rejectedBatchItems.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
              <p className="text-xs font-semibold text-rose-900">
                Rejected files ({rejectedBatchItems.length})
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-rose-700">
                {rejectedBatchItems.map((item, idx) => (
                  <li key={`${item.file_name}-${idx}`} className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>{item.file_name}:</strong> {item.error_message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Selected File List */}
          {selectedFiles.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Selected files ({selectedFiles.length})
                </p>
                {invalidCount > 0 && (
                  <span className="text-xs font-medium text-rose-600">
                    {invalidCount} invalid file(s) will be skipped
                  </span>
                )}
              </div>

              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {selectedFiles.map((entry) => (
                  <li
                    key={entry.key}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          entry.error
                            ? 'border-rose-200 bg-rose-50 text-rose-600'
                            : 'border-brand-100 bg-brand-50 text-brand-600'
                        }`}
                      >
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {entry.file.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-500">
                            {formatFileSize(entry.file.size)}
                          </span>
                          {entry.error && (
                            <span className="font-medium text-rose-600">
                              {entry.error}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeSelectedFile(entry.key)}
                      disabled={uploading}
                      aria-label={`Remove ${entry.file.name}`}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Upload Progress Bar */}
          {uploading && (
            <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/50 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-brand-900">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
                  Uploading to server...
                </span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                  role="progressbar"
                  aria-valuenow={uploadProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          )}

          {/* Upload Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              {validFiles.length > 0
                ? `${validFiles.length} valid PDF${validFiles.length > 1 ? 's' : ''} ready to upload`
                : 'Select one or more valid PDF files to enable upload.'}
            </p>
            <Button
              type="button"
              variant="primary"
              size="md"
              icon={Upload}
              loading={uploading}
              disabled={validFiles.length === 0 || uploading}
              onClick={handleUpload}
            >
              {uploading
                ? 'Uploading...'
                : `Upload${validFiles.length > 0 ? ` (${validFiles.length})` : ''}`}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Processing Status List */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Upload &amp; Processing Status</CardTitle>
            <CardDescription>
              Real status tracked in MongoDB Atlas (extract → chunk → embed → FAISS)
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {processingCount > 0 && (
              <Badge variant="accent">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                {processingCount} processing
              </Badge>
            )}
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={loadingUploads}
              onClick={loadUploads}
            >
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {uploadsError ? (
            <div className="p-5">
              <InfoBanner variant="error" title="Could not load upload status">
                {uploadsError}
              </InfoBanner>
            </div>
          ) : loadingUploads && uploads.length === 0 ? (
            <div className="space-y-3 p-5">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className="h-14 animate-pulse rounded-xl bg-slate-100"
                />
              ))}
            </div>
          ) : uploads.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No uploaded papers yet"
              description="Uploaded PDFs and their real processing statuses will appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {uploads.map((paper) => {
                const statusMeta = getStatusDisplay(paper.status);
                const StatusIcon = statusMeta.icon;
                return (
                  <li key={paper.id} className="space-y-2 px-5 py-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {paper.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="truncate">{paper.file_name}</span>
                          <span>{formatFileSize(paper.file_size)}</span>
                          {paper.page_count > 0 && (
                            <span>
                              {paper.page_count} page
                              {paper.page_count === 1 ? '' : 's'}
                            </span>
                          )}
                          {paper.chunk_count > 0 && (
                            <span>{paper.chunk_count} chunks</span>
                          )}
                          {paper.faiss_indexed && (
                            <span className="font-medium text-emerald-700">
                              FAISS indexed
                            </span>
                          )}
                          <span>{paper.uploaded_at}</span>
                        </div>
                      </div>

                      <Badge variant={statusMeta.variant} className="self-start sm:self-center">
                        <StatusIcon
                          className={`h-3 w-3 ${statusMeta.spin ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        {statusMeta.label}
                      </Badge>
                    </div>

                    {paper.status === 'ocr_required' && paper.error_message && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                        {paper.error_message}
                      </div>
                    )}

                    {paper.status === 'failed' && paper.error_message && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
                        {paper.error_message}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
