import { render, screen } from '@testing-library/react';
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

vi.mock('../comp/files-list-header', () => ({ default: () => <div>Files Header</div> }));
vi.mock('../files-list-table', () => ({ default: () => <div>Files Table</div> }));
vi.mock('../kh-footer', () => ({ default: () => <div>Footer</div> }));
vi.mock('../comp/tabs-list', () => ({
  tabsList: [{ val: 'upload' }, { val: 'files-list' }, { val: 'form' }],
}));

vi.mock('../../ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import FilesList from '../files-list';

describe('files-list', () => {
  beforeEach(() => {
    dispatch.mockReset();
    useSelector.mockReset();
  });

  it('shows create title and description in add mode', () => {
    useSelector.mockReturnValue({ isModalOpen: FILE_UPLOAD_MODE.ADD });

    render(<FilesList />);

    expect(screen.getByText('Create Knowledge Hub')).toBeInTheDocument();
    expect(screen.getByText(/Store the files and knowledge/)).toBeInTheDocument();
    expect(screen.getByText('Files Header')).toBeInTheDocument();
    expect(screen.getByText('Files Table')).toBeInTheDocument();
  });

  it('does not show create title section in edit mode', () => {
    useSelector.mockReturnValue({ isModalOpen: FILE_UPLOAD_MODE.EDIT });

    render(<FilesList />);

    expect(screen.queryByText('Create Knowledge Hub')).not.toBeInTheDocument();
    expect(screen.getByText('Files Header')).toBeInTheDocument();
  });
});
