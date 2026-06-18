import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  handleViewOrEdit: vi.fn(),
}));

// Render the redux dispatch hook deterministically.
vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

// i18n: t returns the provided default value (matches repo pattern).
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, defaultValue) => defaultValue || key }),
}));

// Spy on the edit/view handler so we can assert it is invoked with the right args.
vi.mock('../const', () => ({
  handleViewOrEdit: (...args) => mocks.handleViewOrEdit(...args),
}));

// Mock lucide-react icons to lightweight stubs.
vi.mock('lucide-react', () => ({
  Edit: (props) => <svg data-testid="icon-edit" {...props} />,
  MoreHorizontal: (props) => <svg data-testid="icon-more" {...props} />,
  Trash2: (props) => <svg data-testid="icon-trash" {...props} />,
}));

// Render the popover pieces inline so content is always available (no portal/animation).
// The component imports from '../../ui/popover' which resolves to src/components/ui/popover.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }) => (
    <div data-testid="popover" data-open={String(open)}>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

import KHubActions from '../KHubActions';

function makeInfo(overrides = {}) {
  return {
    row: {
      original: {
        id: 'hub-1',
        name: 'Hub One',
        is_owned: true,
        ...overrides,
      },
    },
  };
}

describe('KHubActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when the resource is not owned', () => {
    const info = makeInfo({ is_owned: false });
    const { container } = render(<KHubActions info={info} onDeleteClick={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the actions trigger and menu items when owned', () => {
    const info = makeInfo();
    render(<KHubActions info={info} onDeleteClick={vi.fn()} />);

    expect(screen.getByLabelText('Actions')).toBeInTheDocument();
    expect(screen.getByTestId('icon-more')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });

  it('calls handleViewOrEdit with edit mode when Edit is clicked', () => {
    const info = makeInfo();
    render(<KHubActions info={info} onDeleteClick={vi.fn()} />);

    fireEvent.click(screen.getByText('Edit'));

    expect(mocks.handleViewOrEdit).toHaveBeenCalledTimes(1);
    expect(mocks.handleViewOrEdit).toHaveBeenCalledWith(info, mocks.dispatch, 'edit');
  });

  it('calls onDeleteClick with the resource when Delete is clicked', () => {
    const info = makeInfo();
    const onDeleteClick = vi.fn();
    render(<KHubActions info={info} onDeleteClick={onDeleteClick} />);

    fireEvent.click(screen.getByText('Delete'));

    expect(onDeleteClick).toHaveBeenCalledTimes(1);
    expect(onDeleteClick).toHaveBeenCalledWith(info.row.original);
    expect(mocks.handleViewOrEdit).not.toHaveBeenCalled();
  });

  it('uses the translation default labels for edit and delete', () => {
    const info = makeInfo();
    render(<KHubActions info={info} onDeleteClick={vi.fn()} />);
    // t() returns the defaultValue argument, exercising the label rendering branch.
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });
});
