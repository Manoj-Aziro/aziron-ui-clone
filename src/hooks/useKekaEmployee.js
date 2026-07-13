import { useQuery } from '@tanstack/react-query';

import { getKekaEmployees } from '@/services/apiService';

function nonEmpty(value) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  return value;
}

function formatDateValue(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return nonEmpty(value);
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function mapKekaEmployeeToOverview(keka = {}) {
  const fullName =
    nonEmpty(keka.displayName) ||
    [nonEmpty(keka.firstName), nonEmpty(keka.lastName)].filter(Boolean).join(' ').trim();

  const reportsTo = keka.reportingManager
    ? { name: keka.reportingManager.displayName, title: keka.reportingManager.email }
    : null;

  return {
    full_name: fullName,
    mobile: nonEmpty(keka.mobilePhone),
    email: nonEmpty(keka.email),
    location: nonEmpty(keka.location),
    joining_date: formatDateValue(keka.joiningDate),
    business_unit: nonEmpty(keka.businessUnit),
    department: nonEmpty(keka.department),
    role: nonEmpty(keka.designation),
    work_mode: nonEmpty(keka.workMode),
    employee_type: nonEmpty(keka.employeeType),
    cost_center: nonEmpty(keka.costCentre),
    gender: nonEmpty(keka.gender),
    date_of_birth: formatDateValue(keka.dateOfBirth),
    image: keka.image?.thumbs?.['200x200'] || keka.image?.thumbs?.['50x50'],
    reports_to: reportsTo,
  };
}

export function useKekaEmployee(email) {
  return useQuery({
    queryKey: ['keka-employee', email],
    queryFn: async () => {
      const kekaResponse = await getKekaEmployees(email);
      const responseData = kekaResponse?.data?.data || kekaResponse?.data || kekaResponse;
      const kekaEmployee = Array.isArray(responseData) ? responseData[0] : responseData;
      if (kekaEmployee) {
        return mapKekaEmployeeToOverview(kekaEmployee);
      }
      return null;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: 2,
    enabled: !!email,
  });
}
