import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SuspenseWithErrBry from '../suspense-with-err-bry';

const recoverFromChunkLoadErrorMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@/utils/chunkLoadRecovery', () => ({
  recoverFromChunkLoadError: (...args) => recoverFromChunkLoadErrorMock(...args),
}));

function ThrowError() {
  throw new Error('chunk failure');
}

describe('SuspenseWithErrBry', () => {
  it('renders children when no error occurs', () => {
    render(
      <SuspenseWithErrBry>
        <div>Loaded Content</div>
      </SuspenseWithErrBry>
    );

    expect(screen.getByText('Loaded Content')).toBeInTheDocument();
  });

  it('shows default error fallback and calls recovery on render error', () => {
    render(
      <SuspenseWithErrBry>
        <ThrowError />
      </SuspenseWithErrBry>
    );

    expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
    expect(recoverFromChunkLoadErrorMock).toHaveBeenCalled();
  });
});
