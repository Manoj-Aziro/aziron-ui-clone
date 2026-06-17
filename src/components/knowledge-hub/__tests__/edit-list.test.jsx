import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EditList from '../edit-list';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
    tableData: [],
    isLoading: false,
    isModalOpen: 'edit',
  },
  apiPut: vi.fn(),
  uploadFiles: vi.fn(),
  initDB: vi.fn(),
  invalidateQueries: vi.fn(),
  handleSubmitFn: null,
  toggleModal: vi.fn((payload) => ({ type: 'kHub/toggleModal', payload })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('react-hook-form', () => ({
  FormProvider: ({ children }) => <>{children}</>,
  useForm: () => ({
    defaultValues: {},
    handleSubmit: (cb) => {
      mocks.handleSubmitFn = cb;
      return (e) => {
        e?.preventDefault?.();
        return cb({ name: 'Hub Edit', description: 'Desc' });
      };
    },
    watch: () => ({ name: 'Hub Edit', description: 'Desc' }),
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: (...args) => mocks.apiPut(...args),
  },
}));

vi.mock('../utils', () => ({
  initDB: (...args) => mocks.initDB(...args),
}));

vi.mock('../utils/form-utils', () => ({
  uploadFiles: (...args) => mocks.uploadFiles(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/redux/slices/kHubSlice', async () => {
  const actual = await vi.importActual('@/redux/slices/kHubSlice');
  return {
    ...actual,
    toggleModal: (...args) => mocks.toggleModal(...args),
  };
});

vi.mock('../comp/editable-input', () => ({
  default: () => <input aria-label="editable-name" />,
}));

vi.mock('../comp/editable-textarea', () => ({
  default: () => <textarea aria-label="editable-description" />,
}));

vi.mock('../comp/files-list-header', () => ({ default: () => <div>HeaderMock</div> }));
vi.mock('../files-list-table', () => ({ default: () => <div>TableMock</div> }));
vi.mock('../kh-footer', () => ({ default: () => <div>FooterMock</div> }));

describe('EditList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
    };
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ getAll: vi.fn().mockResolvedValue([]) }),
        done: Promise.resolve(),
      }),
    });
  });

  it('renders editable controls in edit mode', () => {
    render(<EditList />);

    expect(screen.getByLabelText('editable-name')).toBeInTheDocument();
    expect(screen.getByLabelText('editable-description')).toBeInTheDocument();
    expect(screen.getByText('HeaderMock')).toBeInTheDocument();
  });

  it('submits form and handles no-change path safely', async () => {
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    expect(mocks.initDB).toHaveBeenCalled();
  });
});
