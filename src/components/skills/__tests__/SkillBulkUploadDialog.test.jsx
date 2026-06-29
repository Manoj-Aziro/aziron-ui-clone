import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SkillBulkUploadDialog } from '@/components/skills/SkillBulkUploadDialog';
import { useSkillBulkUpload } from '@/components/skills/hooks/useSkillBulkUpload';
import { createSkill, releaseSkill } from '@/services/apiService';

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
      return key;
    },
  }),
}));

vi.mock('sonner', () => ({
  toast,
}));

vi.mock('@/services/apiService', () => ({
  createSkill: vi.fn(),
  releaseSkill: vi.fn(),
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
    releaseSkill.mockResolvedValue({ data: { version: '0.0.1' } });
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
});
