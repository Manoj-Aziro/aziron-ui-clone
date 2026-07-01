import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as skillBulkImport from '@/components/skills/utils/skillBulkImport';

import { SkillBulkUploadDialog } from '@/components/skills/SkillBulkUploadDialog';
import { useSkillBulkUpload } from '@/components/skills/hooks/useSkillBulkUpload';
import {
  createSkill,
  getSkill,
  releaseSkill,
  resolveSkill,
  updateSkillFiles,
  updateSkillMetadata,
} from '@/services/apiService';

const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, values = {}) => {
      if (values.path) return `${key} ${values.path}`;
      if (values.slug) return `${key} ${values.slug}`;
      if (values.version) return `${key} ${values.version}`;
      if (values.message) return `${key} ${values.message}`;
      if (values.name) return `${key} ${values.name}`;
      return key;
    },
  }),
}));

vi.mock('sonner', () => ({
  toast,
}));

vi.mock('@/services/apiService', () => ({
  createSkill: vi.fn(),
  getSkill: vi.fn(),
  releaseSkill: vi.fn(),
  resolveSkill: vi.fn(),
  updateSkillFiles: vi.fn(),
  updateSkillMetadata: vi.fn(),
}));

const fileWithPath = (path, content = 'content') => {
  const file = new File([content], path.split('/').pop(), { type: 'text/plain' });
  Object.defineProperty(file, 'webkitRelativePath', {
    value: path,
  });
  Object.defineProperty(file, 'text', {
    value: () => Promise.resolve(content),
  });
  return file;
};

function BulkUploaderHarness() {
  const bulkUpload = useSkillBulkUpload();

  return (
    <>
      <button type="button" onClick={bulkUpload.openDialog}>
        open bulk uploader
      </button>
      <SkillBulkUploadDialog {...bulkUpload} />
    </>
  );
}

function renderHarness(queryClient) {
  return render(
    <QueryClientProvider client={queryClient}>
      <BulkUploaderHarness />
    </QueryClientProvider>
  );
}

describe('SkillBulkUploadDialog', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.spyOn(queryClient, 'invalidateQueries');
    vi.clearAllMocks();
    getSkill.mockResolvedValue({ data: { id: 'skill-existing', slug: 'existing' } });
    releaseSkill.mockResolvedValue({ data: { version: '0.0.1' } });
    resolveSkill.mockResolvedValue({ data: { id: 'skill-existing', slug: 'existing' } });
    updateSkillFiles.mockResolvedValue({ data: {} });
    updateSkillMetadata.mockResolvedValue({ data: {} });
  });

  it('previews selected skill folders and uploads valid folders sequentially', async () => {
    createSkill
      .mockResolvedValueOnce({ data: { id: 'skill-1' } })
      .mockRejectedValueOnce(new Error('Already exists'));

    renderHarness(queryClient);

    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));

    const input = screen.getByTestId('skill-bulk-upload-input');
    fireEvent.change(input, {
      target: {
        files: [
          fileWithPath(
            'skills/a11y-audit-to-pr/SKILL.md',
            `---
name: a11y-audit-to-pr
description: Use for accessibility audits.
---`
          ),
          fileWithPath('skills/a11y-audit-to-pr/scripts/run.sh', '#!/usr/bin/env bash\n'),
          fileWithPath(
            'skills/bad-skill/SKILL.md',
            `---
name: bad-skill
---`
          ),
          fileWithPath(
            'skills/senior-frontend-developer/SKILL.md',
            `---
name: senior-frontend-developer
description: Use for frontend work.
---`
          ),
        ],
      },
    });

    expect(await screen.findAllByText('a11y-audit-to-pr')).not.toHaveLength(0);
    expect(screen.getAllByText('senior-frontend-developer')).not.toHaveLength(0);
    expect(screen.getByText('bulk.reasons.missingDescription bad-skill')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));

    await waitFor(() => {
      expect(createSkill).toHaveBeenCalledTimes(2);
    });
    expect(releaseSkill).toHaveBeenCalledTimes(1);
    expect(releaseSkill).toHaveBeenCalledWith('skill-1', {
      version: '0.0.1',
      release_notes: '',
    });

    expect(createSkill.mock.calls[0][0]).toMatchObject({
      name: 'a11y-audit-to-pr',
      slug: 'a11y-audit-to-pr',
      visibility: 'private',
    });
    expect(createSkill.mock.calls[1][0]).toMatchObject({
      name: 'senior-frontend-developer',
      slug: 'senior-frontend-developer',
      visibility: 'private',
    });
    expect(createSkill.mock.calls[0][0].files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          file_path: 'a11y-audit-to-pr/scripts/run.sh',
          is_executable: true,
        }),
      ])
    );

    await screen.findByText('Already exists');
    expect(screen.getByText('bulk.releaseVersion 0.0.1')).toBeInTheDocument();
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['skills'] });
    expect(toast.warning).toHaveBeenCalledWith('bulk.summary');
  });

  it('adds repeated folder selections into the same upload batch', async () => {
    createSkill
      .mockResolvedValueOnce({ data: { id: 'skill-1' } })
      .mockResolvedValueOnce({ data: { id: 'skill-2' } });

    renderHarness(queryClient);

    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));

    const input = screen.getByTestId('skill-bulk-upload-input');
    fireEvent.change(input, {
      target: {
        files: [
          fileWithPath(
            'one/SKILL.md',
            `---
name: one
description: First skill.
---`
          ),
        ],
      },
    });

    await screen.findByRole('heading', { name: 'one' });
    expect(screen.getByText('bulk.addFolder')).toBeInTheDocument();

    fireEvent.change(input, {
      target: {
        files: [
          fileWithPath(
            'two/SKILL.md',
            `---
name: two
description: Second skill.
---`
          ),
        ],
      },
    });

    await screen.findByRole('heading', { name: 'two' });
    expect(screen.getByRole('heading', { name: 'one' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));

    await waitFor(() => {
      expect(createSkill).toHaveBeenCalledTimes(2);
    });
    expect(createSkill.mock.calls[0][0]).toMatchObject({
      name: 'one',
      slug: 'one',
    });
    expect(createSkill.mock.calls[1][0]).toMatchObject({
      name: 'two',
      slug: 'two',
    });
    expect(releaseSkill).toHaveBeenCalledTimes(2);
  });

  it('continues uploading later skills when an initial release fails', async () => {
    createSkill
      .mockResolvedValueOnce({ data: { id: 'skill-1' } })
      .mockResolvedValueOnce({ data: { id: 'skill-2' } });
    releaseSkill
      .mockRejectedValueOnce(new Error('Release conflict'))
      .mockResolvedValueOnce({ data: { version: '0.0.1' } });

    renderHarness(queryClient);

    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));
    fireEvent.change(screen.getByTestId('skill-bulk-upload-input'), {
      target: {
        files: [
          fileWithPath(
            'skills/one/SKILL.md',
            `---
name: one
description: First skill.
---`
          ),
          fileWithPath(
            'skills/two/SKILL.md',
            `---
name: two
description: Second skill.
---`
          ),
        ],
      },
    });

    expect(await screen.findAllByText('one')).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));

    await waitFor(() => {
      expect(releaseSkill).toHaveBeenCalledTimes(2);
    });

    expect(releaseSkill).toHaveBeenNthCalledWith(1, 'skill-1', {
      version: '0.0.1',
      release_notes: '',
    });
    expect(releaseSkill).toHaveBeenNthCalledWith(2, 'skill-2', {
      version: '0.0.1',
      release_notes: '',
    });
    expect(await screen.findByText('bulk.releaseFailed Release conflict')).toBeInTheDocument();
    expect(screen.getByText('bulk.releaseVersion 0.0.1')).toBeInTheDocument();
    expect(toast.warning).toHaveBeenCalledWith('bulk.summary');
  });

  it('blocks slug conflicts and lets the user skip the existing skill', async () => {
    createSkill.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: 'slug already taken in this organization' },
      },
    });
    resolveSkill.mockResolvedValueOnce({
      data: { id: 'skill-existing', slug: 'conflict-skill', visibility: 'public' },
    });

    renderHarness(queryClient);

    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));
    fireEvent.change(screen.getByTestId('skill-bulk-upload-input'), {
      target: {
        files: [
          fileWithPath(
            'skills/conflict-skill/SKILL.md',
            `---
name: conflict-skill
description: Existing skill upload.
---`
          ),
        ],
      },
    });

    await screen.findByRole('heading', { name: 'conflict-skill' });
    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));

    expect(await screen.findByText('bulk.conflictDetail conflict-skill')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /bulk.updateExisting/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /bulk.skipExisting/ }));

    expect(
      await screen.findByText('bulk.reasons.userSkippedConflict conflict-skill')
    ).toBeInTheDocument();
    expect(updateSkillMetadata).not.toHaveBeenCalled();
    expect(updateSkillFiles).not.toHaveBeenCalled();
    expect(releaseSkill).not.toHaveBeenCalled();
  });

  it('processes skill folders dropped onto the upload zone', async () => {
    createSkill.mockResolvedValueOnce({ data: { id: 'skill-drag-1' } });

    vi.spyOn(skillBulkImport, 'readDroppedFolders').mockResolvedValueOnce([
      {
        name: 'SKILL.md',
        relativePath: 'dragged-skill/SKILL.md',
        text: () =>
          Promise.resolve(`---
name: dragged-skill
description: Dropped via drag and drop.
---`),
      },
    ]);

    renderHarness(queryClient);
    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));

    const dropZone = screen.getByRole('button', { name: /bulk.chooseFolder/ });

    fireEvent.dragEnter(dropZone, { dataTransfer: { items: [] } });
    fireEvent.drop(dropZone, { dataTransfer: { items: [] } });

    expect(await screen.findByRole('heading', { name: 'dragged-skill' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));

    await waitFor(() => {
      expect(createSkill).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'dragged-skill', slug: 'dragged-skill' })
      );
    });
  });

  it('updates a blocked skill with exact-replace files and releases without a version', async () => {
    createSkill.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: 'slug already taken in this organization' },
      },
    });
    resolveSkill.mockResolvedValueOnce({
      data: { id: 'skill-existing', slug: 'conflict-skill', visibility: 'public' },
    });
    getSkill.mockResolvedValueOnce({
      data: {
        id: 'skill-existing',
        slug: 'conflict-skill',
        name: 'conflict-skill',
        description: 'Old description',
        visibility: 'public',
        files: [
          { file_path: 'conflict-skill/SKILL.md', content: 'old' },
          { file_path: 'conflict-skill/old.js', content: 'old file' },
        ],
      },
    });
    releaseSkill.mockResolvedValueOnce({ data: { version: '2.0.0' } });

    renderHarness(queryClient);

    fireEvent.click(screen.getByRole('button', { name: 'open bulk uploader' }));
    fireEvent.change(screen.getByTestId('skill-bulk-upload-input'), {
      target: {
        files: [
          fileWithPath(
            'skills/conflict-skill/SKILL.md',
            `---
name: conflict-skill
description: Uploaded description.
---`
          ),
          fileWithPath('skills/conflict-skill/new.js', 'console.log("new");'),
        ],
      },
    });

    await screen.findByRole('heading', { name: 'conflict-skill' });
    fireEvent.click(screen.getByRole('button', { name: /bulk.upload$/ }));
    await screen.findByText('bulk.conflictDetail conflict-skill');
    fireEvent.click(screen.getByRole('button', { name: /bulk.updateExisting/ }));

    await waitFor(() => {
      expect(updateSkillMetadata).toHaveBeenCalledWith('skill-existing', {
        name: 'conflict-skill',
        description: 'Uploaded description.',
        visibility: 'public',
      });
    });

    expect(updateSkillFiles).toHaveBeenCalledWith('skill-existing', {
      files: expect.arrayContaining([
        expect.objectContaining({
          file_path: 'conflict-skill/SKILL.md',
          is_executable: false,
        }),
        expect.objectContaining({
          file_path: 'conflict-skill/new.js',
          is_executable: false,
        }),
      ]),
      deleted_files: ['conflict-skill/old.js'],
    });
    expect(releaseSkill).toHaveBeenCalledWith('skill-existing', {
      release_notes: '',
    });
    expect(releaseSkill.mock.calls[0][1]).not.toHaveProperty('version');
    expect(await screen.findByText('bulk.releaseVersion 2.0.0')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('bulk.updateSuccess conflict-skill');
  });
});
