import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: { canvas: { model: 'sonnet', models: [] } },
  setModel: vi.fn((v) => ({ type: 'setModel', payload: v })),
  fetchModels: vi.fn(() => ({ type: 'fetchModels' })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) => sel(mocks.state),
}));

vi.mock('@/redux/slices/canvasSlice', () => ({
  setModel: (...a) => mocks.setModel(...a),
  fetchModels: (...a) => mocks.fetchModels(...a),
}));

// Stub the Radix Select primitives to plain passthroughs so the grouping/render logic runs
// without portals.
vi.mock('@/components/ui/select', () => ({
  Select: ({ children, value }) => (
    <div data-testid="select" data-value={value}>
      {children}
    </div>
  ),
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: ({ children, placeholder }) => <div>{children ?? placeholder}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectGroup: ({ children }) => <div>{children}</div>,
  SelectLabel: ({ children }) => <div data-testid="group-label">{children}</div>,
  SelectItem: ({ children, value }) => (
    <div data-testid="item" data-value={value}>
      {children}
    </div>
  ),
}));

import ModelSelector from '../ModelSelector';

describe('ModelSelector', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.state = { canvas: { model: 'sonnet', models: [] } };
  });

  it('dispatches fetchModels on mount and renders fallback constants', () => {
    const { getAllByTestId } = render(<ModelSelector />);
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'fetchModels' });
    // CANVAS_MODELS fallback yields at least one item under an "Anthropic" group
    expect(getAllByTestId('item').length).toBeGreaterThan(0);
    expect(getAllByTestId('group-label').length).toBeGreaterThan(0);
  });

  it('renders grouped models from the store', () => {
    mocks.state = {
      canvas: {
        model: 'gpt',
        models: [
          { key: 'sonnet', label: 'Sonnet', group: 'Anthropic' },
          { key: 'gpt', label: 'GPT', group: 'OpenAI' },
          { key: 'plain', label: 'Plain' }, // no group -> default "Models"
        ],
      },
    };
    const { getAllByTestId, getAllByText } = render(<ModelSelector className="extra" />);
    expect(getAllByTestId('group-label').length).toBe(3);
    // GPT appears both in the selected-value display and as an item
    expect(getAllByText('GPT').length).toBeGreaterThan(0);
  });
});
