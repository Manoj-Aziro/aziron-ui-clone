import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

import ModelSelector from '@/components/canvas/ModelSelector';
import { CANVAS_MODELS } from '@/constants/canvas-constants';

// Shared mutable harness so each test can set the redux state the component reads.
const H = {
  reduxState: { canvas: { model: 'sonnet', models: [] } },
  dispatchMock: vi.fn(),
};

// react-redux: useSelector runs the selector against our fake state, useDispatch
// returns a spy we can assert on.
vi.mock('react-redux', () => ({
  useSelector: (sel) => sel(H.reduxState),
  useDispatch: () => H.dispatchMock,
}));

// Mock the slice action creators so dispatched actions are identifiable / assertable
// without pulling the real async thunk + apiClient machinery.
vi.mock('@/redux/slices/canvasSlice', () => ({
  fetchModels: vi.fn(() => ({ type: 'canvas/fetchModels' })),
  setModel: vi.fn((v) => ({ type: 'canvas/setModel', payload: v })),
}));

import { fetchModels, setModel } from '@/redux/slices/canvasSlice';

beforeEach(() => {
  H.reduxState = { canvas: { model: 'sonnet', models: [] } };
  H.dispatchMock = vi.fn();
  vi.clearAllMocks();
});

describe('ModelSelector', () => {
  it('dispatches fetchModels on mount', () => {
    render(<ModelSelector />);
    expect(fetchModels).toHaveBeenCalledTimes(1);
    expect(H.dispatchMock).toHaveBeenCalledWith({ type: 'canvas/fetchModels' });
  });

  it('applies the custom className to the wrapper and renders the title attribute', () => {
    const { container } = render(<ModelSelector className="my-custom-class" />);
    const wrapper = container.querySelector('[title="Generation model"]');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass('my-custom-class');
    expect(wrapper).toHaveClass('inline-flex');
  });

  it('shows the selected model label from the fallback constants when models is empty', () => {
    // model='sonnet' should resolve to the 'Sonnet' label in CANVAS_MODELS fallback.
    render(<ModelSelector />);
    const sonnet = CANVAS_MODELS.find((m) => m.key === 'sonnet');
    expect(screen.getByText(sonnet.label)).toBeInTheDocument();
  });

  it('falls back to CANVAS_MODELS (Anthropic group) when no models fetched and renders them on open', async () => {
    render(<ModelSelector />);

    // Open the Select to render the popover content.
    fireEvent.click(screen.getByRole('button'));

    // The Anthropic group label is the fallback group name.
    expect(await screen.findByText('Anthropic')).toBeInTheDocument();

    // Each fallback model label should be present (use a listbox-ish lookup;
    // labels may also appear in the trigger so assert at least the items render).
    for (const m of CANVAS_MODELS) {
      expect(screen.getAllByText(m.label).length).toBeGreaterThan(0);
    }
  });

  it('renders fetched models grouped by their group field', async () => {
    H.reduxState = {
      canvas: {
        model: 'gpt-4o',
        models: [
          { key: 'opus', label: 'Opus', group: 'Anthropic' },
          { key: 'sonnet', label: 'Sonnet', group: 'Anthropic' },
          { key: 'gpt-4o', label: 'GPT-4o', group: 'OpenAI' },
        ],
      },
    };
    render(<ModelSelector />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('Anthropic')).toBeInTheDocument();
    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('Opus')).toBeInTheDocument();
    // GPT-4o is both the selected label (trigger) and an item, so >= 1 occurrence.
    expect(screen.getAllByText('GPT-4o').length).toBeGreaterThan(0);
  });

  it("defaults to the 'Models' group when a fetched model has no group", async () => {
    H.reduxState = {
      canvas: {
        model: 'mystery',
        models: [{ key: 'mystery', label: 'Mystery Model' }],
      },
    };
    render(<ModelSelector />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText('Models')).toBeInTheDocument();
    expect(screen.getAllByText('Mystery Model').length).toBeGreaterThan(0);
  });

  it('dispatches setModel with the chosen key when an item is selected', async () => {
    H.reduxState = {
      canvas: {
        model: 'sonnet',
        models: [
          { key: 'sonnet', label: 'Sonnet', group: 'Anthropic' },
          { key: 'opus', label: 'Opus', group: 'Anthropic' },
        ],
      },
    };
    render(<ModelSelector />);

    fireEvent.click(screen.getByRole('button'));

    const opusItem = await screen.findByText('Opus');
    fireEvent.click(opusItem);

    await waitFor(() => {
      expect(setModel).toHaveBeenCalledWith('opus');
      expect(H.dispatchMock).toHaveBeenCalledWith({
        type: 'canvas/setModel',
        payload: 'opus',
      });
    });
  });

  it('shows the placeholder text when the selected model has no matching label', () => {
    H.reduxState = {
      canvas: {
        model: 'unknown-key',
        models: [{ key: 'opus', label: 'Opus', group: 'Anthropic' }],
      },
    };
    render(<ModelSelector />);

    // selectedLabel is undefined -> SelectValue falls back to ctx.value || placeholder.
    // ctx.value is 'unknown-key', so the trigger shows that value.
    const trigger = screen.getByRole('button');
    expect(within(trigger).getByText('unknown-key')).toBeInTheDocument();
  });
});
