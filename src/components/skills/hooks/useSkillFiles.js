import { useCallback, useMemo, useState } from 'react';

import { DEFAULT_SKILL_FILE } from '@/components/skills/constants';
import {
  buildSkillFileTree,
  collectFoldersFromFiles,
  createFileEntry,
  deleteTreePath,
  renameTreePath,
} from '@/components/skills/utils/skillFileTree';
import { normalizeTreePath } from '@/components/skills/utils/skillPaths';

const normalizeFiles = (files = []) =>
  files
    .map((file) => ({
      path: normalizeTreePath(file.path),
      content: String(file.content ?? ''),
      is_executable: Boolean(file.is_executable),
    }))
    .filter((file) => file.path);

const getInitialActivePath = (files = []) =>
  files.some((file) => file.path === DEFAULT_SKILL_FILE)
    ? DEFAULT_SKILL_FILE
    : files[0]?.path || DEFAULT_SKILL_FILE;

const pathStartsWith = (path, folderPath) =>
  path === folderPath || path.startsWith(`${folderPath}/`);

export function useSkillFiles(initialFiles = []) {
  const normalizedInitialFiles = normalizeFiles(initialFiles);
  const [files, setFiles] = useState(normalizedInitialFiles);
  const [folders, setFolders] = useState(() => collectFoldersFromFiles(normalizedInitialFiles));
  const [activePath, setActivePath] = useState(() => getInitialActivePath(normalizedInitialFiles));
  const [openPaths, setOpenPaths] = useState(() => [getInitialActivePath(normalizedInitialFiles)]);
  const [dirtyPaths, setDirtyPaths] = useState(() => new Set());
  const [deletedPaths, setDeletedPaths] = useState(() => new Set());
  const [treeSearch, setTreeSearch] = useState('');

  const resetFiles = useCallback((nextFiles = []) => {
    const normalized = normalizeFiles(nextFiles);
    const nextActivePath = getInitialActivePath(normalized);

    setFiles(normalized);
    setFolders(collectFoldersFromFiles(normalized));
    setActivePath(nextActivePath);
    setOpenPaths(nextActivePath ? [nextActivePath] : []);
    setDirtyPaths(new Set());
    setDeletedPaths(new Set());
    setTreeSearch('');
  }, []);

  const activeFile = useMemo(
    () => files.find((file) => file.path === activePath) ?? null,
    [activePath, files]
  );

  const openFiles = useMemo(
    () => openPaths.map((path) => files.find((file) => file.path === path)).filter(Boolean),
    [files, openPaths]
  );

  const openFile = useCallback((path) => {
    const normalized = normalizeTreePath(path);
    if (!normalized) return;

    setActivePath(normalized);
    setOpenPaths((current) => (current.includes(normalized) ? current : [...current, normalized]));
  }, []);

  const closeFile = useCallback(
    (path) => {
      const normalized = normalizeTreePath(path);

      setOpenPaths((current) => {
        const next = current.filter((item) => item !== normalized);

        if (activePath === normalized) {
          setActivePath(next[0] || files[0]?.path || '');
        }

        return next;
      });
    },
    [activePath, files]
  );

  const markDirty = useCallback((path) => {
    const normalized = normalizeTreePath(path);
    if (!normalized) return;

    setDirtyPaths((current) => new Set([...current, normalized]));
  }, []);

  const updateFileContent = useCallback(
    (path, content) => {
      const normalized = normalizeTreePath(path);

      setFiles((current) =>
        current.map((file) => (file.path === normalized ? { ...file, content } : file))
      );
      markDirty(normalized);
    },
    [markDirty]
  );

  const addFile = useCallback(
    (path, content = '') => {
      const normalized = normalizeTreePath(path);
      if (!normalized || files.some((file) => file.path === normalized)) {
        return false;
      }

      setFiles((current) => [...current, createFileEntry({ path: normalized, content })]);
      markDirty(normalized);
      openFile(normalized);
      return true;
    },
    [files, markDirty, openFile]
  );

  const addFolder = useCallback(
    (path) => {
      const normalized = normalizeTreePath(path);
      if (!normalized || folders.includes(normalized)) {
        return false;
      }

      setFolders((current) => [...current, normalized]);
      return true;
    },
    [folders]
  );

  const renamePath = useCallback(
    ({ path, nextPath, type }) => {
      const source = normalizeTreePath(path);
      const target = normalizeTreePath(nextPath);
      if (!source || !target || source === target) return false;

      const affectedFiles =
        type === 'folder'
          ? files.filter((file) => pathStartsWith(file.path, source))
          : files.filter((file) => file.path === source);
      const renamed = renameTreePath({ files, folders, oldPath: source, nextPath: target, type });

      setFiles(renamed.files);
      setFolders(renamed.folders);
      setDeletedPaths(
        (current) => new Set([...current, ...affectedFiles.map((file) => file.path)])
      );
      setDirtyPaths((current) => {
        const next = new Set(current);
        affectedFiles.forEach((file) => {
          next.delete(file.path);
          next.add(file.path === source ? target : `${target}${file.path.slice(source.length)}`);
        });
        return next;
      });
      setOpenPaths((current) =>
        current.map((item) =>
          type === 'folder' && pathStartsWith(item, source)
            ? `${target}${item.slice(source.length)}`
            : item === source
              ? target
              : item
        )
      );
      setActivePath((current) =>
        type === 'folder' && pathStartsWith(current, source)
          ? `${target}${current.slice(source.length)}`
          : current === source
            ? target
            : current
      );
      return true;
    },
    [files, folders]
  );

  const deletePath = useCallback(
    ({ path, type }) => {
      const target = normalizeTreePath(path);
      if (!target || target === DEFAULT_SKILL_FILE) return false;

      const affectedFiles =
        type === 'folder'
          ? files.filter((file) => file.path.startsWith(`${target}/`))
          : files.filter((file) => file.path === target);
      const updated = deleteTreePath({ files, folders, path: target, type });

      setFiles(updated.files);
      setFolders(updated.folders);
      setDeletedPaths(
        (current) => new Set([...current, ...affectedFiles.map((file) => file.path)])
      );
      setDirtyPaths((current) => {
        const next = new Set(current);
        affectedFiles.forEach((file) => next.delete(file.path));
        return next;
      });
      setOpenPaths((current) => {
        const next = current.filter((item) => !affectedFiles.some((file) => item === file.path));
        if (affectedFiles.some((file) => file.path === activePath)) {
          setActivePath(next[0] || updated.files[0]?.path || '');
        }
        return next;
      });
      return true;
    },
    [activePath, files, folders]
  );

  const tree = useMemo(
    () => buildSkillFileTree({ files, folders, rootName: 'skill' }),
    [files, folders]
  );

  const isDirty = dirtyPaths.size > 0 || deletedPaths.size > 0;

  return {
    files,
    folders,
    tree,
    activePath,
    activeFile,
    openFiles,
    openPaths,
    dirtyPaths,
    deletedPaths,
    treeSearch,
    setTreeSearch,
    resetFiles,
    openFile,
    closeFile,
    setActivePath: openFile,
    updateFileContent,
    addFile,
    addFolder,
    renamePath,
    deletePath,
    markDirty,
    isDirty,
  };
}
