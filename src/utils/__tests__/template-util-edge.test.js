import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('template-util edge loaders', () => {
  it('returns null when dynamically loaded module has no default function export', async () => {
    vi.doMock('@/constants', () => ({ TEMPLATE_REGISTRY: {} }));
    vi.doMock('@/templates/resume/download/pdf/professionalDlTemplate', () => ({
      default: 123,
    }));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mod = await import('../template-util');
    const loaded = await mod.getDownloadTemplateComponent('resume', 'professional', 'pdf');

    expect(loaded).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('returns null when dynamic import fails', async () => {
    vi.doMock('@/constants', () => ({ TEMPLATE_REGISTRY: {} }));
    vi.doMock('@/templates/resume/download/pdf/professionalDlTemplate', () => {
      throw new Error('load failed');
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mod = await import('../template-util');
    const loaded = await mod.getDownloadTemplateComponent('resume', 'professional', 'pdf');

    expect(loaded).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
