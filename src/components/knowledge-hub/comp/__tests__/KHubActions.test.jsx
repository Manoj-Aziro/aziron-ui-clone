import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KHubActions from '../KHubActions';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  handleViewOrEdit: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('../const', () => ({
  handleViewOrEdit: (...args) => mocks.handleViewOrEdit(...args),
}));

vi.mock('../../../ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

const ownedInfo = { row: { original: { id: 'hub-1', name: 'Hub One', is_owned: true } } };

describe('KHubActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when resource is not owned', () => {
    const info = { row: { original: { id: 'h', is_owned: false } } };
    const { container } = render(<KHubActions info={info} onDeleteClick={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders edit and delete buttons for owned resources', () => {
    render(<KHubActions info={ownedInfo} onDeleteClick={vi.fn()} />);
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });

  it('invokes handleViewOrEdit on edit click', () => {
    render(<KHubActions info={ownedInfo} onDeleteClick={vi.fn()} />);
    fireEvent.click(screen.getByText('Edit'));
    expect(mocks.handleViewOrEdit).toHaveBeenCalledWith(ownedInfo, mocks.dispatch, 'edit');
  });

  it('invokes onDeleteClick with the resource on delete click', () => {
    const onDeleteClick = vi.fn();
    render(<KHubActions info={ownedInfo} onDeleteClick={onDeleteClick} />);
    fireEvent.click(screen.getByText('Delete'));
    expect(onDeleteClick).toHaveBeenCalledWith(ownedInfo.row.original);
  });
});
