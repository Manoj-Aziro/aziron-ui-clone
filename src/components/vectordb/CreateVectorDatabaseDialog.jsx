import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import apiClient from '@/lib/apiClient';
import { MAX_FILE_SIZE_MB } from '@/constants';

const DEFAULT_VECTOR_DB_PROVIDER = 'qdrant';
const DEFAULT_EMBEDDING_PROVIDER = 'openai';
const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';
const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;
const COLLECTION_SUFFIX_MIN = 1_000_000_000;
const COLLECTION_SUFFIX_RANGE = 9_000_000_000;
const ALLOWED_FILE_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function buildCollectionName(name) {
  const randomDigits = Math.floor(COLLECTION_SUFFIX_MIN + Math.random() * COLLECTION_SUFFIX_RANGE);
  const slug = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return `${slug || 'collection'}_${randomDigits}`;
}

const initialFormState = {
  name: '',
  description: '',
  files: [],
};

export function CreateVectorDatabaseDialog({ open, onOpenChange, onDatabaseCreated }) {
  const [form, setForm] = useState(initialFormState);
  const [errors, setErrors] = useState({});
  const [isCreating, setIsCreating] = useState(false);
  const [pendingUploadInfo, setPendingUploadInfo] = useState(null);

  const resetState = useCallback(() => {
    setForm(initialFormState);
    setErrors({});
    setPendingUploadInfo(null);
    setIsCreating(false);
  }, []);

  useEffect(() => {
    if (!open) {
      resetState();
    }
  }, [open, resetState]);

  const handleDialogOpenChange = useCallback(
    (nextOpen) => {
      if (!nextOpen) {
        resetState();
      }
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, resetState]
  );

  const validate = useCallback((formValues) => {
    const validationErrors = {};
    if (!formValues.name.trim()) {
      validationErrors.name = 'Database name is required.';
    }
    if (!formValues.description.trim()) {
      validationErrors.description = 'Description is required.';
    }
    return validationErrors;
  }, []);

  const handleFieldChange = useCallback((field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    setErrors((previous) => ({
      ...previous,
      [field]: '',
    }));
  }, []);

  const handleFilesChange = useCallback((fileList) => {
    // 🧹 Always clear old files first when new selection happens
    setForm((prev) => ({ ...prev, files: [] }));
    setErrors((prev) => ({ ...prev, files: '' }));

    const filesArray = Array.from(fileList || []);
    const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;

    let fileError = null;
    for (const file of filesArray) {
      if (file.size > MAX_FILE_SIZE) {
        fileError = `File "${file.name}" exceeds ${MAX_FILE_SIZE_MB}MB size limit.`;
        break;
      }
      if (file.type && !ALLOWED_FILE_TYPES.has(file.type)) {
        fileError = `Invalid file type. Allowed: PDF, TXT, CSV, Excel, DOC/DOCX`;
        break;
      }
    }

    if (fileError) {
      // ❌ Show error and do NOT keep previous files
      setErrors((prev) => ({ ...prev, files: fileError }));
      return;
    }

    // ✅ Valid → Save
    setForm((prev) => ({ ...prev, files: filesArray }));
  }, []);

  const handleCreateDatabase = useCallback(async () => {
    const validationErrors = validate(form);

    // Merge with existing file error
    const allErrors = {
      ...validationErrors,
      files: errors.files || null,
    };
    if (Object.values(allErrors).some(Boolean)) {
      setErrors(allErrors);
      return; // stop submit
    }
    setIsCreating(true);
    setErrors({});
    let uploadInfo = pendingUploadInfo;

    try {
      const trimmedName = form.name.trim();
      const trimmedDescription = form.description.trim();
      const collectionName = buildCollectionName(trimmedName);
      let databaseId = pendingUploadInfo?.databaseId || '';
      let uploadCollectionName = pendingUploadInfo?.collectionName || '';
      let createdDb = null;

      if (!databaseId) {
        const createPayload = {
          name: trimmedName,
          description: trimmedDescription,
          provider: DEFAULT_VECTOR_DB_PROVIDER,
          collection: collectionName,
        };

        const response = await apiClient.post('/api/v1/vectordb', createPayload);
        createdDb = response?.data?.data;
        databaseId = createdDb?.id;

        if (!databaseId) {
          throw new Error('Unable to determine database ID from the response.');
        }

        uploadCollectionName =
          createdDb?.collection_name || createdDb?.collection || collectionName;
        uploadInfo = { databaseId, collectionName: uploadCollectionName };
        setPendingUploadInfo(uploadInfo);
      } else if (!uploadCollectionName) {
        uploadCollectionName = collectionName;
        uploadInfo = { databaseId, collectionName: uploadCollectionName };
      }
      if (form.files.length > 0) {
        await Promise.all(
          form.files.map((file) => {
            const uploadFormData = new FormData();
            uploadFormData.append('file', file);
            uploadFormData.append('collection_name', uploadCollectionName);
            uploadFormData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
            uploadFormData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
            uploadFormData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
            uploadFormData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));

            return apiClient.post(`/api/v1/vectordb/${databaseId}/upload`, uploadFormData, {
              headers: {
                'Content-Type': 'multipart/form-data',
              },
            });
          })
        );
      }

      setPendingUploadInfo(null);
      onDatabaseCreated?.({
        databaseId,
        createdDatabase: createdDb,
        collectionName: uploadCollectionName,
      });
      handleDialogOpenChange(false);
    } catch (error) {
      console.error('Failed to create vector database', error);
      const responseData = error?.response?.data;
      const fallbackMessage =
        responseData?.message ||
        responseData?.error ||
        error?.message ||
        'Unable to create database. Please try again.';
      setErrors((previous) => ({
        ...previous,
        form:
          typeof fallbackMessage === 'string'
            ? fallbackMessage
            : 'Unable to create database. Please try again.',
      }));
      if (uploadInfo?.databaseId) {
        setPendingUploadInfo(uploadInfo);
      }
    } finally {
      setIsCreating(false);
    }
  }, [form, handleDialogOpenChange, onDatabaseCreated, pendingUploadInfo, validate]);

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-lg" data-testid="create-db-dialog">
        <DialogHeader>
          <DialogTitle>Create Database</DialogTitle>
          <DialogDescription>
            Define a new vector database to attach to your workspace knowledge base.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="vector-db-name">Database Name</Label>
            <Input
              id="vector-db-name"
              placeholder="Customer Support KB"
              value={form.name}
              onChange={(event) => handleFieldChange('name', event.target.value)}
              isError={errors.name}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="vector-db-description">Description</Label>
            <Textarea
              id="vector-db-description"
              placeholder="Short summary of the knowledge stored in this database."
              value={form.description}
              onChange={(event) => handleFieldChange('description', event.target.value)}
              rows={4}
            />
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="vector-db-files">Upload Files</Label>
            <Input
              id="vector-db-files"
              type="file"
              accept=".pdf,.txt,.csv,.xls,.xlsx,.doc,.docx"
              multiple
              onChange={(event) => handleFilesChange(event.target.files)}
              isError={errors.files}
            />
            <p className="text-xs text-muted-foreground">
              Attach one or more documents (optional). Allowed: PDF, TXT, CSV, Excel, DOC/DOCX. Max
              size: {MAX_FILE_SIZE_MB ?? 5}MB.
            </p>

            {form.files.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {form.files.map((file) => (
                  <li key={file.name}>{file.name}</li>
                ))}
              </ul>
            )}
          </div>
          {errors.files && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.files}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            data-testid="create-db-cancel"
            type="button"
            variant="secondary"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            data-testid="create-db-submit"
            type="button"
            onClick={handleCreateDatabase}
            disabled={isCreating}
          >
            {isCreating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              'Create'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

CreateVectorDatabaseDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func,
  onDatabaseCreated: PropTypes.func,
};
