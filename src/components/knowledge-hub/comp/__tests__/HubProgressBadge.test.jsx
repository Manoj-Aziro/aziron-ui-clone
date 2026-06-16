import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HubProgressBadge from '../HubProgressBadge';

const mocks = vi.hoisted(() => ({
  fileStatusMap: {},
}));

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector({ kHub: { fileStatusMap: mocks.fileStatusMap } }),
}));

describe('HubProgressBadge', () => {
  beforeEach(() => {
    mocks.fileStatusMap = {};
  });

  it('renders nothing when there are no files for the hub', () => {
    const { container } = render(<HubProgressBadge hubId="hub-empty" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when all files are completed without failures', () => {
    mocks.fileStatusMap = {
      'hub-done': [
        { status: 'completed' },
        { status: 'completed' },
      ],
    };
    const { container } = render(<HubProgressBadge hubId="hub-done" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders an active badge with spinner when files are processing', () => {
    mocks.fileStatusMap = {
      'hub-active': [
        { status: 'processing' },
        { status: 'completed' },
      ],
    };
    const { container } = render(<HubProgressBadge hubId="hub-active" />);
    expect(container.textContent).toContain('1/2');
    expect(container.querySelector('.animate-spin')).not.toBeNull();
  });

  it('renders a failed badge when some files failed and none active', () => {
    mocks.fileStatusMap = {
      'hub-failed': [
        { status: 'failed' },
        { status: 'completed' },
      ],
    };
    const { container } = render(<HubProgressBadge hubId="hub-failed" />);
    expect(container.textContent).toContain('2/2');
    expect(container.querySelector('.bg-red-100')).not.toBeNull();
  });

  it('renders queued_for_extraction as active', () => {
    mocks.fileStatusMap = {
      'hub-queued': [{ status: 'queued_for_extraction' }],
    };
    const { container } = render(<HubProgressBadge hubId="hub-queued" />);
    expect(container.textContent).toContain('0/1');
  });
});
