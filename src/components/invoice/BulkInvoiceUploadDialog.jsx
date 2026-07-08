import { useRef, useState, useCallback, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import PropTypes from 'prop-types';
import { Upload, FileText, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { toast } from 'sonner';

import { bulkUploadInvoices } from '@/redux/slices/invoiceSlice';
import * as invoiceApi from '@/services/invoiceApiService';
import { validateFile } from '@/utils';
import { downloadBlob } from '@/utils/download-util';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { isArAdmin } from '@/hooks/use-auth';
import DropZone from '@/components/drop-zone';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const POLL_INTERVAL_MS = 3000;
const CSV_MIME_TYPES = ['text/csv', 'application/csv', 'application/vnd.ms-excel'];
const AR_ADMIN_ONLY_UPLOAD_MESSAGE = 'Only AR Admin can bulk upload invoices.';
const CSV_TEMPLATE_HEADERS = [
  'Invoice Number',
  'Customer',
  'Project',
  'Month',
  'Year',
  'Invoice Date',
  'Invoiced Until',
  'No. of Resources',
  'PO Number',
  'Notes',
  'Currency',
  'Gross Revenue',
  'Reimbursement',
].join(',');

/** Parse the error endpoint payload into structured rows or a fallback message */
async function parseErrorPayload(blob) {
  const text = (await blob.text()).replaceAll('\r\n', '\n').trim();
  if (!text) return { rows: [], message: '' };

  const lines = text.split('\n').filter(Boolean);
  const header = lines[0]?.toLowerCase() ?? '';
  const looksLikeCsv =
    lines.length >= 2 &&
    header.includes('row') &&
    header.includes('invoice') &&
    header.includes('error');

  if (!looksLikeCsv) {
    try {
      return { rows: [], message: getErrorMessage(JSON.parse(text), text) };
    } catch {
      return { rows: [], message: text };
    }
  }

  // Detect whether the CSV has the "Status" column (6-column format) or the legacy 5-column format
  const hasStatusCol = header.includes('status');

  return {
    rows: lines.slice(1).map((line) => {
      // Split on comma but respect quoted fields
      const cols = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      const clean = (s) => (s ?? '').replace(/^"|"$/g, '').trim();
      if (hasStatusCol) {
        return {
          row: clean(cols[0]),
          invoiceNumber: clean(cols[1]),
          customer: clean(cols[2]),
          project: clean(cols[3]),
          status: clean(cols[4]), // 'failed' | 'skipped'
          errors: clean(cols[5]),
        };
      }
      return {
        row: clean(cols[0]),
        invoiceNumber: clean(cols[1]),
        customer: clean(cols[2]),
        project: clean(cols[3]),
        status: 'failed',
        errors: clean(cols[4]),
      };
    }),
    message: '',
  };
}

export function BulkInvoiceUploadDialog({ open, onOpenChange, onSuccess }) {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const userIsArAdmin = isArAdmin(user);
  const fileInputRef = useRef(null);
  const pollRef = useRef(null);

  const [phase, setPhase] = useState('idle'); // 'idle' | 'uploading' | 'processing' | 'done'
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [jobStatus, setJobStatus] = useState(null);
  const [errorRows, setErrorRows] = useState([]); // parsed rows for the error table

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const resetState = useCallback(() => {
    stopPolling();
    setPhase('idle');
    setFile(null);
    setFileError(null);
    setUploadError(null);
    setJobStatus(null);
    setErrorRows([]);
  }, [stopPolling]);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const handleOpenChange = useCallback(
    (isOpen) => {
      if (isOpen && !userIsArAdmin) {
        toast.error(AR_ADMIN_ONLY_UPLOAD_MESSAGE);
        onOpenChange(false);
        return;
      }
      if (!isOpen) resetState();
      onOpenChange(isOpen);
    },
    [onOpenChange, resetState, userIsArAdmin]
  );

  const validateCsvFile = useCallback((f) => {
    const isCsv = CSV_MIME_TYPES.includes(f.type) || f.name.toLowerCase().endsWith('.csv');
    if (!isCsv) return 'Only CSV files are supported.';
    const sizeError = validateFile(f, {
      maxSizeMB: 5,
      allowedMimeTypes: CSV_MIME_TYPES,
      acceptedExtensions: '.csv',
    });
    return sizeError ?? null;
  }, []);

  const handleFileSelect = useCallback(
    (f) => {
      const error = validateCsvFile(f);
      if (error) {
        setFileError(error);
        setFile(null);
        return;
      }
      setFileError(null);
      setUploadError(null);
      setFile(f);
    },
    [validateCsvFile]
  );

  const handleDrop = useCallback(
    (files) => {
      if (files.length > 0) handleFileSelect(files[0]);
    },
    [handleFileSelect]
  );

  const handleInputChange = useCallback(
    (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) handleFileSelect(f);
    },
    [handleFileSelect]
  );

  const loadErrorDetails = useCallback(async (jobId) => {
    try {
      const blob = await invoiceApi.getBulkUploadErrors(jobId);
      const { rows, message } = await parseErrorPayload(blob);
      setErrorRows(rows);
      if (message) {
        setUploadError(message);
      }
      return rows.length > 0 || Boolean(message);
    } catch {
      // Non-critical: we still fall back to status.error_message or the generic message
      return false;
    }
  }, []);

  const startPolling = useCallback(
    (jobId) => {
      const scheduleNext = () => {
        pollRef.current = setTimeout(async () => {
          try {
            const status = await invoiceApi.getBulkUploadStatus(jobId);
            setJobStatus(status);

            if (status.status === 'completed' || status.status === 'failed') {
              stopPolling();
              setPhase('done');

              const hasSkipped = (status.progress?.skipped ?? 0) > 0;
              if (status.status === 'completed' && !status.has_errors && !hasSkipped) {
                toast.success(
                  `Bulk upload complete — ${status.created_invoice_count} invoice(s) created.`
                );
                onSuccess?.();
              } else {
                const hasErrorDetails = await loadErrorDetails(jobId);
                if (!hasErrorDetails && status.error_message?.trim()) {
                  setUploadError(status.error_message.trim());
                }
                if (status.status === 'completed' && !status.has_errors && hasSkipped) {
                  onSuccess?.();
                }
              }
            } else {
              scheduleNext();
            }
          } catch (err) {
            stopPolling();
            setUploadError(getErrorMessage(err, 'Failed to fetch job status.'));
            setPhase('done');
          }
        }, POLL_INTERVAL_MS);
      };
      scheduleNext();
    },
    [stopPolling, onSuccess, loadErrorDetails]
  );

  const handleUpload = useCallback(async () => {
    if (!userIsArAdmin) {
      toast.error(AR_ADMIN_ONLY_UPLOAD_MESSAGE);
      return;
    }

    if (!file) return;
    setUploadError(null);
    setPhase('uploading');

    try {
      const result = await dispatch(bulkUploadInvoices(file)).unwrap();
      setPhase('processing');
      startPolling(result.job_id);
    } catch (err) {
      setPhase('idle');
      const msg = err?.message || getErrorMessage(err, 'Upload failed.');
      setUploadError(err?.active_job_id ? `${msg} (Active job: ${err.active_job_id})` : msg);
    }
  }, [file, dispatch, startPolling, userIsArAdmin]);

  const handleDownloadTemplate = useCallback(() => {
    const blob = new Blob([CSV_TEMPLATE_HEADERS + '\n'], { type: 'text/csv' });
    downloadBlob(blob, 'invoice-bulk-upload-template.csv');
  }, []);

  const isProcessing = phase === 'uploading' || phase === 'processing';
  const isDone = phase === 'done';
  const progress = jobStatus?.progress;
  const hasErrors = jobStatus?.has_errors;
  const createdCount = progress?.succeeded ?? jobStatus?.created_invoice_count ?? 0;
  const failedRows = errorRows.filter((r) => r.status !== 'skipped');
  const skippedRows = errorRows.filter((r) => r.status === 'skipped');
  const showDetailedErrors = isDone && (hasErrors || failedRows.length > 0);
  const isSystemFailure = isDone && jobStatus?.status === 'failed' && !showDetailedErrors;

  // Wider dialog when showing error table
  const dialogWidth =
    showDetailedErrors && failedRows.length > 0 ? 'sm:max-w-3xl' : 'sm:max-w-[500px]';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={dialogWidth}>
        <DialogHeader className="border-b pb-3">
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Bulk Invoice Upload
          </DialogTitle>
        </DialogHeader>

        <div className="px-1 py-4 space-y-4">
          {/* ---- IDLE / FILE SELECT ---- */}
          {phase === 'idle' && (
            <>
              <DropZone
                onDrop={handleDrop}
                className="rounded-lg border-2 border-dashed border-border hover:border-primary/50 transition-colors cursor-pointer"
              >
                <div
                  className="flex flex-col items-center gap-3 py-8 px-6 text-center"
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  <div className="rounded-full bg-muted p-3">
                    <Upload className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      Drop your CSV here or{' '}
                      <span className="text-primary underline-offset-2 hover:underline">
                        browse
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">CSV files only, max 5 MB</p>
                  </div>
                </div>
              </DropZone>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={handleInputChange}
              />

              {file && (
                <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
                  <FileText className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                  <span className="flex-1 text-sm truncate">{file.name}</span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {(file.size / 1024).toFixed(1)} KB
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5"
                    onClick={() => setFile(null)}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              )}

              {fileError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{fileError}</AlertDescription>
                </Alert>
              )}

              {uploadError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{uploadError}</AlertDescription>
                </Alert>
              )}

              <p className="text-xs text-muted-foreground">
                Need the format?{' '}
                <button
                  type="button"
                  className="text-primary underline-offset-2 hover:underline"
                  onClick={handleDownloadTemplate}
                >
                  Download CSV template
                </button>
              </p>
            </>
          )}

          {/* ---- PROCESSING ---- */}
          {isProcessing && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-md border bg-muted/50 px-3 py-2">
                <FileText className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                <span className="flex-1 text-sm truncate">{file?.name}</span>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {phase === 'uploading' ? 'Uploading…' : 'Processing invoices…'}
                  </span>
                  <span className="font-medium">{progress?.percent ?? 0}%</span>
                </div>
                <Progress value={progress?.percent ?? 0} className="h-2" />
              </div>

              {progress && (
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-md border py-2">
                    <p className="font-semibold">{progress.total}</p>
                    <p className="text-xs text-muted-foreground">Total</p>
                  </div>
                  <div className="rounded-md border py-2">
                    <p className="font-semibold text-emerald-600">{progress.succeeded}</p>
                    <p className="text-xs text-muted-foreground">Succeeded</p>
                  </div>
                  <div className="rounded-md border py-2">
                    <p className="font-semibold text-destructive">{progress.failed}</p>
                    <p className="text-xs text-muted-foreground">Failed</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ---- DONE ---- */}
          {isDone && (
            <div className="space-y-4">
              {showDetailedErrors ? (
                <>
                  {/* Summary bar */}
                  <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3">
                    <AlertCircle className="h-5 w-5 flex-shrink-0 text-destructive" />
                    <div className="flex-1 text-sm text-foreground">
                      <span className="font-medium">Completed with errors — </span>
                      <span className="text-muted-foreground">
                        {createdCount} created, {progress?.failed ?? failedRows.length} failed
                        {skippedRows.length > 0 && `, ${skippedRows.length} skipped`}
                      </span>
                    </div>
                  </div>

                  {/* Skipped invoices warning */}
                  {skippedRows.length > 0 && (
                    <div className="flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-500" />
                      <span>
                        <span className="font-medium">
                          {skippedRows.length} invoice(s) already exist
                        </span>{' '}
                        and were skipped:{' '}
                        {skippedRows
                          .map((r) => r.invoiceNumber)
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                  )}

                  {uploadError && failedRows.length === 0 && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{uploadError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Failed rows table */}
                  {failedRows.length > 0 && (
                    <div className="rounded-md border overflow-hidden">
                      <div className="max-h-72 overflow-y-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-16">Row</TableHead>
                              <TableHead>Invoice #</TableHead>
                              <TableHead>Customer</TableHead>
                              <TableHead>Project</TableHead>
                              <TableHead>Error Details</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {failedRows.map((row, i) => (
                              <TableRow key={i}>
                                <TableCell className="text-muted-foreground">{row.row}</TableCell>
                                <TableCell>
                                  {row.invoiceNumber || (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {row.customer || <span className="text-muted-foreground">—</span>}
                                </TableCell>
                                <TableCell>
                                  {row.project || <span className="text-muted-foreground">—</span>}
                                </TableCell>
                                <TableCell className="text-destructive text-xs">
                                  {row.errors.split(';').map((e, j) => (
                                    <span key={j} className="block">
                                      • {e.trim()}
                                    </span>
                                  ))}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}
                </>
              ) : isSystemFailure ? (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <AlertCircle className="h-10 w-10 text-destructive" />
                  <div>
                    <p className="font-medium">Upload failed</p>
                    <p className="text-sm text-muted-foreground">
                      {uploadError || 'A system error occurred. Please try again.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600" />
                  <div>
                    <p className="font-medium">Upload successful</p>
                    <p className="text-sm text-muted-foreground">
                      {createdCount} invoice(s) created successfully
                    </p>
                  </div>
                  {skippedRows.length > 0 && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 text-left w-full">
                      <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-500" />
                      <span>
                        <span className="font-medium">
                          {skippedRows.length} invoice(s) already exist
                        </span>{' '}
                        and were skipped:{' '}
                        {skippedRows
                          .map((r) => r.invoiceNumber)
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-3 gap-2">
          {phase === 'idle' && (
            <>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpload} disabled={!file || !userIsArAdmin}>
                <Upload className="h-4 w-4 mr-2" />
                Upload
              </Button>
            </>
          )}

          {isProcessing && (
            <Button variant="outline" disabled>
              Processing…
            </Button>
          )}

          {isDone && (
            <>
              {(isSystemFailure || showDetailedErrors) && (
                <Button variant="outline" onClick={resetState}>
                  Try Again
                </Button>
              )}
              <Button onClick={() => handleOpenChange(false)}>
                {showDetailedErrors && !isSystemFailure ? 'Close' : 'Done'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

BulkInvoiceUploadDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onSuccess: PropTypes.func,
};
