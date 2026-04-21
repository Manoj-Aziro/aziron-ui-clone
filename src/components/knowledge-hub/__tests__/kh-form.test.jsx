import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KhubForm from '../kh-form';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    resource: null,
    isLoading: false,
    isModalOpen: 'add',
    tabValue: 'form',
  },
  handleSubmit: vi.fn((e) => e.preventDefault()),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback) => fallback,
  }),
}));

vi.mock('../utils/form-utils', () => ({
  handleSubmit: (...args) => mocks.handleSubmit(...args),
}));

vi.mock('../comp/tabs-list', () => ({
  tabsList: [{ val: 'upload' }, { val: 'files-list' }, { val: 'form' }, { val: 'edit-list' }],
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogClose: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

describe('KhubForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
    };
  });

  it('submits via handleSubmit wrapper with current data', () => {
    const { container } = render(<KhubForm />);

    fireEvent.submit(container.querySelector('form'));

    expect(mocks.handleSubmit).toHaveBeenCalled();
  });

  it('renders update mode and loading text in edit mode', () => {
    mocks.selectorState = {
      tableData: [],
      resource: { name: 'Hub A', description: 'Desc A' },
      isLoading: true,
      isModalOpen: 'edit',
      tabValue: 'form',
    };

    render(<KhubForm />);

    expect(screen.getByDisplayValue('Hub A')).toBeInTheDocument();
    expect(screen.getByText('Updating...')).toBeInTheDocument();
  });

  it('dispatches previous tab on Back click', () => {
    render(<KhubForm />);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(mocks.dispatch).toHaveBeenCalled();
  });
});
