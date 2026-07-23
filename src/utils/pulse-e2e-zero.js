export function displayPulseE2eValue(value, fallback = 'missing') {
  return value || fallback;
}

export function formatPulseE2eLabel(value, fallback) {
  console.log('edit ......')
  return `value:${displayPulseE2eValue(value, fallback)}`;
}

export function isPulseE2eFixture(value) {
  return value === 'pulse-e2e';
}
