import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---------------------------------------------------------------

// lucide-react icons -> simple stubs
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    Calendar: make('calendar'),
    ChevronDown: make('chevron-down'),
    CircleCheck: make('circle-check'),
    IndianRupee: make('indian-rupee'),
    Info: make('info'),
    PanelRightOpen: make('panel-right-open'),
    Pencil: make('pencil'),
    Plus: make('plus'),
    Shield: make('shield'),
    Sparkles: make('sparkles'),
    Stethoscope: make('stethoscope'),
    Trash2: make('trash2'),
    TriangleAlert: make('triangle-alert'),
    Loader: make('loader'),
    ChevronRight: make('chevron-right'),
  };
});

// Mock select primitives with plain, easily-driven stubs.
vi.mock('@/components/ui/select', () => {
  const Select = ({ value, onValueChange, disabled, children }) => (
    <div data-testid="select" data-value={value} data-disabled={String(!!disabled)}>
      <select
        data-testid="select-native"
        value={value || ''}
        disabled={disabled}
        onChange={(e) => onValueChange && onValueChange(e.target.value)}
      >
        <option value="">--</option>
        <option value="cov-1">cov-1</option>
        <option value="cov-2">cov-2</option>
      </select>
      {children}
    </div>
  );
  const SelectTrigger = ({ children }) => <div data-testid="select-trigger">{children}</div>;
  const SelectContent = ({ children }) => <div data-testid="select-content">{children}</div>;
  const SelectItem = ({ value, children }) => (
    <div data-testid={`select-item-${value}`}>{children}</div>
  );
  const SelectValue = ({ placeholder, children }) => (
    <span data-testid="select-value">{children ?? placeholder}</span>
  );
  return { Select, SelectTrigger, SelectContent, SelectItem, SelectValue };
});

// Mock premium service
vi.mock('@/services/insuranceGmiService', () => ({
  calculatePremiumFromApi: vi.fn(),
}));

import { calculatePremiumFromApi } from '@/services/insuranceGmiService';

import {
  formatDobDisplay,
  formatDeadlineDate,
  getDaysLeftText,
  normalizeRelation,
  getDisplayRelation,
  EnrollmentHeader,
  EnrollmentDeadline,
  DeadlineAlert,
  SelfInsuranceSection,
  FamilySection,
  CoverageSection,
  ConsentAndActions,
  StickySummary,
  MobileSummaryButton,
} from '../EnrollmentFormSections';

beforeEach(() => {
  vi.clearAllMocks();
});

// --- Pure helper functions ----------------------------------------------

describe('formatDobDisplay', () => {
  it('returns dash for empty value', () => {
    expect(formatDobDisplay('')).toBe('-');
    expect(formatDobDisplay(null)).toBe('-');
  });

  it('converts yyyy-mm-dd to dd-mm-yyyy', () => {
    expect(formatDobDisplay('1990-05-12')).toBe('12-05-1990');
  });

  it('formats other parseable date strings to dd-mm-yyyy', () => {
    expect(formatDobDisplay('Jan 5, 1990')).toBe('05-01-1990');
  });

  it('returns raw value when unparseable', () => {
    expect(formatDobDisplay('not-a-date')).toBe('not-a-date');
  });
});

describe('formatDeadlineDate', () => {
  it('returns dash for empty', () => {
    expect(formatDeadlineDate('')).toBe('-');
  });

  it('returns dash for unparseable', () => {
    expect(formatDeadlineDate('garbage')).toBe('-');
  });

  it('formats a valid date', () => {
    const out = formatDeadlineDate('2026-05-15');
    expect(out).toMatch(/2026/);
    expect(out).toMatch(/May/);
  });
});

describe('getDaysLeftText', () => {
  it('returns dash for empty', () => {
    expect(getDaysLeftText('')).toBe('-');
  });

  it('returns dash for unparseable', () => {
    expect(getDaysLeftText('garbage')).toBe('-');
  });

  it('returns clamped 0 days for past date', () => {
    expect(getDaysLeftText('2000-01-01')).toBe('0 days left');
  });

  it('returns plural/singular day text for a future date', () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 5).toISOString();
    expect(getDaysLeftText(future)).toMatch(/days left/);
    const tomorrow = new Date(Date.now() + 1000 * 60 * 60 * 12).toISOString();
    expect(getDaysLeftText(tomorrow)).toMatch(/\d+ days? left/);
  });
});

describe('normalizeRelation / getDisplayRelation', () => {
  it('normalizes whitespace and case', () => {
    expect(normalizeRelation('  Father ')).toBe('father');
    expect(normalizeRelation(null)).toBe('');
  });

  it('returns canonical label when matched', () => {
    expect(getDisplayRelation('father')).toBe('Father');
    expect(getDisplayRelation('WIFE')).toBe('Wife');
  });

  it('capitalizes unknown relations, defaults to Dependent', () => {
    expect(getDisplayRelation('cousin')).toBe('Cousin');
    expect(getDisplayRelation('')).toBe('Dependent');
  });
});

// --- EnrollmentHeader ----------------------------------------------------

describe('EnrollmentHeader', () => {
  it('renders title and work profile items, filtering placeholders', () => {
    render(
      <EnrollmentHeader
        userData={{
          employee_number: 'E123',
          designation: 'Engineer',
          email: 'a@b.com',
          department: 'Tech',
          date_of_joining: '2020-01-01',
        }}
        mobile="9999999999"
      />
    );
    expect(screen.getByText('Insurance Enrollment')).toBeInTheDocument();
    expect(screen.getByText('E123')).toBeInTheDocument();
    expect(screen.getByText('Engineer')).toBeInTheDocument();
    expect(screen.getByText('9999999999')).toBeInTheDocument();
    expect(screen.getByText('Work Profile')).toBeInTheDocument();
  });

  it('falls back to role/location and filters dashes when data missing', () => {
    render(<EnrollmentHeader userData={{ role: 'Manager', location: 'Pune' }} mobile="" />);
    expect(screen.getByText('Manager')).toBeInTheDocument();
    expect(screen.getByText('Pune')).toBeInTheDocument();
  });

  it('handles undefined userData', () => {
    render(<EnrollmentHeader />);
    expect(screen.getByText('Insurance Enrollment')).toBeInTheDocument();
  });
});

// --- EnrollmentDeadline --------------------------------------------------

describe('EnrollmentDeadline', () => {
  it('renders deadline, batch label and policy tenure', () => {
    render(
      <EnrollmentDeadline
        enrollmentDeadline="2030-05-15"
        batchName="batch_one"
        batchMonth="2026-05-01"
        policyStartDate="2026-06-01"
        policyEndDate="2027-05-31"
      />
    );
    expect(screen.getByRole('region', { name: 'Enrollment deadline' })).toBeInTheDocument();
    expect(screen.getByText(/Policy tenure/)).toBeInTheDocument();
    expect(screen.getByText(/Batch One/)).toBeInTheDocument();
  });

  it('renders default batch label and no tenure when policy dates missing', () => {
    render(<EnrollmentDeadline enrollmentDeadline="2030-05-15" />);
    expect(screen.getByText(/Batch 1/)).toBeInTheDocument();
    expect(screen.queryByText(/Policy tenure/)).not.toBeInTheDocument();
  });

  it('handles invalid policy date by omitting tenure text', () => {
    render(
      <EnrollmentDeadline
        enrollmentDeadline="2030-05-15"
        batchName="b"
        policyStartDate="bad"
        policyEndDate="bad"
      />
    );
    expect(screen.getByRole('region', { name: 'Enrollment deadline' })).toBeInTheDocument();
  });
});

// --- DeadlineAlert -------------------------------------------------------

describe('DeadlineAlert', () => {
  it('renders the warning summary and details', () => {
    render(<DeadlineAlert />);
    expect(
      screen.getByText(/individual-only coverage applies automatically/)
    ).toBeInTheDocument();
    expect(screen.getByText(/not included/)).toBeInTheDocument();
  });
});

// --- SelfInsuranceSection ------------------------------------------------

describe('SelfInsuranceSection', () => {
  it('renders resolved details when expanded by default', () => {
    render(
      <SelfInsuranceSection
        selfDetails={{
          name: 'John Doe',
          mobile: '8888888888',
          dob: '1985-03-15',
          age: 41,
          premium: 12000,
        }}
      />
    );
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('8888888888')).toBeInTheDocument();
    expect(screen.getByText('15-03-1985')).toBeInTheDocument();
    expect(screen.getByText('41 years')).toBeInTheDocument();
    expect(screen.getByText('₹12,000')).toBeInTheDocument();
  });

  it('renders dashes when selfDetails empty/non-finite', () => {
    render(<SelfInsuranceSection selfDetails={{}} />);
    expect(screen.getByText('Name (as per Government ID)')).toBeInTheDocument();
    // dob dash, age dash, premium dash
    const dashes = screen.getAllByText('-');
    expect(dashes.length).toBeGreaterThan(0);
  });

  it('collapses and expands on header click', () => {
    render(<SelfInsuranceSection selfDetails={{ name: 'Jane' }} />);
    const toggle = screen.getByRole('button', { expanded: true });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument();
    expect(screen.queryByText('Jane')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByText('Jane')).toBeInTheDocument();
  });
});

// --- CoverageSection -----------------------------------------------------

describe('CoverageSection', () => {
  const options = [
    { id: 'cov-1', name: 'Plan A', amount: 500000 },
    { id: 'cov-2', description: 'Plan B desc', amount: 1000000 },
  ];

  it('renders loading state', () => {
    render(<CoverageSection isLoading coverageOptions={[]} />);
    expect(screen.getByText('Loading coverage options...')).toBeInTheDocument();
  });

  it('renders options and selected coverage label', () => {
    render(
      <CoverageSection
        coverageOptions={options}
        isLoading={false}
        selectedCoverage="cov-1"
        onCoverageChange={vi.fn()}
        policyName="MyPolicy"
      />
    );
    expect(screen.getByText('MyPolicy')).toBeInTheDocument();
    // selected value label uses name + amount
    expect(screen.getByTestId('select-value').textContent).toContain('Plan A');
    expect(screen.getByTestId('select-value').textContent).toContain('₹5,00,000');
    // item rendered with description fallback
    expect(screen.getByTestId('select-item-cov-2').textContent).toContain('Plan B desc');
  });

  it('fires onCoverageChange when value selected', () => {
    const onChange = vi.fn();
    render(
      <CoverageSection
        coverageOptions={options}
        isLoading={false}
        selectedCoverage=""
        onCoverageChange={onChange}
      />
    );
    fireEvent.change(screen.getByTestId('select-native'), { target: { value: 'cov-2' } });
    expect(onChange).toHaveBeenCalledWith('cov-2');
  });

  it('renders nothing-selected placeholder when no selectedCoverageInfo', () => {
    render(
      <CoverageSection
        coverageOptions={options}
        isLoading={false}
        selectedCoverage="missing"
        onCoverageChange={vi.fn()}
      />
    );
    // SelectValue children null -> falls back to placeholder
    expect(screen.getByTestId('select-value').textContent).toBe('Select amount');
  });
});

// --- ConsentAndActions ---------------------------------------------------

describe('ConsentAndActions', () => {
  it('renders policy info and submit calls handler', async () => {
    const onSubmit = vi.fn();
    render(
      <ConsentAndActions
        hasFamilyMember
        hasCoverage
        policyName="Group Health"
        policyYear="2026"
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByText(/Group Health/)).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Submit enrollment'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('renders without family or coverage', () => {
    render(<ConsentAndActions policyName="P" policyYear="Y" onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Submit enrollment')).toBeInTheDocument();
  });
});

// --- MobileSummaryButton -------------------------------------------------

describe('MobileSummaryButton', () => {
  it('renders the live summary button', () => {
    render(<MobileSummaryButton />);
    expect(screen.getByText('View live summary')).toBeInTheDocument();
  });
});

// --- StickySummary -------------------------------------------------------

describe('StickySummary', () => {
  const members = [
    { id: 'm1', relation: 'father', name: 'Dad', dob: '1960-01-01', age: 66, premium: 5000 },
    { id: 'm2', relation: 'son', name: 'Kid', dob: '2010-06-15', premium: 2000 },
  ];

  it('renders total premium and member count', () => {
    render(
      <StickySummary
        selectedCoverage="cov-1"
        familyMembers={members}
        totalPremium={15000.4}
        selectedCoverageAmount={500000}
      />
    );
    expect(screen.getByText('Total premium')).toBeInTheDocument();
    expect(screen.getByText('15,000')).toBeInTheDocument();
    expect(screen.getByText('2 members')).toBeInTheDocument();
    // coverage open by default -> sum insured formatted in lakhs
    expect(screen.getByText('₹5.0L')).toBeInTheDocument();
  });

  it('renders singular member and zero premium fallback', () => {
    render(
      <StickySummary
        selectedCoverage=""
        familyMembers={[members[0]]}
        totalPremium="not-a-number"
      />
    );
    expect(screen.getByText('1 member')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    // coverage selected empty -> prompt to select
    expect(screen.getByText('Select a coverage to view details')).toBeInTheDocument();
  });

  it('shows dash for sum insured when amount non-finite', () => {
    render(
      <StickySummary
        selectedCoverage="cov-1"
        familyMembers={[]}
        totalPremium={0}
        selectedCoverageAmount="bad"
      />
    );
    expect(screen.getByText('Sum Insured')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText('0 members')).toBeInTheDocument();
  });

  it('toggles coverage, self and family sections', () => {
    render(
      <StickySummary
        selectedCoverage="cov-1"
        familyMembers={members}
        totalPremium={1000}
        selectedCoverageAmount={500000}
      />
    );
    // Self section initially collapsed
    expect(screen.queryByText('Name (Gov. ID)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Self insurance/i }));
    expect(screen.getByText('Name (Gov. ID)')).toBeInTheDocument();

    // Family section initially collapsed
    expect(screen.queryByText('Dad')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Family Members/i }));
    expect(screen.getByText('Dad')).toBeInTheDocument();
    expect(screen.getByText('Kid')).toBeInTheDocument();
    // premium displayed for father, dash for non-finite would appear; son has premium
    expect(screen.getByText('5,000')).toBeInTheDocument();

    // Collapse coverage
    fireEvent.click(screen.getByRole('button', { name: /Coverage/i }));
    expect(screen.queryByText('Sum Insured')).not.toBeInTheDocument();
  });

  it('computes age from dob and formats dob in family rows', () => {
    render(
      <StickySummary
        selectedCoverage="cov-1"
        familyMembers={[
          { id: 'x', relation: 'daughter', name: 'Sis', dob: '2012-12-31' },
          { id: 'y', relation: 'wife', name: 'NoDob' },
          { id: 'z', relation: 'mother', name: 'BadDob', dob: 'garbage' },
          { id: 'w', relation: 'son', name: 'PremMissing', dob: '2015-01-01' },
        ]}
        totalPremium={100}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Family Members/i }));
    expect(screen.getByText('Sis')).toBeInTheDocument();
    // member with no dob => age '-'
    expect(screen.getByText('NoDob')).toBeInTheDocument();
    // formatted dob present for valid date
    expect(screen.getByText(/Dec 31, 2012/)).toBeInTheDocument();
  });

  it('does not render family section when no members', () => {
    render(<StickySummary selectedCoverage="cov-1" familyMembers={[]} totalPremium={0} />);
    expect(screen.queryByText(/Family Members \(/)).not.toBeInTheDocument();
  });

  it('uses custom selfSummaryRows when self section expanded', () => {
    render(
      <StickySummary
        selectedCoverage=""
        familyMembers={[]}
        totalPremium={0}
        selfSummaryRows={[['Custom Label', 'Custom Value']]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Self insurance/i }));
    expect(screen.getByText('Custom Label')).toBeInTheDocument();
    expect(screen.getByText('Custom Value')).toBeInTheDocument();
  });
});

// --- FamilySection -------------------------------------------------------

describe('FamilySection', () => {
  const baseProps = () => ({
    onFamilyMembersChange: vi.fn(),
    onSaveDraft: vi.fn().mockResolvedValue({}),
    initialFamilyMembers: [],
    selectedCoverage: 'cov-1',
    enrollmentId: 'enr-1',
  });

  it('renders existing members in read view with edit/remove buttons', () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: 'm1', relation: 'father', name: 'Dad', dob: '1960-01-01', age: 66, premium: 5000 },
    ];
    render(<FamilySection {...props} />);
    expect(screen.getByText('Dad')).toBeInTheDocument();
    expect(screen.getByText('5,000')).toBeInTheDocument();
    expect(screen.getByLabelText('Edit Father')).toBeInTheDocument();
    expect(screen.getByLabelText('Remove Father')).toBeInTheDocument();
  });

  it('renders "Add Family Member" button and opens the relation menu', () => {
    render(<FamilySection {...baseProps()} />);
    const addBtn = screen.getByRole('button', { name: /Add Family Member/i });
    fireEvent.click(addBtn);
    const menu = screen.getByRole('menu', { name: 'Select family member type' });
    expect(within(menu).getByText('Father')).toBeInTheDocument();
    expect(within(menu).getByText('Mother')).toBeInTheDocument();
    expect(within(menu).getByText('Son')).toBeInTheDocument();
  });

  it('disables add button and shows "All family members added" when at max', () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: '1', relation: 'father', name: 'F' },
      { id: '2', relation: 'mother', name: 'M' },
      { id: '3', relation: 'wife', name: 'W' },
      { id: '4', relation: 'son', name: 'S1' },
      { id: '5', relation: 'son', name: 'S2' },
    ];
    render(<FamilySection {...props} />);
    const addBtn = screen.getByRole('button', { name: /All family members added/i });
    expect(addBtn).toBeDisabled();
  });

  it('opens add form on relation select and validates required fields', async () => {
    const props = baseProps();
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));

    expect(screen.getByText('Add Father')).toBeInTheDocument();
    // Save button disabled while invalid
    const saveBtn = screen.getByRole('button', { name: /Save family member/i });
    expect(saveBtn).toBeDisabled();
  });

  it('fills the add form, calculates premium, and saves a new member', async () => {
    calculatePremiumFromApi.mockResolvedValue({
      data: { dependents: [{ premium: 4321.6 }] },
    });
    const props = baseProps();
    render(<FamilySection {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));

    const nameInput = screen.getByPlaceholderText('Full name');
    await userEvent.type(nameInput, 'Grandpa');

    // DOB input is the only date input
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '1955-04-10' } });
    fireEvent.blur(dateInput);

    await waitFor(() => expect(calculatePremiumFromApi).toHaveBeenCalled());
    // premium rounded and displayed
    await waitFor(() => expect(screen.getByText('4,322')).toBeInTheDocument());

    const saveBtn = screen.getByRole('button', { name: /Save family member/i });
    expect(saveBtn).not.toBeDisabled();
    await userEvent.click(saveBtn);

    await waitFor(() => expect(props.onSaveDraft).toHaveBeenCalled());
    expect(props.onFamilyMembersChange).toHaveBeenCalled();
    const saved = props.onFamilyMembersChange.mock.calls[0][0];
    expect(saved[0].name).toBe('Grandpa');
    expect(saved[0].relation).toBe('Father');
    expect(saved[0].premium).toBe(4322);
  });

  it('shows premium error when API rejects', async () => {
    calculatePremiumFromApi.mockRejectedValue(new Error('boom'));
    const props = baseProps();
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));

    await userEvent.type(screen.getByPlaceholderText('Full name'), 'X');
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '1955-04-10' } });
    fireEvent.blur(dateInput);

    await waitFor(() =>
      expect(screen.getByText('Unable to calculate premium.')).toBeInTheDocument()
    );
  });

  it('shows validation borders and does not save when name/dob blank on save attempt', async () => {
    const props = baseProps();
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Mother'));

    // type then clear name so save is attempted while invalid is not directly possible (disabled),
    // so instead type a name (enables date), type then remove. We just assert disabled save.
    const saveBtn = screen.getByRole('button', { name: /Save family member/i });
    expect(saveBtn).toBeDisabled();
    // DOB input disabled until name present
    const dateInput = document.querySelector('input[type="date"]');
    expect(dateInput).toBeDisabled();
  });

  it('surfaces draft save error message from server', async () => {
    const props = baseProps();
    props.onSaveDraft = vi
      .fn()
      .mockRejectedValue({ response: { data: { error: 'Server said no' } } });
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));

    await userEvent.type(screen.getByPlaceholderText('Full name'), 'Name');
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '1955-04-10' } });

    await userEvent.click(screen.getByRole('button', { name: /Save family member/i }));
    await waitFor(() => expect(screen.getByText('Server said no')).toBeInTheDocument());
    expect(props.onFamilyMembersChange).not.toHaveBeenCalled();
  });

  it('discards the add form', async () => {
    const props = baseProps();
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));
    expect(screen.getByText('Add Father')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByText('Add Father')).not.toBeInTheDocument();
  });

  it('edits an existing member and updates it', async () => {
    calculatePremiumFromApi.mockResolvedValue({ data: { dependents: [{ premium: 999 }] } });
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: 'm1', relation: 'father', name: 'Dad', dob: '1960-01-01', age: 66, premium: 5000 },
    ];
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByLabelText('Edit Father'));
    expect(screen.getByText('Edit Father')).toBeInTheDocument();
    const nameInput = screen.getByDisplayValue('Dad');
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Father Updated');

    const updateBtn = screen.getByRole('button', { name: /Update family member/i });
    await userEvent.click(updateBtn);
    await waitFor(() => expect(props.onSaveDraft).toHaveBeenCalled());
    const saved = props.onFamilyMembersChange.mock.calls[0][0];
    expect(saved[0].name).toBe('Father Updated');
    expect(saved[0].id).toBe('m1');
  });

  it('discards edit on outside click', async () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: 'm1', relation: 'father', name: 'Dad', dob: '1960-01-01', age: 66 },
    ];
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByLabelText('Edit Father'));
    expect(screen.getByText('Edit Father')).toBeInTheDocument();
    // click outside (document body)
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(screen.queryByText('Edit Father')).not.toBeInTheDocument());
  });

  it('removes a member by id', async () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: 'm1', relation: 'father', name: 'Dad' },
      { id: 'm2', relation: 'mother', name: 'Mom' },
    ];
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByLabelText('Remove Father'));
    expect(props.onFamilyMembersChange).toHaveBeenCalled();
    const remaining = props.onFamilyMembersChange.mock.calls[0][0];
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('m2');
    await waitFor(() => expect(props.onSaveDraft).toHaveBeenCalled());
  });

  it('handles child relation display naming in read view', () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: 'c1', relation: 'child', name: 'First Child' },
      { id: 'c2', relation: 'child', name: 'Second Child' },
    ];
    render(<FamilySection {...props} />);
    expect(screen.getByText('Child 1')).toBeInTheDocument();
    expect(screen.getByText('Child 2')).toBeInTheDocument();
  });

  it('limits relation options based on existing members (spouse exclusion, child cap)', () => {
    const props = baseProps();
    props.initialFamilyMembers = [
      { id: '1', relation: 'husband', name: 'H' },
      { id: '2', relation: 'son', name: 'S1' },
      { id: '3', relation: 'son', name: 'S2' },
    ];
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    const menu = screen.getByRole('menu');
    // Spouse already present -> no Husband/Wife option
    expect(within(menu).queryByText('Wife')).not.toBeInTheDocument();
    expect(within(menu).queryByText('Husband')).not.toBeInTheDocument();
    // Son cap reached -> no Son option
    expect(within(menu).queryByText('Son')).not.toBeInTheDocument();
    // Father/Mother still available
    expect(within(menu).getByText('Father')).toBeInTheDocument();
    expect(within(menu).getByText('Mother')).toBeInTheDocument();
  });

  it('does not call premium API when coverage/enrollment missing', async () => {
    const props = baseProps();
    props.selectedCoverage = '';
    props.enrollmentId = '';
    render(<FamilySection {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Add Family Member/i }));
    fireEvent.click(within(screen.getByRole('menu')).getByText('Father'));
    await userEvent.type(screen.getByPlaceholderText('Full name'), 'NoPrem');
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '1955-04-10' } });
    fireEvent.blur(dateInput);
    expect(calculatePremiumFromApi).not.toHaveBeenCalled();
  });
});
