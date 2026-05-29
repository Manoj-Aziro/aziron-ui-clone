// Utility functions for Configuration components
export function fmtINR(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function defaultNewSlab(existingSlabs) {
  const maxAgeTo = Math.max(...existingSlabs.map((s) => s.ageTo), 0);
  return {
    ageFrom: maxAgeTo + 1,
    ageTo: maxAgeTo + 10,
    premium: '',
  };
}
