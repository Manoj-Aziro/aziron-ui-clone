import {
  COLLECTION_SUFFIX_MIN,
  COLLECTION_SUFFIX_RANGE,
  DB_NAME,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
  DEFAULT_VECTOR_DB_PROVIDER,
  K_HUB_ACTIONS_FILES,
  KHUB_RESOURCES,
  MAX_FILE_SIZE_MB,
  STORE_NAME,
} from '@/constants';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/lib/queryUtils';
import {
  addFilesFromFolders,
  setFileValidationError,
  setIsLoading,
  setTabValue,
  toggleModal,
} from '@/redux/slices/kHubSlice';
import { logIfNotProd } from '@/utils';
import DOMPurify from 'dompurify';
import { toast } from 'sonner';
import { maxLength, minLength, object, parse, pipe, string } from 'valibot';
import { checkFileExtensionsAndSize, initDB, storeFile } from './index';
import { tabsList } from '../comp/tabs-list';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

export async function uploadFiles(formData, dbId) {
  await apiClient.post(`/api/v1/vectordb/${dbId}/upload/multiple`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
}

export function buildCollectionName(name) {
  const randomDigits = Math.floor(COLLECTION_SUFFIX_MIN + Math.random() * COLLECTION_SUFFIX_RANGE);
  const slug = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return `${slug || 'collection'}_${randomDigits}`;
}

const formSchema = object({
  name: pipe(
    string(),
    minLength(5, 'Name must be at least 5 characters long.'),
    maxLength(50, 'Name must not exceed 50 characters.')
  ),
  description: pipe(
    string(),
    minLength(5, 'Description must be at least 5 characters long.'),
    maxLength(200, 'Description must not exceed 200 characters.')
  ),
});

function sanitizeAndValidate(nameRaw, descRaw, setFormErrors) {
  const name = DOMPurify.sanitize(String(nameRaw || '')).trim();
  const description = DOMPurify.sanitize(String(descRaw || '')).trim();

  const errors = {};

  try {
    parse(formSchema, { name, description });
  } catch (err) {
    err.issues.forEach((issue) => {
      const field = issue.path?.[0]?.key || 'general';
      errors[field] = issue.message || 'Invalid input';
    });

    setFormErrors({ nameErr: errors.name, descErr: errors.description });

    return;
  }

  // Clear previous errors
  setFormErrors({ nameErr: '', descErr: '' });

  return { name, description };
}

export async function handleSubmit(e, tableData, dispatch, setFormErrors, resource) {
  e.preventDefault();
  try {
    dispatch(setIsLoading(true));
    const formData = new FormData(e.target);
    const name = formData.get('k-h-name').trim();
    const description = formData.get('k-h-description').trim();

    const sanitizedObj = sanitizeAndValidate(name, description, setFormErrors);

    if (!sanitizedObj) return;

    const db = await initDB(DB_NAME);

    const { name: sanitizedName, description: sanitizedDescription } = sanitizedObj;

    const collection = buildCollectionName(sanitizedName);

    const payload = {
      name: sanitizedName,
      description: sanitizedDescription,
      provider: DEFAULT_VECTOR_DB_PROVIDER,
      collection,
    };

    let dbId;

    if (resource && resource.id) {
      dbId = resource.id;
    } else {
      const { data } = await apiClient.post('/api/v1/vectordb', payload);

      dbId = data.data.id;
    }

    const upldFrm = new FormData();

    upldFrm.append('collection_name', collection);
    upldFrm.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
    upldFrm.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
    upldFrm.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
    upldFrm.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));

    // B6 fix: correlate IDB files to tableData entries by key (id), not by filename,
    // so two files that share a name don't shadow each other.
    const files = await db.getAll(STORE_NAME);
    const fileKeys = await db.getAllKeys(STORE_NAME);
    const tableDataIdSet = new Set(tableData.map((f) => f.id));
    for (let i = 0; i < fileKeys.length; i++) {
      if (tableDataIdSet.has(fileKeys[i])) {
        upldFrm.append('files', files[i]);
      }
    }

    // Only call upload/multiple when there are actual local files to upload.
    // Cloud-ingested files are already processed via /ingest-from-cloud.
    if (upldFrm.getAll('files').length > 0) {
      await uploadFiles(upldFrm, dbId);
    }

    toast.success('Knowledge Hub created successfully.');

    dispatch(toggleModal(false));

    queryClient.invalidateQueries({
      queryKey: [KHUB_RESOURCES],
      refetchType: 'all',
    });

    return dbId;
  } catch (error) {
    let msg = 'An unexpected error occurred.';

    logIfNotProd(msg, error.message);
  } finally {
    dispatch(setIsLoading(false));
  }
}

export async function delCollnsNdInvalQry(resourceId, collectionIds) {
  try {
    await apiClient.delete(`/api/v1/vectordb/${resourceId}/collections/batch`, {
      data: { collection_ids: collectionIds },
    });
  } catch (error) {
    logIfNotProd('Error deleting collections:', error);
    throw error;
  }
}

export async function handleInput(e, tableData, dispatch) {
  dispatch(setFileValidationError(null));
  try {
    const files = e?.target?.files || e;

    if (!files || files.length < 1) return;

    checkFileExtensionsAndSize(files, MAX_FILE_SIZE_MB);

    for (const file of files) {
      if (tableData.some((obj) => obj.name === file.name)) {
        throw new Error(`File with same name already exists: ${file.name}`);
      }
    }

    const enrichedFiles = [];

    const db = await initDB(DB_NAME);

    for (const filesArr of Array.from(files).entries()) {
      const file = filesArr[1];
      const id = await storeFile(db, file);

      enrichedFiles.push({
        id: id,
        name: file.name,
        size: file.size,
        date: file.lastModified,
        // date: new Date(file.lastModified).toLocaleDateString(),
        isChecked: false,
      });
    }

    // Dispatch only the new files — the reducer appends them to the existing tableData,
    // which avoids the stale-closure bug where a spread of captured `tableData` would
    // silently drop files added by a concurrent upload.
    dispatch(addFilesFromFolders(enrichedFiles));

    dispatch(setTabValue(tabsList[3].val));
  } catch (err) {
    dispatch(setFileValidationError(err.message));
  }
}
