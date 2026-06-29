import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import Skills from '@/pages/Skills';
import { deleteSkill, listSkills } from '@/services/apiService';

const translations = {
  bulkDelete: {
    selectionLabel: '{{count}} selected',
    visibleCount: '{{count}} visible skills can be selected',
    all: 'All',
    toggleAllVisible: 'Select all visible skills',
    selectVisible: 'Select visible',
    unselectVisible: 'Unselect visible',
    clearSelection: 'Clear selection',
    deleteSelected: 'Delete selected',
    select: 'Select',
    unselect: 'Unselect',
    selectSkill: 'Select {{name}}',
    unselectSkill: 'Unselect {{name}}',
    title: 'Delete {{count}} selected skills?',
    description: 'Delete selected skills permanently.',
    confirm: 'Delete selected',
    success: 'Deleted {{count}} skills.',
    partial: 'Deleted {{deleted}} skills. {{failed}} failed.',
    noneSelected: 'Select at least one skill to delete.',
  },
  card: {
    actions: 'Skill actions',
    delete: 'Delete skill',
    deleteConfirm: 'Delete',
    deleteDescription: 'Delete this skill permanently.',
    deleteTitle: 'Delete {{name}}?',
    draft: 'Draft',
    files: '{{count}} files',
    latest: 'Latest {{version}}',
    noDescription: 'No description provided.',
    untitled: 'Untitled skill',
  },
  editor: {
    private: 'Private',
    public: 'Public',
  },
  filters: {
    clearAll: 'Clear all',
  },
  list: {
    bulkUploadButton: 'Bulk upload',
    clearSearch: 'Clear search',
    createButton: 'Create Skill',
    emptyDescription: 'No skills.',
    emptyTitle: 'No skills yet',
    filterLabel: 'Filter skills',
    loadFailed: 'Unable to load skills.',
    noMatchesDescription: 'No matches.',
    noMatchesTitle: 'No skills found',
    searchPlaceholder: 'Search skills...',
    subtitle: 'Manage skills.',
    title: 'Skills',
    filters: {
      all: 'skills',
      draft: 'draft',
      private: 'private',
      public: 'public',
      released: 'released',
    },
    filterTitles: {
      all: 'Show all skills',
      draft: 'Show draft skills',
      private: 'Show private skills',
      public: 'Show public skills',
      released: 'Show released skills',
    },
    pagination: {
      itemsPerPage: 'Items per page',
      next: 'Next',
      previous: 'Previous',
      showing: 'Showing {{start}} - {{end}} of {{total}} skills',
    },
  },
};

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
}));

function t(key, options = {}) {
  const value = key.split('.').reduce((acc, part) => acc?.[part], translations);
  const text = typeof value === 'string' ? value : key;
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, token) => String(options[token] ?? ''));
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
    warning: (...args) => mocks.toastWarning(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  createSkill: vi.fn(),
  deleteSkill: vi.fn(),
  listSkills: vi.fn(),
  releaseSkill: vi.fn(),
}));

vi.mock('@/components/skills/SkillBulkUploadDialog', () => ({
  SkillBulkUploadDialog: () => null,
}));

function listResponse(skills) {
  return {
    data: {
      items: skills,
      metadata: {
        has_more: false,
        limit: 12,
        offset: 0,
        total_items: skills.length,
      },
    },
  };
}

function renderSkills() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/skills']}>
        <Routes>
          <Route path="/skills" element={<Skills />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Skills page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listSkills.mockResolvedValue(
      listResponse([
        {
          id: 'sk-1',
          name: 'Skill One',
          description: 'First skill',
          visibility: 'private',
          files: [{ path: 'SKILL.md', content: '' }],
        },
        {
          id: 'sk-2',
          name: 'Skill Two',
          description: 'Second skill',
          visibility: 'public',
          files: [{ path: 'SKILL.md', content: '' }],
        },
      ])
    );
    deleteSkill.mockResolvedValue({ data: {} });
  });

  it('bulk deletes selected skills after confirmation', async () => {
    const user = userEvent.setup();

    renderSkills();

    expect(await screen.findByText('Skill One')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Select Skill One' })).not.toBeInTheDocument();
    expect(screen.queryByText('0 selected')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Skill actions' })[0]);
    await user.click(screen.getByRole('button', { name: 'Select Skill One' }));

    expect(screen.getByText('1 selected')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Select Skill Two' }));

    expect(screen.getByText('2 selected')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Select all visible skills' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete selected' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete 2 selected skills?')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete selected' }));

    await waitFor(() => {
      expect(deleteSkill).toHaveBeenCalledTimes(2);
    });

    expect(deleteSkill).toHaveBeenNthCalledWith(1, 'sk-1');
    expect(deleteSkill).toHaveBeenNthCalledWith(2, 'sk-2');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deleted 2 skills.');
  });
});
