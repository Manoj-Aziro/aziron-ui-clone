import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FlowCreate from '../FlowCreate';

const mocks = vi.hoisted(() => ({ providerMode: null }));

vi.mock('@/components/flow-builder/FlowModeProvider', () => ({
  FlowModeProvider: ({ mode, children }) => {
    mocks.providerMode = mode;
    return <div data-testid="flow-mode-provider">{children}</div>;
  },
}));

vi.mock('@/components/flow-builder/comp/FlowsBuilderView', () => ({
  FlowsBuilderView: () => <div data-testid="flows-builder-view" />,
}));

describe('FlowCreate page', () => {
  beforeEach(() => {
    mocks.providerMode = null;
  });

  it('renders the builder view in create mode', () => {
    render(<FlowCreate />);
    expect(screen.getByTestId('flows-builder-view')).toBeInTheDocument();
    expect(mocks.providerMode).toBe('create');
  });
});
