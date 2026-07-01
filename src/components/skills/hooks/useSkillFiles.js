import { useCallback, useMemo, useState } from 'react';

import { DEFAULT_SKILL_FILE } from '@/components/skills/constants';
import {
  buildSkillFileTree,
  collectFoldersFromFiles,
  createFileEntry,
  deleteTreePath,
  renameTreePath,
} from '@/components/skills/utils/skillFileTree';
import { getFileName, joinTreePath, normalizeTreePath } from '@/components/skills/utils/skillPaths';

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
  const [structureDirty, setStructureDirty] = useState(false);
  const [treeSearch, setTreeSearch] = useState('');

  const resetFiles = useCallback((nextFiles = [], options = {}) => {
    const normalized = normalizeFiles(nextFiles);
    const nextFolders = Array.isArray(options.folders)
      ? options.folders.map(normalizeTreePath).filter(Boolean)
      : collectFoldersFromFiles(normalized);
    const requestedActivePath = normalizeTreePath(options.activePath);
    const existingPaths = new Set(normalized.map((file) => file.path));
    const nextActivePath = existingPaths.has(requestedActivePath)
      ? requestedActivePath
      : getInitialActivePath(normalized);
    const requestedOpenPaths = Array.isArray(options.openPaths)
      ? options.openPaths.map(normalizeTreePath).filter((path) => existingPaths.has(path))
      : [];
    const nextOpenPaths = Array.from(
      new Set([...requestedOpenPaths, nextActivePath].filter(Boolean))
    );

    setFiles(normalized);
    setFolders(nextFolders);
    setActivePath(nextActivePath);
    setOpenPaths(nextOpenPaths);
    setDirtyPaths(new Set());
    setDeletedPaths(new Set());
    setStructureDirty(false);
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
      const nextContent = String(content ?? '');
      const currentFile = files.find((file) => file.path === normalized);

      if (!currentFile || currentFile.content === nextContent) {
        return;
      }

      setFiles((current) =>
        current.map((file) => (file.path === normalized ? { ...file, content: nextContent } : file))
      );
      markDirty(normalized);
    },
    [files, markDirty]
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
      setStructureDirty(true);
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
      setStructureDirty(true);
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

  const movePath = useCallback(
    ({ path, targetFolder = '', type }) => {
      const source = normalizeTreePath(path);
      const destination = normalizeTreePath(targetFolder);
      const target = joinTreePath(destination, getFileName(source));

      if (!source || !target || source === target) return false;
      if (type === 'folder' && (destination === source || destination.startsWith(`${source}/`))) {
        return false;
      }

      const affectedPath = (itemPath) => type === 'folder' && pathStartsWith(itemPath, source);
      const targetExists =
        files.some((file) => normalizeTreePath(file.path) === target && !affectedPath(file.path)) ||
        folders.some((folder) => normalizeTreePath(folder) === target && !affectedPath(folder));

      if (targetExists) return false;

      return renamePath({ path: source, nextPath: target, type });
    },
    [files, folders, renamePath]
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
      if (type === 'folder') {
        setStructureDirty(true);
      }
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

  const isDirty = dirtyPaths.size > 0 || deletedPaths.size > 0 || structureDirty;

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
    structureDirty,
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
    movePath,
    deletePath,
    markDirty,
    isDirty,
  };
}
