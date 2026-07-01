import { DEFAULT_SKILL_FILE } from '@/components/skills/constants';
import { normalizeTreePath } from './skillPaths';

const createNode = ({ name, path, type, depth }) => ({
  id: path || 'root',
  name,
  path,
  type,
  depth,
  children: [],
});

const sortTreeNodes = (nodes) =>
  nodes.sort((left, right) => {
    if (left.type !== right.type) return left.type === 'folder' ? -1 : 1;
    return left.name.localeCompare(right.name);
  });

export const collectFoldersFromFiles = (files = []) => {
  const folders = new Set();

  files.forEach((file) => {
    const segments = normalizeTreePath(file.path).split('/').filter(Boolean);
    segments.slice(0, -1).forEach((_, index) => {
      folders.add(segments.slice(0, index + 1).join('/'));
    });
  });

  return Array.from(folders);
};

export const buildSkillFileTree = ({ files = [], folders = [], rootName = 'skill' } = {}) => {
  const root = createNode({ name: rootName, path: '', type: 'folder', depth: 0 });
  const folderMap = new Map([['', root]]);
  const allFolders = new Set([
    ...collectFoldersFromFiles(files),
    ...folders.map(normalizeTreePath),
  ]);

  Array.from(allFolders)
    .filter(Boolean)
    .sort()
    .forEach((folderPath) => {
      const segments = folderPath.split('/');
      let parent = root;

      segments.forEach((segment, index) => {
        const path = segments.slice(0, index + 1).join('/');
        let node = folderMap.get(path);

        if (!node) {
          node = createNode({ name: segment, path, type: 'folder', depth: index + 1 });
          folderMap.set(path, node);
          parent.children.push(node);
        }

        parent = node;
      });
    });

  files.forEach((file) => {
    const path = normalizeTreePath(file.path);
    if (!path) return;
    const segments = path.split('/');
    const name = segments.pop();
    const folderPath = segments.join('/');
    const parent = folderMap.get(folderPath) ?? root;

    parent.children.push(
      createNode({
        name,
        path,
        type: 'file',
        depth: segments.length + 1,
      })
    );
  });

  const sortChildren = (node) => {
    node.children = sortTreeNodes(node.children);
    node.children.forEach(sortChildren);
    return node;
  };

  return sortChildren(root);
};

export const renameTreePath = ({ files = [], folders = [], oldPath, nextPath, type }) => {
  const source = normalizeTreePath(oldPath);
  const target = normalizeTreePath(nextPath);

  if (!source || !target || source === target) {
    return { files, folders };
  }

  if (type === 'folder') {
    const replacePrefix = (path) =>
      path === source || path.startsWith(`${source}/`)
        ? `${target}${path.slice(source.length)}`
        : path;

    return {
      files: files.map((file) => ({ ...file, path: replacePrefix(normalizeTreePath(file.path)) })),
      folders: folders.map((folder) => replacePrefix(normalizeTreePath(folder))),
    };
  }

  return {
    files: files.map((file) =>
      normalizeTreePath(file.path) === source ? { ...file, path: target } : file
    ),
    folders,
  };
};

export const deleteTreePath = ({ files = [], folders = [], path, type }) => {
  const target = normalizeTreePath(path);

  if (!target || target === DEFAULT_SKILL_FILE) {
    return { files, folders };
  }

  if (type === 'folder') {
    return {
      files: files.filter((file) => !normalizeTreePath(file.path).startsWith(`${target}/`)),
      folders: folders.filter(
        (folder) => folder !== target && !normalizeTreePath(folder).startsWith(`${target}/`)
      ),
    };
  }

  return {
    files: files.filter((file) => normalizeTreePath(file.path) !== target),
    folders,
  };
};

export const createFileEntry = ({ path, content = '', isExecutable = false }) => ({
  path: normalizeTreePath(path),
  content,
  is_executable: isExecutable,
});
