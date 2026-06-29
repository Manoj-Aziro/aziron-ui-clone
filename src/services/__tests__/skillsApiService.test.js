import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: apiClient,
}));

import {
  createSkill,
  deleteSkill,
  downloadSkillBundle,
  getSkill,
  getSkillVersion,
  listSkillVersions,
  listSkills,
  releaseSkill,
  resolveSkill,
  updateSkillFiles,
  updateSkillMetadata,
} from '@/services/apiService';

describe('skills api service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists skills with documented query params', () => {
    listSkills({ q: 'play', limit: 20, offset: 40 });

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills', {
      params: { q: 'play', limit: 20, offset: 40 },
    });
  });

  it('calls skill metadata and file endpoints', () => {
    getSkill('sk-1');
    createSkill({ name: 'Skill' });
    updateSkillMetadata('sk-1', { name: 'Skill 2' });
    updateSkillFiles('sk-1', { files: [], deleted_files: [] });
    deleteSkill('sk-1');

    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills/sk-1');
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/skills', { name: 'Skill' });
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/skills/sk-1', { name: 'Skill 2' });
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/skills/sk-1/files', {
      files: [],
      deleted_files: [],
    });
    expect(apiClient.delete).toHaveBeenCalledWith('/api/v1/skills/sk-1');
  });

  it('calls release, version, resolve, and download endpoints', () => {
    releaseSkill('sk-1', { version: '1.0.0', release_notes: '' });
    releaseSkill('sk-1', { release_notes: '' });
    listSkillVersions('sk-1');
    getSkillVersion('sk-1', '1.0.0');
    resolveSkill('playwright', { version: 'latest' });
    downloadSkillBundle('sk-1', '1.0.0');

    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/skills/sk-1/release', {
      version: '1.0.0',
      release_notes: '',
    });
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/skills/sk-1/release', {
      release_notes: '',
    });
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills/sk-1/versions');
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills/sk-1/versions/1.0.0');
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills/resolve/playwright', {
      params: { version: 'latest' },
    });
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/skills/sk-1/versions/1.0.0/download', {
      responseType: 'blob',
    });
  });
});
