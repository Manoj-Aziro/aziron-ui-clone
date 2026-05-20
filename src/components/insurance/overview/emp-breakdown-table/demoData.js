// Demo data for EmpBreakDownTable component
// This data matches the structure expected by columns.jsx

// Helper to calculate cost based on dependents
function calculateCost(spouse, children) {
  if (spouse === 0 && children === 0) return 34000; // Individual
  if (spouse === 1 && children === 0) return 61000; // Couple
  return 82000; // Family
}

export const DEMO_EMPLOYEES = [
  // Family Plans (Multiple dependents) - Cost: ₹82,000
  {
    id: 1,
    name: 'Alice Monroe',
    dept: 'Engineering',
    status: 'Pending',
    spouse: 1,
    father: 0,
    mother: 1,
    children: 2,
    cost: 82000,
  },
  {
    id: 5,
    name: 'Eva Larsson',
    dept: 'Operations',
    status: 'Enrolled',
    spouse: 1,
    father: 1,
    mother: 1,
    children: 1,
    cost: 82000,
  },
  {
    id: 11,
    name: 'Kira Patel',
    dept: 'Finance',
    status: 'Enrolled',
    spouse: 1,
    father: 1,
    mother: 0,
    children: 2,
    cost: 82000,
  },
  {
    id: 17,
    name: 'Quinn Murphy',
    dept: 'Legal',
    status: 'Pending',
    spouse: 1,
    father: 1,
    mother: 1,
    children: 1,
    cost: 82000,
  },
  {
    id: 21,
    name: 'Uma Sharma',
    dept: 'Product',
    status: 'Enrolled',
    spouse: 1,
    father: 0,
    mother: 1,
    children: 3,
    cost: 82000,
  },
  {
    id: 23,
    name: 'William Chang',
    dept: 'Engineering',
    status: 'Enrolled',
    spouse: 1,
    father: 1,
    mother: 1,
    children: 2,
    cost: 82000,
  },
  {
    id: 24,
    name: 'Sarah Johnson',
    dept: 'HR',
    status: 'Pending',
    spouse: 1,
    father: 0,
    mother: 1,
    children: 1,
    cost: 82000,
  },
  {
    id: 25,
    name: 'Michael Brown',
    dept: 'Sales',
    status: 'Enrolled',
    spouse: 1,
    father: 1,
    mother: 0,
    children: 2,
    cost: 82000,
  },

  // Couple Plans (Spouse only) - Cost: ₹61,000
  {
    id: 3,
    name: 'Carla Ruiz',
    dept: 'Finance',
    status: 'Enrolled',
    spouse: 1,
    father: 0,
    mother: 0,
    children: 0,
    cost: 61000,
  },
  {
    id: 8,
    name: 'Henry Park',
    dept: 'Product',
    status: 'Pending',
    spouse: 1,
    father: 0,
    mother: 0,
    children: 0,
    cost: 61000,
  },
  {
    id: 14,
    name: 'Nathan Brooks',
    dept: 'Engineering',
    status: 'Enrolled',
    spouse: 1,
    father: 0,
    mother: 0,
    children: 0,
    cost: 61000,
  },
  {
    id: 19,
    name: 'Sam Wright',
    dept: 'Finance',
    status: 'Pending',
    spouse: 1,
    father: 0,
    mother: 0,
    children: 0,
    cost: 61000,
  },
  {
    id: 22,
    name: 'Victor Chen',
    dept: 'Marketing',
    status: 'Enrolled',
    spouse: 1,
    father: 0,
    mother: 0,
    children: 0,
    cost: 61000,
  },

  // Individual Plans (No dependents) - Cost: ₹34,000
  {
    id: 2,
    name: 'Brian Smith',
    dept: 'Marketing',
    status: 'Enrolled',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },
  {
    id: 4,
    name: 'David Chen',
    dept: 'HR',
    status: 'Pending',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },
  {
    id: 7,
    name: 'Grace Tanner',
    dept: 'Legal',
    status: 'Enrolled',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },
  {
    id: 9,
    name: 'Iris Nakamura',
    dept: 'Engineering',
    status: 'Pending',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },
  {
    id: 12,
    name: 'Leo Fernandez',
    dept: 'HR',
    status: 'Enrolled',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },
  {
    id: 15,
    name: 'Olivia Grant',
    dept: 'Design',
    status: 'Pending',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 34000,
  },

  // Closed/Not Enrolled (No dependents) - Cost: ₹0
  {
    id: 6,
    name: 'Frank Osei',
    dept: 'Sales',
    status: 'Closed',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 0,
  },
  {
    id: 10,
    name: 'James Okafor',
    dept: 'Marketing',
    status: 'Closed',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 0,
  },
  {
    id: 13,
    name: 'Maya Thompson',
    dept: 'Sales',
    status: 'Closed',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 0,
  },
  {
    id: 16,
    name: 'Peter Shaw',
    dept: 'Operations',
    status: 'Not Accessed',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 0,
  },
  {
    id: 18,
    name: 'Rosa Silva',
    dept: 'Product',
    status: 'Draft',
    spouse: 0,
    father: 0,
    mother: 0,
    children: 0,
    cost: 0,
  },
];

// Dependent data linked by employee ID
// Structure: { spouse: number, father: number, mother: number, children: number }
// This is auto-generated from DEMO_EMPLOYEES for backward compatibility
export const DEMO_DEPENDENTS = Object.fromEntries(
  DEMO_EMPLOYEES.map((emp) => [
    emp.id,
    {
      spouse: emp.spouse,
      father: emp.father,
      mother: emp.mother,
      children: emp.children,
    },
  ])
);

// Batch configuration for demo
export const DEMO_BATCH = {
  id: 4,
  label: 'Batch 4',
  dateRange: 'May 16 – 31, 2026',
  startDate: '2026-05-16',
  endDate: '2026-05-31',
  status: 'active',
  totalPremium: 215000,
};

// Helper to combine employee and dependent data for display
export function getEmployeeWithDependents(employeeId) {
  const emp = DEMO_EMPLOYEES.find((e) => e.id === employeeId);
  const deps = DEMO_DEPENDENTS[employeeId] || { spouse: 0, father: 0, mother: 0, children: 0 };
  const total = deps.spouse + deps.father + deps.mother + deps.children;

  return {
    ...emp,
    dependents: deps,
    totalDependents: total,
  };
}

// Get all employees with their dependents
export function getAllEmployeesWithDependents() {
  return DEMO_EMPLOYEES.map((emp) => getEmployeeWithDependents(emp.id));
}

// Calculate statistics
export function getDependentStats() {
  const stats = { spouse: 0, father: 0, mother: 0, children: 0, total: 0 };

  Object.values(DEMO_DEPENDENTS).forEach((deps) => {
    stats.spouse += deps.spouse;
    stats.father += deps.father;
    stats.mother += deps.mother;
    stats.children += deps.children;
    stats.total += deps.spouse + deps.father + deps.mother + deps.children;
  });

  return stats;
}

// Get plan distribution
export function getPlanDistribution() {
  const distribution = {
    Individual: 0,
    Couple: 0,
    Family: 0,
    'Not Enrolled': 0,
  };

  DEMO_EMPLOYEES.forEach((emp) => {
    if (emp.cost === 0) {
      distribution['Not Enrolled']++;
    } else if (emp.cost === 34000) {
      distribution.Individual++;
    } else if (emp.cost === 61000) {
      distribution.Couple++;
    } else if (emp.cost === 82000) {
      distribution.Family++;
    }
  });

  return distribution;
}

// Get status distribution
export function getStatusDistribution() {
  const distribution = {};

  DEMO_EMPLOYEES.forEach((emp) => {
    distribution[emp.status] = (distribution[emp.status] || 0) + 1;
  });

  return distribution;
}
