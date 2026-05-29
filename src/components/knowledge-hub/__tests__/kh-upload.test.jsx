import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KHubUpload } from '../kh-upload';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    fileValidationError: null,
    isModalOpen: 'add',
  },
  handleFileUpload: vi.fn(),
  handleInput: vi.fn(),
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

vi.mock('../utils', () => ({
  handleFileUpload: (...args) => mocks.handleFileUpload(...args),
  iconsArr: [
    { src: '/gdrive.svg', alt: 'Google Drive' },
    { src: '/notion.svg', alt: 'Notion' },
  ],
  initDB: vi.fn(),
}));

vi.mock('../utils/form-utils', () => ({
  handleInput: (...args) => mocks.handleInput(...args),
  uploadFiles: vi.fn(),
}));

vi.mock('./comp/editable-input', () => ({
  default: ({ name, placeholder }) => (
    <input data-testid="editable-input" name={name} placeholder={placeholder} />
  ),
}));

vi.mock('./comp/editable-textarea', () => ({
  default: ({ name, placeholder }) => (
    <textarea data-testid="editable-textarea" name={name} placeholder={placeholder} />
  ),
}));

vi.mock('./kh-footer', () => ({
  default: ({ loading }) => <div data-testid="kh-footer">Footer {loading ? '(loading)' : ''}</div>,
}));

vi.mock('react-hook-form', () => ({
  FormProvider: ({ children }) => <div data-testid="form-provider">{children}</div>,
  useForm: () => ({
    handleSubmit: (fn) => (e) => {
      e.preventDefault();
      fn({});
    },
    watch: () => ({}),
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: vi.fn(),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: vi.fn(),
  },
}));

vi.mock('@/components/drop-zone', () => ({
  default: ({ children, onDrop, ...props }) => (
    <div
      data-testid="drop-zone"
      role="button"
      tabIndex={0}
      onClick={() => onDrop?.({ target: { files: ['dropped-file'] } })}
      {...props}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

describe('KHubUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'add',
    };
  });

  it('renders add mode title and upload actions', () => {
    render(<KHubUpload />);

    expect(screen.getByText('Create Knowledge Hub')).toBeInTheDocument();
    expect(screen.getByText('Upload file')).toBeInTheDocument();
    expect(screen.getByAltText('Google Drive')).toBeInTheDocument();
    expect(screen.getByAltText('Notion')).toBeInTheDocument();
  });

  it('calls handleFileUpload on upload button click', () => {
    render(<KHubUpload />);

    const uploadButton = screen.getAllByRole('button', { name: /Upload file/i })[1];
    fireEvent.click(uploadButton);
    expect(mocks.handleFileUpload).toHaveBeenCalledTimes(1);
  });

  it('calls handleInput on drop and shows validation error', () => {
    mocks.selectorState.fileValidationError = 'Invalid file selected';

    render(<KHubUpload />);

    fireEvent.click(screen.getByTestId('drop-zone'));

    expect(mocks.handleInput).toHaveBeenCalled();
    expect(screen.getByText('Invalid file selected')).toBeInTheDocument();
  });
});
