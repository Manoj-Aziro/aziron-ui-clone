import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SkillFileExplorer } from '@/components/skills/SkillFileExplorer';
import { useSkillFiles } from '@/components/skills/hooks/useSkillFiles';

const translations = {
  explorer: {
    contextMenu: 'File explorer actions',
    delete: 'Delete',
    empty: 'No files match your search.',
    inlineFileLabel: 'File path',
    inlineFilePlaceholder: 'scripts/run.sh',
    inlineFolderLabel: 'Folder path',
    inlineFolderPlaceholder: 'scripts',
    dropAdded: 'Added dropped files.',
    dropBusy: 'Adding dropped files...',
    dropFailed: 'Unable to add the dropped files.',
    dropHint: 'Drop files or folders to add them',
    dropSkipped: 'Dropped files were already in this skill.',
    newFile: 'New file',
    newFolder: 'New folder',
    rename: 'Rename',
    root: 'Skill root',
    searchPlaceholder: 'Search files...',
    title: 'Files',
  },
  list: {
    clearSearch: 'Clear search',
  },
  validation: {
    cannotDeleteSkillMd: 'SKILL.md is required and cannot be deleted.',
    cannotMoveFolderIntoSelf: 'A folder cannot be moved into itself.',
    pathExists: 'A file or folder already exists at that path.',
    pathRequired: 'Path is required.',
    sameFolder: 'Already in this folder.',
  },
};

const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
}));

function t(key) {
  return key.split('.').reduce((acc, part) => acc?.[part], translations) || key;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t }),
}));

vi.mock('sonner', () => ({
  toast,
}));

const files = [
  { path: 'SKILL.md', content: '' },
  { path: 'scripts/run.sh', content: '' },
  { path: 'docs/readme.md', content: '' },
];

function ExplorerHarness() {
  const filesState = useSkillFiles(files);

  return (
    <>
      <SkillFileExplorer rootName="demo" filesState={filesState} />
      <output data-testid="paths">{filesState.files.map((file) => file.path).join('|')}</output>
      <output data-testid="dirty">{String(filesState.isDirty)}</output>
    </>
  );
}

const createDataTransfer = () => {
  const values = {};

  return {
    dropEffect: '',
    effectAllowed: '',
    getData: vi.fn((type) => values[type] || ''),
    setData: vi.fn((type, value) => {
      values[type] = value;
    }),
  };
};

const createLocalFileDataTransfer = (file) => ({
  dropEffect: '',
  files: [file],
  items: [
    {
      kind: 'file',
      getAsFile: () => file,
    },
  ],
  types: ['Files'],
});

const createLocalFolderDataTransfer = () => {
  const file = {
    name: 'run.sh',
    text: vi.fn().mockResolvedValue('npm test'),
  };
  const fileEntry = {
    file: (resolve) => resolve(file),
    isDirectory: false,
    isFile: true,
    name: 'run.sh',
  };
  let didRead = false;
  const folderEntry = {
    createReader: () => ({
      readEntries: (resolve) => {
        resolve(didRead ? [] : [fileEntry]);
        didRead = true;
      },
    }),
    isDirectory: true,
    isFile: false,
    name: 'local-scripts',
  };

  return {
    dropEffect: '',
    files: [],
    items: [
      {
        kind: 'file',
        webkitGetAsEntry: () => folderEntry,
      },
    ],
    types: ['Files'],
  };
};

const expandFolder = async (user, name) => {
  await user.click(screen.getByRole('button', { name }));
};

describe('SkillFileExplorer', () => {
  it('collapses folders by default and expands a folder when selected', async () => {
    const user = userEvent.setup();
    render(<ExplorerHarness />);

    expect(screen.queryByRole('button', { name: 'readme.md' })).not.toBeInTheDocument();

    await expandFolder(user, 'docs');

    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument();
  });

  it('creates and renames folders inline without opening a path dialog', async () => {
    const user = userEvent.setup();
    render(<ExplorerHarness />);

    await user.click(screen.getByRole('button', { name: 'New folder' }));
    const createInput = screen.getByRole('textbox', { name: 'Folder path' });
    await user.type(createInput, 'assets{Enter}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'assets' })).toBeInTheDocument();

    fireEvent.contextMenu(screen.getByRole('button', { name: 'assets' }), {
      clientX: 32,
      clientY: 48,
    });

    const menu = screen.getByRole('menu', { name: 'File explorer actions' });
    expect(within(menu).getByRole('menuitem', { name: 'New file' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'New folder' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }));
    const renameInput = screen.getByRole('textbox', { name: 'Folder path' });
    await user.clear(renameInput);
    await user.type(renameInput, 'bin{Enter}');

    expect(screen.getByRole('button', { name: 'bin' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'assets' })).not.toBeInTheDocument();
  });

  it('creates a file inside a folder from the right-click menu', async () => {
    const user = userEvent.setup();
    render(<ExplorerHarness />);

    fireEvent.contextMenu(screen.getByRole('button', { name: 'docs' }), {
      clientX: 28,
      clientY: 44,
    });

    await user.click(screen.getByRole('menuitem', { name: 'New file' }));
    await user.type(screen.getByRole('textbox', { name: 'File path' }), 'notes.md{Enter}');

    expect(screen.getByRole('button', { name: 'notes.md' })).toBeInTheDocument();
    expect(screen.getByTestId('paths')).toHaveTextContent('docs/notes.md');
  });

  it('moves files to a dropped folder or the root folder', async () => {
    const user = userEvent.setup();
    render(<ExplorerHarness />);

    await expandFolder(user, 'scripts');

    const firstDrag = createDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: 'run.sh' }), {
      dataTransfer: firstDrag,
    });
    fireEvent.dragOver(screen.getByRole('button', { name: 'docs' }), {
      dataTransfer: firstDrag,
    });
    fireEvent.drop(screen.getByRole('button', { name: 'docs' }), {
      dataTransfer: firstDrag,
    });

    expect(screen.getByTestId('paths')).toHaveTextContent('docs/run.sh');

    await expandFolder(user, 'docs');

    const secondDrag = createDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: 'run.sh' }), {
      dataTransfer: secondDrag,
    });
    fireEvent.dragOver(screen.getByText('demo'), {
      dataTransfer: secondDrag,
    });
    fireEvent.drop(screen.getByText('demo'), {
      dataTransfer: secondDrag,
    });

    expect(screen.getByTestId('paths')).toHaveTextContent('run.sh');
  });

  it('moves a dragged file into the parent folder when dropped on another file', async () => {
    const user = userEvent.setup();
    render(<ExplorerHarness />);

    await expandFolder(user, 'scripts');
    await expandFolder(user, 'docs');

    const dataTransfer = createDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: 'run.sh' }), {
      dataTransfer,
    });
    fireEvent.dragOver(screen.getByRole('button', { name: 'readme.md' }), {
      dataTransfer,
    });
    fireEvent.drop(screen.getByRole('button', { name: 'readme.md' }), {
      dataTransfer,
    });

    expect(screen.getByTestId('paths')).toHaveTextContent('docs/run.sh');
  });

  it('adds files dropped from the local machine and shows the external drop indicator', async () => {
    const file = {
      name: 'local.sh',
      text: vi.fn().mockResolvedValue('echo local'),
    };
    const dataTransfer = createLocalFileDataTransfer(file);
    render(<ExplorerHarness />);

    const explorer = screen.getByRole('complementary');
    fireEvent.dragEnter(explorer, { dataTransfer });
    fireEvent.dragOver(screen.getByText('demo'), { dataTransfer });

    expect(screen.getByText('Drop files or folders to add them')).toBeInTheDocument();

    fireEvent.drop(screen.getByText('demo'), { dataTransfer });

    await waitFor(() => {
      expect(screen.getByTestId('paths')).toHaveTextContent('local.sh');
    });
    expect(screen.getByTestId('dirty')).toHaveTextContent('true');
    expect(toast.success).toHaveBeenCalled();
  });

  it('adds folders dropped from the local machine', async () => {
    const dataTransfer = createLocalFolderDataTransfer();
    render(<ExplorerHarness />);

    fireEvent.drop(screen.getByText('demo'), { dataTransfer });

    await waitFor(() => {
      expect(screen.getByTestId('paths')).toHaveTextContent('local-scripts/run.sh');
    });
    expect(screen.getByTestId('dirty')).toHaveTextContent('true');
  });
});

describe('useSkillFiles', () => {
  it('preserves the selected file and open tabs when files are reset after save', () => {
    const { result } = renderHook(() => useSkillFiles(files));

    act(() => {
      result.current.openFile('docs/readme.md');
    });

    act(() => {
      result.current.resetFiles(result.current.files, {
        activePath: result.current.activePath,
        openPaths: result.current.openPaths,
      });
    });

    expect(result.current.activePath).toBe('docs/readme.md');
    expect(result.current.openFiles.map((file) => file.path)).toEqual([
      'SKILL.md',
      'docs/readme.md',
    ]);
  });

  it('marks folder-only structure changes as dirty for unsaved-change prompts', () => {
    const { result } = renderHook(() => useSkillFiles(files));

    act(() => {
      result.current.addFolder('assets');
    });

    expect(result.current.isDirty).toBe(true);
    expect(result.current.structureDirty).toBe(true);
  });

  it('does not mark SKILL.md dirty when the editor reports unchanged content after reload', () => {
    const { result } = renderHook(() =>
      useSkillFiles([{ path: 'SKILL.md', content: '# Existing skill' }])
    );

    act(() => {
      result.current.updateFileContent('SKILL.md', '# Existing skill');
    });

    expect(result.current.isDirty).toBe(false);
    expect(result.current.dirtyPaths.size).toBe(0);
  });
});
