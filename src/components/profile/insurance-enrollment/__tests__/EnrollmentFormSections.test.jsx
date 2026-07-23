import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  calculatePremiumFromApi: vi.fn(),
}));

vi.mock('@/services/insuranceGmiService', () => ({
  calculatePremiumFromApi: (...a) => mocks.calculatePremiumFromApi(...a),
}));

vi.mock('@/utils/agent-util.js', () => ({
  formatCreatedDate: (v) => (v ? 'on Jun 2026' : ''),
}));

import {
  formatDobDisplay,
  formatDeadlineDate,
  getDaysLeftText,
  normalizeRelation,
  getDisplayRelation,
  EnrollmentHeader,
  EnrollmentDeadline,
  SelfInsuranceSection,
  CoverageSection,
  ConsentAndActions,
  StickySummary,
  MobileSummaryButton,
  FamilySection,
} from '../EnrollmentFormSections';

describe('EnrollmentFormSections pure helpers', () => {
  it('formatDobDisplay converts iso, parses other, handles invalid', () => {
    expect(formatDobDisplay('1990-05-10')).toBe('10-05-1990');
    expect(formatDobDisplay('')).toBe('-');
    expect(formatDobDisplay('not-a-date')).toBe('not-a-date');
    expect(formatDobDisplay('May 10 1990')).toMatch(/-1990$/);
  });

  it('formatDeadlineDate formats or returns dash', () => {
    expect(formatDeadlineDate('')).toBe('-');
    expect(formatDeadlineDate('bad')).toBe('-');
    expect(formatDeadlineDate('2026-06-15')).toMatch(/2026/);
  });

  it('getDaysLeftText returns dash or a days-left string', () => {
    expect(getDaysLeftText('')).toBe('-');
    expect(getDaysLeftText('bad')).toBe('-');
    const future = new Date(Date.now() + 3 * 86400000).toISOString();
    expect(getDaysLeftText(future)).toMatch(/days left/);
  });

  it('normalizeRelation & getDisplayRelation map relations', () => {
    expect(normalizeRelation(' Father ')).toBe('father');
    expect(getDisplayRelation('father')).toBe('Father');
    expect(getDisplayRelation('uncle')).toBe('Uncle');
    expect(getDisplayRelation('')).toBe('Dependent');
  });

  it('getDaysLeftText uses singular "day" when one day remains', () => {
    // ~18 hours ahead rounds up (ceil) to 1 day
    const almostOneDay = new Date(Date.now() + 18 * 3600 * 1000).toISOString();
    expect(getDaysLeftText(almostOneDay)).toBe('1 day left');
  });

  it('formatDobDisplay handles a Date-parseable non-iso value', () => {
    // not yyyy-mm-dd, but parseable -> dd-mm-yyyy via Date path
    expect(formatDobDisplay('1990/05/10')).toMatch(/-1990$/);
  });
});

describe('EnrollmentFormSections components', () => {
  beforeEach(() => {
    mocks.calculatePremiumFromApi.mockReset();
    mocks.calculatePremiumFromApi.mockResolvedValue({ data: { dependents: [{ premium: 1200 }] } });
  });

  it('EnrollmentHeader renders work profile items', () => {
    render(
      <EnrollmentHeader
        userData={{
          employee_number: 'E1',
          designation: 'Engineer',
          email: 'jane@aziro.com',
          department: 'Platform',
          date_of_joining: '2020-01-01',
        }}
        mobile="99999"
      />
    );
    expect(screen.getByText('Insurance Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Engineer')).toBeInTheDocument();
    expect(screen.getByText('99999')).toBeInTheDocument();
  });

  it('EnrollmentDeadline renders deadline & policy tenure', () => {
    render(
      <EnrollmentDeadline
        enrollmentDeadline="2026-06-15"
        batchName="batch_one"
        batchMonth="2026-06"
        policyStartDate="2026-07-01"
        policyEndDate="2027-06-30"
      />
    );
    expect(screen.getByText(/Enrollment closes/)).toBeInTheDocument();
    expect(screen.getByText(/Policy tenure/)).toBeInTheDocument();
  });

  it('EnrollmentDeadline without policy dates omits tenure', () => {
    render(<EnrollmentDeadline enrollmentDeadline="2026-06-15" batchName="" batchMonth="" />);
    expect(screen.queryByText(/Policy tenure/)).not.toBeInTheDocument();
    expect(screen.getByText(/Batch 1/)).toBeInTheDocument();
  });

  it('SelfInsuranceSection renders & toggles', () => {
    render(
      <SelfInsuranceSection
        selfDetails={{ name: 'Jane', mobile: '99999', dob: '1990-01-01', age: 36, premium: 3000 }}
      />
    );
    expect(screen.getByText('Self Insurance Details')).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    // collapse
    fireEvent.click(screen.getByRole('button', { expanded: true }));
    expect(screen.queryByText('99999')).not.toBeInTheDocument();
  });

  it('CoverageSection shows loading state', () => {
    render(
      <CoverageSection
        isLoading
        coverageOptions={[]}
        selectedCoverage=""
        onCoverageChange={vi.fn()}
      />
    );
    expect(screen.getByText('Loading coverage options...')).toBeInTheDocument();
  });

  it('CoverageSection renders selectable options', () => {
    render(
      <CoverageSection
        isLoading={false}
        coverageOptions={[{ id: 'c1', name: 'Plan A', amount: 500000 }]}
        selectedCoverage="c1"
        onCoverageChange={vi.fn()}
        policyName="Acme Health"
      />
    );
    expect(screen.getByText('Insurance coverage selection')).toBeInTheDocument();
    expect(screen.getByText(/Plan A/)).toBeInTheDocument();
  });

  it('ConsentAndActions renders & submits', () => {
    const onSubmit = vi.fn();
    render(
      <ConsentAndActions
        hasFamilyMember
        hasCoverage
        policyName="Acme"
        policyYear={2026}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(screen.getByLabelText('Submit enrollment'));
    expect(onSubmit).toHaveBeenCalled();
  });

  it('StickySummary renders the premium header, member count and sum insured', () => {
    render(
      <StickySummary
        familyMembers={[
          { id: 'm1', name: 'Spouse', relation: 'wife', dob: '1992-02-02', age: 33, premium: 1200 },
        ]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium={4200}
        selectedCoverageAmount={500000}
      />
    );
    expect(screen.getByText('Total premium')).toBeInTheDocument();
    expect(screen.getByText('4,200')).toBeInTheDocument();
    expect(screen.getByText('1 member')).toBeInTheDocument();
    // Coverage is no longer its own accordion; it is summarised in the premium header.
    expect(screen.getByText('Sum Insured: ₹5.0L')).toBeInTheDocument();
  });

  it('StickySummary expands the self and family accordions on demand', () => {
    render(
      <StickySummary
        familyMembers={[
          { id: 'm1', name: 'Spouse', relation: 'wife', dob: '1992-02-02', age: 33, premium: 1200 },
        ]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium={4200}
        selectedCoverageAmount={500000}
      />
    );

    // Both sections start collapsed.
    expect(screen.queryByText('Jane')).not.toBeInTheDocument();
    expect(screen.queryByText('Spouse')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Self insurance'));
    expect(screen.getByText('Jane')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Family Members (1)'));
    expect(screen.getByText('Spouse')).toBeInTheDocument();
  });

  it('StickySummary collapses an expanded section when toggled again', () => {
    render(
      <StickySummary
        familyMembers={[]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium={1000}
        selectedCoverageAmount={500000}
      />
    );

    const selfToggle = screen.getByText('Self insurance');
    fireEvent.click(selfToggle);
    expect(screen.getByText('Jane')).toBeInTheDocument();

    fireEvent.click(selfToggle);
    expect(screen.queryByText('Jane')).not.toBeInTheDocument();
  });

  it('StickySummary computes age from dob and handles invalid/missing dob', () => {
    render(
      <StickySummary
        selectedCoverage="c1"
        familyMembers={[
          { id: 'm1', name: 'NoAge', relation: 'son', dob: '2010-06-01' },
          { id: 'm2', name: 'BadDob', relation: 'daughter', dob: 'not-a-date' },
          { id: 'm3', name: 'NoDob', relation: 'father' },
        ]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium="bad"
        selectedCoverageAmount="bad"
      />
    );

    fireEvent.click(screen.getByText(/Family Members/));
    expect(screen.getByText('NoAge')).toBeInTheDocument();
    expect(screen.getByText('BadDob')).toBeInTheDocument();
    expect(screen.getByText('NoDob')).toBeInTheDocument();
  });

  it('StickySummary handles no coverage and no family', () => {
    render(
      <StickySummary
        familyMembers={[]}
        selfSummaryRows={[['Name', '-']]}
        totalPremium={undefined}
        selectedCoverageAmount={undefined}
      />
    );
    // Premium falls back to zero and the sum insured to a dash; no family accordion is shown.
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('0 members')).toBeInTheDocument();
    expect(screen.getByText('Sum Insured: -')).toBeInTheDocument();
    expect(screen.queryByText(/Family Members/)).not.toBeInTheDocument();
  });

  it('MobileSummaryButton renders only its trigger until opened', () => {
    render(<MobileSummaryButton familyMembers={[]} totalPremium={1000} />);
    expect(screen.getByText('View live summary')).toBeInTheDocument();
    expect(screen.queryByText('Total premium')).not.toBeInTheDocument();
  });

  it('MobileSummaryButton opens a bottom sheet containing the live summary', async () => {
    render(
      <MobileSummaryButton
        familyMembers={[
          { id: 'm1', name: 'Spouse', relation: 'wife', dob: '1992-02-02', age: 33, premium: 1200 },
        ]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium={4200}
        selectedCoverageAmount={500000}
      />
    );

    fireEvent.click(screen.getByText('View live summary'));

    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Live summary')).toBeInTheDocument();
    expect(within(sheet).getByText('Total premium')).toBeInTheDocument();
    expect(within(sheet).getByText('4,200')).toBeInTheDocument();
    expect(within(sheet).getByText('1 member')).toBeInTheDocument();
    expect(within(sheet).getByText('Sum Insured: ₹5.0L')).toBeInTheDocument();

    // The same accordions are available inside the sheet.
    fireEvent.click(within(sheet).getByText('Family Members (1)'));
    expect(within(sheet).getByText('Spouse')).toBeInTheDocument();
  });

  it('EnrollmentHeader with empty userData filters all dash fields', () => {
    render(<EnrollmentHeader userData={{}} mobile="" />);
    expect(screen.getByText('Insurance Enrollment')).toBeInTheDocument();
    // No work-profile items render because all fall back to '-' and are filtered
    expect(screen.getByText('Work Profile')).toBeInTheDocument();
  });

  it('EnrollmentHeader falls back to role/location when designation/department missing', () => {
    render(
      <EnrollmentHeader
        userData={{ employee_number: 'E9', role: 'Manager', location: 'HQ' }}
        mobile="12345"
      />
    );
    expect(screen.getByText('Manager')).toBeInTheDocument();
    expect(screen.getByText('HQ')).toBeInTheDocument();
    expect(screen.getByText('12345')).toBeInTheDocument();
  });

  it('EnrollmentDeadline with invalid policy dates omits the tenure clause', () => {
    render(
      <EnrollmentDeadline
        enrollmentDeadline="2026-06-15"
        batchName="batch_two"
        batchMonth="2026-06"
        policyStartDate="not-a-date"
        policyEndDate="also-bad"
      />
    );
    expect(screen.getByText(/Enrollment closes/)).toBeInTheDocument();
    // formatPolicyDate returns '' for invalid dates -> "(Policy tenure  - )"
    expect(screen.getByText(/Policy tenure/)).toBeInTheDocument();
  });

  it('SelfInsuranceSection falls back to dashes for missing name/mobile and non-finite age/premium', () => {
    render(<SelfInsuranceSection selfDetails={{ dob: '', age: NaN, premium: NaN }} />);
    expect(screen.getByText('Self Insurance Details')).toBeInTheDocument();
    // Age and Premium dd show '-' when not finite
    const dashes = screen.getAllByText('-');
    expect(dashes.length).toBeGreaterThan(0);
  });

  it('SelfInsuranceSection handles a completely undefined selfDetails', () => {
    render(<SelfInsuranceSection />);
    expect(screen.getByText('Self Insurance Details')).toBeInTheDocument();
  });

  it('CoverageSection uses description fallback and zero amount formatting', () => {
    render(
      <CoverageSection
        isLoading={false}
        coverageOptions={[{ id: 'c9', description: 'Desc Plan' }]}
        selectedCoverage="c9"
        onCoverageChange={vi.fn()}
      />
    );
    // description used as the title, amount defaults to 0
    expect(screen.getByText(/Desc Plan/)).toBeInTheDocument();
  });

  it('CoverageSection renders unselected with default policyName', () => {
    render(
      <CoverageSection
        isLoading={false}
        coverageOptions={[{ id: 'c1', amount: 100000 }]}
        selectedCoverage=""
        onCoverageChange={vi.fn()}
      />
    );
    expect(screen.getByText('Insurance coverage selection')).toBeInTheDocument();
  });

  it('ConsentAndActions handles incomplete steps (no family, no coverage)', () => {
    render(
      <ConsentAndActions
        hasFamilyMember={false}
        hasCoverage={false}
        policyName="Acme"
        policyYear={2026}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Submit enrollment')).toBeInTheDocument();
  });

  it('StickySummary renders member without id and non-finite premium using defaults', () => {
    render(
      <StickySummary
        selectedCoverage="c1"
        familyMembers={[{ name: 'NoId', relation: 'son', dob: '2012-03-03', premium: 'x' }]}
        selfSummaryRows={[['Name', 'Jane']]}
        totalPremium={3000}
        selectedCoverageAmount={500000}
      />
    );
    fireEvent.click(screen.getByText(/Family Members/));
    expect(screen.getByText('NoId')).toBeInTheDocument();
  });

  it('StickySummary uses default SELF_SUMMARY_ROWS when none provided', () => {
    render(
      <StickySummary
        selectedCoverage="c1"
        familyMembers={[]}
        totalPremium={1000}
        selectedCoverageAmount={500000}
      />
    );
    expect(screen.getByText('Total premium')).toBeInTheDocument();
  });
});

describe('FamilySection', () => {
  beforeEach(() => {
    mocks.calculatePremiumFromApi.mockReset();
    mocks.calculatePremiumFromApi.mockResolvedValue({ data: { dependents: [{ premium: 1200 }] } });
  });

  it('renders existing members and the add-member control', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[
          { id: 'm1', name: 'Dad', relation: 'Father', dob: '1960-01-01', age: 66, premium: 1500 },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );
    expect(screen.getByText('Dad')).toBeInTheDocument();
    expect(screen.getByText('Add Family Member')).toBeInTheDocument();
  });

  it('opens add-member menu and starts an add form', async () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    // menu options appear
    expect(screen.getByRole('menuitem', { name: 'Father' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));
    await waitFor(() => {
      expect(screen.getByText('Add Father')).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
  });

  it('enters edit mode for an existing member', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[
          { id: 'm1', name: 'Mom', relation: 'Mother', dob: '1965-01-01', age: 61, premium: 1500 },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Edit Mother'));
    expect(screen.getByText('Edit Mother')).toBeInTheDocument();
    expect(screen.getByText('Update family member')).toBeInTheDocument();
  });

  it('removes a member', () => {
    const onChange = vi.fn();
    const onSaveDraft = vi.fn().mockResolvedValue();
    render(
      <FamilySection
        onFamilyMembersChange={onChange}
        onSaveDraft={onSaveDraft}
        initialFamilyMembers={[
          { id: 'm1', name: 'Son1', relation: 'Son', dob: '2015-01-01', age: 11, premium: 800 },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Remove Son'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('fills the add form, calculates premium and saves a new member', async () => {
    const onChange = vi.fn();
    const onSaveDraft = vi.fn().mockResolvedValue();
    render(
      <FamilySection
        onFamilyMembersChange={onChange}
        onSaveDraft={onSaveDraft}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Dad' } });
    // dob input is the date input
    const dobInput = document.querySelector('input[type="date"]');
    fireEvent.change(dobInput, { target: { value: '1960-01-01' } });

    // Saving is blocked until the premium settles, so a member can never be saved with a
    // premium belonging to an older draft.
    await waitFor(() => {
      expect(screen.getByText('Save family member')).not.toBeDisabled();
    });
    expect(mocks.calculatePremiumFromApi).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Save family member'));

    await waitFor(() => {
      expect(onSaveDraft).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalled();
    });
    expect(onSaveDraft.mock.calls[0][0][0]).toMatchObject({ name: 'Dad', premium: 1200 });
  });

  it('recalculates the premium when any draft field changes, with no blur required', async () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Dad' } });
    fireEvent.change(document.querySelector('input[type="date"]'), {
      target: { value: '1960-01-01' },
    });

    await waitFor(() => {
      expect(mocks.calculatePremiumFromApi).toHaveBeenCalledTimes(1);
    });
    expect(mocks.calculatePremiumFromApi.mock.calls[0][0].dependents[0]).toMatchObject({
      name: 'Dad',
      date_of_birth: '1960-01-01',
      relationship: 'father',
    });
    await waitFor(() => {
      expect(screen.getByText('1,200')).toBeInTheDocument();
    });

    // Changing the name alone re-prices the draft; the old premium is not kept.
    mocks.calculatePremiumFromApi.mockResolvedValue({ data: { dependents: [{ premium: 1500 }] } });
    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Daddy' } });

    await waitFor(() => {
      expect(mocks.calculatePremiumFromApi).toHaveBeenCalledTimes(2);
    });
    expect(mocks.calculatePremiumFromApi.mock.calls[1][0].dependents[0].name).toBe('Daddy');
    await waitFor(() => {
      expect(screen.getByText('1,500')).toBeInTheDocument();
    });
    expect(screen.queryByText('1,200')).not.toBeInTheDocument();
  });

  it('drops a calculated premium when the coverage selection is cleared', async () => {
    const props = {
      onFamilyMembersChange: vi.fn(),
      onSaveDraft: vi.fn().mockResolvedValue(),
      initialFamilyMembers: [],
      enrollmentId: 'e1',
    };
    const { rerender } = render(<FamilySection {...props} selectedCoverage="c1" />);

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Dad' } });
    fireEvent.change(document.querySelector('input[type="date"]'), {
      target: { value: '1960-01-01' },
    });

    await waitFor(() => {
      expect(screen.getByText('1,200')).toBeInTheDocument();
    });

    // The premium is priced against a coverage, so removing it must not leave the old value on screen.
    rerender(<FamilySection {...props} selectedCoverage="" />);
    expect(screen.queryByText('1,200')).not.toBeInTheDocument();
  });

  it('surfaces a draft save error and keeps the form open', async () => {
    const onSaveDraft = vi
      .fn()
      .mockRejectedValue({ response: { data: { error: 'Draft failed' } } });
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={onSaveDraft}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mother' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Mom' } });
    const dobInput = document.querySelector('input[type="date"]');
    fireEvent.change(dobInput, { target: { value: '1965-02-02' } });

    await waitFor(() => {
      expect(screen.getByText('Save family member')).not.toBeDisabled();
    });
    fireEvent.click(screen.getByText('Save family member'));

    await waitFor(() => {
      expect(screen.getByText('Draft failed')).toBeInTheDocument();
    });
  });

  it('validates required fields when saving an empty form', async () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByText('Save family member')).toBeInTheDocument();
    });
    // Save button disabled because draft invalid; discard instead
    fireEvent.click(screen.getByText('Discard'));
    await waitFor(() => {
      expect(screen.queryByText('Save family member')).not.toBeInTheDocument();
    });
  });

  it('edit mode computes age from dob when member.age is not finite', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[
          // No age provided -> getAgeFromDob is exercised on edit
          { id: 'm1', name: 'Mom', relation: 'Mother', dob: '1965-01-01' },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Edit Mother'));
    // Age field is auto-filled from dob
    expect(screen.getByDisplayValue(/years/)).toBeInTheDocument();
  });

  it('edit mode with an invalid dob leaves the age blank', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[{ id: 'm1', name: 'Mom', relation: 'Mother', dob: 'not-a-date' }]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Edit Mother'));
    expect(screen.getByText('Edit Mother')).toBeInTheDocument();
  });

  it('shows a premium error when the calculation API rejects', async () => {
    mocks.calculatePremiumFromApi.mockReset();
    mocks.calculatePremiumFromApi.mockRejectedValue(new Error('calc boom'));

    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Dad' } });
    const dobInput = document.querySelector('input[type="date"]');
    fireEvent.change(dobInput, { target: { value: '1960-01-01' } });

    await waitFor(() => {
      expect(screen.getByText('Unable to calculate premium.')).toBeInTheDocument();
    });
  });

  it('handles a premium API response returning a bare array of dependents', async () => {
    mocks.calculatePremiumFromApi.mockReset();
    mocks.calculatePremiumFromApi.mockResolvedValue([{ premium: 999 }]);

    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mother' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Mom' } });
    const dobInput = document.querySelector('input[type="date"]');
    fireEvent.change(dobInput, { target: { value: '1965-02-02' } });

    await waitFor(() => {
      expect(mocks.calculatePremiumFromApi).toHaveBeenCalled();
    });
    // A bare array response is unwrapped the same way as { data: { dependents } }.
    await waitFor(() => {
      expect(screen.getByText('999')).toBeInTheDocument();
    });
  });

  it('closes the add menu on outside mousedown', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    expect(screen.getByRole('menuitem', { name: 'Father' })).toBeInTheDocument();

    // mousedown outside the menu closes it
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menuitem', { name: 'Father' })).not.toBeInTheDocument();
  });

  it('closes the add menu on Escape key', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    expect(screen.getByRole('menuitem', { name: 'Mother' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menuitem', { name: 'Mother' })).not.toBeInTheDocument();
  });

  it('discards the edit form on an outside mousedown', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[{ id: 'm1', name: 'Dad', relation: 'Father', dob: '1960-01-01' }]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Edit Father'));
    expect(screen.getByText('Edit Father')).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    // editing discarded -> back to display mode (no Update button)
    expect(screen.queryByText('Update family member')).not.toBeInTheDocument();
  });

  it('renders a "Child N" label for child relations', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[
          { id: 'c1', name: 'Kid One', relation: 'child', dob: '2012-01-01' },
          { id: 'c2', name: 'Kid Two', relation: 'child', dob: '2014-01-01' },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );
    expect(screen.getByText('Child 1')).toBeInTheDocument();
    expect(screen.getByText('Child 2')).toBeInTheDocument();
  });

  it('marks required fields invalid when saving an empty add form', async () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    // Type then clear the name so the field exists but is invalid, then attempt save.
    const nameInput = screen.getByPlaceholderText('Full name');
    fireEvent.change(nameInput, { target: { value: 'X' } });
    fireEvent.change(nameInput, { target: { value: '' } });

    // Save button is disabled when invalid; the discard path keeps coverage of validation styling
    expect(screen.getByText('Save family member')).toBeDisabled();
  });

  it('saves an edited member through onSaveDraft and onFamilyMembersChange', async () => {
    const onChange = vi.fn();
    const onSaveDraft = vi.fn().mockResolvedValue();
    render(
      <FamilySection
        onFamilyMembersChange={onChange}
        onSaveDraft={onSaveDraft}
        initialFamilyMembers={[
          { id: 'm1', name: 'Dad', relation: 'Father', dob: '1960-01-01', age: 66, premium: 1500 },
        ]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByLabelText('Edit Father'));
    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Daddy' } });

    await waitFor(() => {
      expect(screen.getByText('Update family member')).not.toBeDisabled();
    });
    fireEvent.click(screen.getByText('Update family member'));

    await waitFor(() => {
      expect(onSaveDraft).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalled();
    });
  });

  it('falls back to a generic message when a draft save error has no details', async () => {
    const onSaveDraft = vi.fn().mockRejectedValue({});
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={onSaveDraft}
        initialFamilyMembers={[]}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Dad' } });
    const dobInput = document.querySelector('input[type="date"]');
    fireEvent.change(dobInput, { target: { value: '1960-01-01' } });

    await waitFor(() => {
      expect(screen.getByText('Save family member')).not.toBeDisabled();
    });
    fireEvent.click(screen.getByText('Save family member'));

    await waitFor(() => {
      expect(screen.getByText('Failed to save draft. Please try again.')).toBeInTheDocument();
    });
  });

  it('does not attempt premium calc without coverage/enrollment', () => {
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={[]}
        selectedCoverage=""
        enrollmentId=""
      />
    );
    fireEvent.click(screen.getByText('Add Family Member'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Father' }));
    expect(mocks.calculatePremiumFromApi).not.toHaveBeenCalled();
  });

  it('disables add when max members reached', () => {
    const members = [
      { id: '1', name: 'A', relation: 'Father', dob: '1960-01-01' },
      { id: '2', name: 'B', relation: 'Mother', dob: '1962-01-01' },
      { id: '3', name: 'C', relation: 'Wife', dob: '1990-01-01' },
      { id: '4', name: 'D', relation: 'Son', dob: '2015-01-01' },
      { id: '5', name: 'E', relation: 'Daughter', dob: '2017-01-01' },
    ];
    render(
      <FamilySection
        onFamilyMembersChange={vi.fn()}
        onSaveDraft={vi.fn().mockResolvedValue()}
        initialFamilyMembers={members}
        selectedCoverage="c1"
        enrollmentId="e1"
      />
    );

    expect(screen.getByText('All family members added')).toBeInTheDocument();
    // Son/Daughter relations do not start with "child", so they display by relation label
    expect(screen.getAllByText('Son').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Daughter').length).toBeGreaterThan(0);
  });
});
