/**
 * EXAMPLE INTEGRATION - Complete Insurance Enrollment Form with GMI API
 *
 * This file demonstrates how to integrate the GMI policy API with the insurance enrollment form.
 * Copy patterns from this file into your actual EnrollmentForm component.
 */

import { useState } from 'react';
import { useActivePolicyDetails } from '@/hooks/useInsuranceGmiPolicy';
import { calculatePremiumForMembers } from '@/services/insuranceGmiService';

/**
 * Complete enrollment form example with API integration
 */
export function EnrollmentFormExample() {
  // API data
  const {
    data: policyData,
    isLoading: isPolicyLoading,
    isError: isPolicyError,
  } = useActivePolicyDetails();

  // Form state
  const [familyMembers, setFamilyMembers] = useState([]);
  const [selectedCoverage, setSelectedCoverage] = useState('');
  const [selfData, setSelfData] = useState({
    name: 'Alexandra R. Admin',
    dob: '1990-01-15',
    gender: 'Female',
  });

  // Derived state
  const coverageOptions = policyData?.coverageOptions || [];
  const policy = policyData?.policy || {};

  // Calculate premium based on selections
  const premiumCalculation = calculatePremiumForMembers(
    selectedCoverage,
    familyMembers,
    policyData
  );

  // Calculate self premium (assuming self is treated as an adult)
  const selfPremium = () => {
    if (!selectedCoverage || !policyData?.premiumsByOption) return 0;

    const premiumsByAgeGroup = policyData.premiumsByOption[selectedCoverage] || {};

    // Calculate age
    const birthDate = new Date(selfData.dob);
    const today = new Date();
    const age = today.getFullYear() - birthDate.getFullYear();

    // Find age group
    let totalPremium = 0;
    Object.values(premiumsByAgeGroup).forEach((ageGroupData) => {
      if (age >= ageGroupData.ageGroup.minAge && age <= ageGroupData.ageGroup.maxAge) {
        const premium = ageGroupData.premiums.find((p) => p.dependentType === 'self');
        if (premium) {
          totalPremium = premium.premiumAmount;
        }
      }
    });

    return totalPremium;
  };

  const totalPremium = selfPremium() + premiumCalculation.totalPremium;
  const totalEmployeeShare = selfPremium() + premiumCalculation.totalEmployeeShare;

  const handleAddFamilyMember = (member) => {
    setFamilyMembers((prev) => [...prev, member]);
  };

  const handleRemoveFamilyMember = (memberId) => {
    setFamilyMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const handleSubmit = async () => {
    try {
      // Validate
      if (!selectedCoverage) {
        alert('Please select a coverage amount');
        return;
      }

      // Prepare submission
      const submission = {
        policy_id: policy.id,
        coverage_id: selectedCoverage,
        self_data: selfData,
        family_members: familyMembers,
        premium_breakdown: {
          self_premium: selfPremium(),
          family_premium: premiumCalculation.totalPremium,
          total_premium: totalPremium,
          employee_share: totalEmployeeShare,
        },
      };

      // TODO: Send to backend
      console.log('Enrollment submission:', submission);
      alert('Enrollment submitted successfully!');
    } catch (error) {
      console.error('Submission error:', error);
      alert('Failed to submit enrollment');
    }
  };

  if (isPolicyError) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
        <h2 className="text-sm font-semibold text-destructive">Unable to load policy details</h2>
        <p className="mt-1 text-xs text-destructive/80">
          Please try refreshing the page or contact support.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-8">
      {/* HEADER */}
      <header>
        <h1 className="text-2xl font-bold">Insurance Enrollment - {policy.name || 'Loading...'}</h1>
        <p className="mt-2 text-muted-foreground">
          {policy.policyNumber && `Policy: ${policy.policyNumber}`}
        </p>
      </header>

      {/* SELF INFORMATION */}
      <section className="rounded-lg border p-6">
        <h2 className="text-lg font-semibold mb-4">Your Information</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium">Name</label>
            <p className="mt-1 text-foreground">{selfData.name}</p>
          </div>
          <div>
            <label className="block text-sm font-medium">Date of Birth</label>
            <p className="mt-1 text-foreground">{selfData.dob}</p>
          </div>
          <div>
            <label className="block text-sm font-medium">Gender</label>
            <p className="mt-1 text-foreground">{selfData.gender}</p>
          </div>
          <div>
            <label className="block text-sm font-medium">Self Premium</label>
            <p className="mt-1 text-lg font-bold text-primary">₹{selfPremium().toLocaleString()}</p>
          </div>
        </div>
      </section>

      {/* COVERAGE SELECTION */}
      <section className="rounded-lg border p-6">
        <h2 className="text-lg font-semibold mb-4">Select Coverage</h2>
        <div className="space-y-2">
          <label className="block text-sm font-medium">Coverage Amount *</label>
          <select
            value={selectedCoverage}
            onChange={(e) => setSelectedCoverage(e.target.value)}
            disabled={isPolicyLoading}
            className="w-full rounded border p-2 text-sm disabled:opacity-50"
          >
            <option value="">{isPolicyLoading ? 'Loading...' : 'Select a coverage amount'}</option>
            {coverageOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} - {option.description}
              </option>
            ))}
          </select>
        </div>

        {selectedCoverage && (
          <div className="mt-4 rounded-lg bg-primary/5 p-4">
            <p className="text-sm text-primary">
              Selected: {coverageOptions.find((c) => c.id === selectedCoverage)?.name}
            </p>
          </div>
        )}
      </section>

      {/* FAMILY MEMBERS */}
      <section className="rounded-lg border p-6">
        <h2 className="text-lg font-semibold mb-4">Family Members</h2>

        {familyMembers.length > 0 && (
          <div className="mb-6 rounded-lg bg-muted/50 p-4">
            <div className="space-y-3">
              {familyMembers.map((member) => (
                <div key={member.id} className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.relation} • Age {member.age}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-primary">
                      ₹
                      {premiumCalculation.breakdown.find((b) => b.name === member.name)?.premium ||
                        0}
                    </p>
                    <button
                      onClick={() => handleRemoveFamilyMember(member.id)}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          onClick={() => {
            const newMember = {
              id: `member-${Date.now()}`,
              name: 'John',
              relation: 'Spouse',
              age: 35,
              dob: '1989-05-20',
              gender: 'Male',
            };
            handleAddFamilyMember(newMember);
          }}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          + Add Family Member
        </button>
      </section>

      {/* PREMIUM SUMMARY */}
      <section className="rounded-lg border-2 border-primary/30 bg-primary/5 p-6">
        <h2 className="text-lg font-semibold mb-4">Premium Summary</h2>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span>Your Premium:</span>
            <span className="font-semibold">₹{selfPremium().toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Family Members Premium:</span>
            <span className="font-semibold">
              ₹{premiumCalculation.totalPremium.toLocaleString()}
            </span>
          </div>
          <div className="border-t pt-2 flex justify-between text-lg font-bold">
            <span>Total Annual Premium:</span>
            <span className="text-primary">₹{totalPremium.toLocaleString()}</span>
          </div>
          <div className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Your Share:</span>
              <span>₹{totalEmployeeShare.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </section>

      {/* PREMIUM BREAKDOWN DETAILS */}
      {premiumCalculation.breakdown.length > 0 && (
        <section className="rounded-lg border p-6">
          <h2 className="text-lg font-semibold mb-4">Premium Breakdown by Member</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 px-2">Name</th>
                  <th className="text-left py-2 px-2">Relation</th>
                  <th className="text-left py-2 px-2">Age Group</th>
                  <th className="text-right py-2 px-2">Premium</th>
                  <th className="text-right py-2 px-2">Employee</th>
                </tr>
              </thead>
              <tbody>
                {premiumCalculation.breakdown.map((item, idx) => (
                  <tr key={idx} className="border-b">
                    <td className="py-2 px-2">{item.name}</td>
                    <td className="py-2 px-2">{item.relation}</td>
                    <td className="py-2 px-2">{item.ageGroup}</td>
                    <td className="py-2 px-2 text-right font-semibold">
                      ₹{item.premium.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-right text-muted-foreground">
                      ₹{item.employeeShare.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ACTIONS */}
      <div className="flex gap-3">
        <button
          onClick={handleSubmit}
          disabled={!selectedCoverage}
          className="flex-1 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Submit Enrollment
        </button>
        <button className="rounded-lg border px-6 py-3 font-semibold hover:bg-muted">
          Save as Draft
        </button>
      </div>
    </div>
  );
}

export default EnrollmentFormExample;
