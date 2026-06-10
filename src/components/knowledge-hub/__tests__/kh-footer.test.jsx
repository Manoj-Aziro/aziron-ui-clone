import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

const dispatch = vi.fn();
const useSelector = vi.fn();

vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
  useSelector: (selector) => useSelector(selector),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback) => fallback,
  }),
}));

vi.mock('../comp/tabs-list', () => ({
  tabsList: [{ val: 'upload' }, { val: 'files-list' }, { val: 'form' }],
}));

vi.mock('../../ui/dialog', () => ({
  DialogClose: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('../../ui/tabs', () => ({
  TabsList: ({ children, className }) => <div className={className}>{children}</div>,
  TabsTrigger: ({ children, onClick }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));

import { setTabValue } from '@/redux/slices/kHubSlice';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import KhFooter from '../kh-footer';

describe('kh-footer', () => {
  beforeEach(() => {
    dispatch.mockReset();
    useSelector.mockReset();
  });

  it('renders next trigger in add mode and dispatches tab change', () => {
    useSelector.mockReturnValue({ isModalOpen: FILE_UPLOAD_MODE.ADD });

    render(<KhFooter value="form" />);

    fireEvent.click(screen.getByText('Next'));

    expect(dispatch).toHaveBeenCalledWith(setTabValue('form'));
  });

  it('renders update button in edit mode with loading and non-loading text', () => {
    useSelector.mockReturnValue({ isModalOpen: FILE_UPLOAD_MODE.EDIT });

    const { rerender } = render(<KhFooter value="form" loading={false} />);
    expect(screen.getByText('Update Knowledge Hub')).toBeInTheDocument();

    rerender(<KhFooter value="form" loading />);
    expect(screen.getByText('Updating...')).toBeInTheDocument();
  });
});
