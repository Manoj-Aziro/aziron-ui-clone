import { describe, expect, it } from 'vitest';
import {
  OVERVIEW_STATUS_META,
  DEP_COLORS,
  LOCATION_SHORT,
  CHART,
  CHART_STATUS_COLORS,
  METRIC_VARIANT,
  AVATAR_STYLES,
  STATUS_STACK,
  DEPENDENT_COST_TYPES,
  REPORT_DEFS,
  DOC_ICONS,
} from '../data';

// ─── OVERVIEW_STATUS_META ─────────────────────────────────────────────────────

describe('OVERVIEW_STATUS_META', () => {
  const STATUSES = ['pending', 'completed', 'missed'];

  it('defines exactly three status keys', () => {
    expect(Object.keys(OVERVIEW_STATUS_META)).toEqual(STATUSES);
  });

  it.each(STATUSES)('%s entry has label, badge and dot fields', (status) => {
    const meta = OVERVIEW_STATUS_META[status];
    expect(meta).toHaveProperty('label');
    expect(meta).toHaveProperty('badge');
    expect(meta).toHaveProperty('dot');
  });

  it('pending label is "Pending"', () => {
    expect(OVERVIEW_STATUS_META.pending.label).toBe('Pending');
  });

  it('completed label is "Enrolled"', () => {
    expect(OVERVIEW_STATUS_META.completed.label).toBe('Enrolled');
  });

  it('missed label is "Did not enroll"', () => {
    expect(OVERVIEW_STATUS_META.missed.label).toBe('Did not enroll');
  });

  it('all badge values are non-empty strings', () => {
    STATUSES.forEach((s) => {
      expect(typeof OVERVIEW_STATUS_META[s].badge).toBe('string');
      expect(OVERVIEW_STATUS_META[s].badge.length).toBeGreaterThan(0);
    });
  });
});

// ─── DEP_COLORS ───────────────────────────────────────────────────────────────

describe('DEP_COLORS', () => {
  const DEPENDENT_KEYS = ['employee', 'spouse', 'father', 'mother', 'children'];

  it('defines a color for each of the five dependent types', () => {
    expect(Object.keys(DEP_COLORS)).toEqual(DEPENDENT_KEYS);
  });

  it.each(DEPENDENT_KEYS)('%s has a non-empty string color value', (key) => {
    expect(typeof DEP_COLORS[key]).toBe('string');
    expect(DEP_COLORS[key].length).toBeGreaterThan(0);
  });

  it('all color values are distinct', () => {
    const values = Object.values(DEP_COLORS);
    expect(new Set(values).size).toBe(values.length);
  });
});

// ─── LOCATION_SHORT ───────────────────────────────────────────────────────────

describe('LOCATION_SHORT', () => {
  it('maps Bangalore to BLR', () => {
    expect(LOCATION_SHORT['Bangalore']).toBe('BLR');
  });

  it('maps Chennai to MAA', () => {
    expect(LOCATION_SHORT['Chennai']).toBe('MAA');
  });

  it('maps Hyderabad to HYD', () => {
    expect(LOCATION_SHORT['Hyderabad']).toBe('HYD');
  });

  it('maps Noida to NOI', () => {
    expect(LOCATION_SHORT['Noida']).toBe('NOI');
  });

  it('maps Kolkata to CCU', () => {
    expect(LOCATION_SHORT['Kolkata']).toBe('CCU');
  });

  it('has exactly five city entries', () => {
    expect(Object.keys(LOCATION_SHORT)).toHaveLength(5);
  });

  it('all codes are exactly 3 uppercase letters', () => {
    Object.values(LOCATION_SHORT).forEach((code) => {
      expect(code).toMatch(/^[A-Z]{3}$/);
    });
  });

  it('all codes are distinct', () => {
    const codes = Object.values(LOCATION_SHORT);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

// ─── CHART ────────────────────────────────────────────────────────────────────

describe('CHART', () => {
  it('defines grid, tick, primary, primaryMuted and tooltipBorder keys', () => {
    expect(CHART).toHaveProperty('grid');
    expect(CHART).toHaveProperty('tick');
    expect(CHART).toHaveProperty('primary');
    expect(CHART).toHaveProperty('primaryMuted');
    expect(CHART).toHaveProperty('tooltipBorder');
  });

  it('all values are non-empty strings', () => {
    Object.values(CHART).forEach((v) => {
      expect(typeof v).toBe('string');
      expect(v.length).toBeGreaterThan(0);
    });
  });
});

// ─── CHART_STATUS_COLORS ──────────────────────────────────────────────────────

describe('CHART_STATUS_COLORS', () => {
  it('defines completed, pending and missed color keys', () => {
    expect(Object.keys(CHART_STATUS_COLORS)).toEqual(['completed', 'pending', 'missed']);
  });

  it('completed fill is #22c55e (green)', () => {
    expect(CHART_STATUS_COLORS.completed).toBe('#22c55e');
  });

  it('pending fill is #f59e0b (amber)', () => {
    expect(CHART_STATUS_COLORS.pending).toBe('#f59e0b');
  });

  it('missed fill is #ef4444 (red)', () => {
    expect(CHART_STATUS_COLORS.missed).toBe('#ef4444');
  });

  it('all values are valid 7-character hex color strings', () => {
    Object.values(CHART_STATUS_COLORS).forEach((color) => {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });

  it('all three fills are distinct colors', () => {
    const colors = Object.values(CHART_STATUS_COLORS);
    expect(new Set(colors).size).toBe(colors.length);
  });
});

// ─── METRIC_VARIANT ───────────────────────────────────────────────────────────

describe('METRIC_VARIANT', () => {
  const VARIANTS = ['primary', 'success', 'warning', 'destructive', 'info', 'muted'];

  it('defines exactly six variant keys', () => {
    expect(Object.keys(METRIC_VARIANT)).toEqual(VARIANTS);
  });

  it.each(VARIANTS)('%s variant has icon, iconBg and bar fields', (variant) => {
    expect(METRIC_VARIANT[variant]).toHaveProperty('icon');
    expect(METRIC_VARIANT[variant]).toHaveProperty('iconBg');
    expect(METRIC_VARIANT[variant]).toHaveProperty('bar');
  });

  it.each(VARIANTS)('%s variant fields are non-empty strings', (variant) => {
    const { icon, iconBg, bar } = METRIC_VARIANT[variant];
    [icon, iconBg, bar].forEach((v) => {
      expect(typeof v).toBe('string');
      expect(v.length).toBeGreaterThan(0);
    });
  });
});

// ─── AVATAR_STYLES ────────────────────────────────────────────────────────────

describe('AVATAR_STYLES', () => {
  it('is an array', () => {
    expect(Array.isArray(AVATAR_STYLES)).toBe(true);
  });

  it('contains exactly 10 entries', () => {
    expect(AVATAR_STYLES).toHaveLength(10);
  });

  it('every entry is a non-empty string', () => {
    AVATAR_STYLES.forEach((style) => {
      expect(typeof style).toBe('string');
      expect(style.length).toBeGreaterThan(0);
    });
  });

  it('all entries are unique', () => {
    expect(new Set(AVATAR_STYLES).size).toBe(AVATAR_STYLES.length);
  });
});

// ─── STATUS_STACK ─────────────────────────────────────────────────────────────

describe('STATUS_STACK', () => {
  it('defines completed, pending and missed keys', () => {
    expect(Object.keys(STATUS_STACK)).toEqual(['completed', 'pending', 'missed']);
  });

  it('each entry has a label and a fill', () => {
    ['completed', 'pending', 'missed'].forEach((key) => {
      expect(STATUS_STACK[key]).toHaveProperty('label');
      expect(STATUS_STACK[key]).toHaveProperty('fill');
    });
  });

  it('labels match OVERVIEW_STATUS_META labels', () => {
    expect(STATUS_STACK.completed.label).toBe(OVERVIEW_STATUS_META.completed.label);
    expect(STATUS_STACK.pending.label).toBe(OVERVIEW_STATUS_META.pending.label);
    expect(STATUS_STACK.missed.label).toBe(OVERVIEW_STATUS_META.missed.label);
  });

  it('fills match CHART_STATUS_COLORS', () => {
    expect(STATUS_STACK.completed.fill).toBe(CHART_STATUS_COLORS.completed);
    expect(STATUS_STACK.pending.fill).toBe(CHART_STATUS_COLORS.pending);
    expect(STATUS_STACK.missed.fill).toBe(CHART_STATUS_COLORS.missed);
  });
});

// ─── DEPENDENT_COST_TYPES ─────────────────────────────────────────────────────

describe('DEPENDENT_COST_TYPES', () => {
  it('contains exactly five entries', () => {
    expect(DEPENDENT_COST_TYPES).toHaveLength(5);
  });

  it('keys are in the correct order: employee, spouse, father, mother, children', () => {
    expect(DEPENDENT_COST_TYPES.map((d) => d.key)).toEqual([
      'employee',
      'spouse',
      'father',
      'mother',
      'children',
    ]);
  });

  it('each entry has a key and a label', () => {
    DEPENDENT_COST_TYPES.forEach((entry) => {
      expect(entry).toHaveProperty('key');
      expect(entry).toHaveProperty('label');
    });
  });

  it('employee label is "Employee (Self)"', () => {
    expect(DEPENDENT_COST_TYPES[0].label).toBe('Employee (Self)');
  });

  it('all keys are unique', () => {
    const keys = DEPENDENT_COST_TYPES.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('all labels are non-empty strings', () => {
    DEPENDENT_COST_TYPES.forEach(({ label }) => {
      expect(typeof label).toBe('string');
      expect(label.length).toBeGreaterThan(0);
    });
  });

  it('all keys match DEP_COLORS keys', () => {
    DEPENDENT_COST_TYPES.forEach(({ key }) => {
      expect(DEP_COLORS).toHaveProperty(key);
    });
  });
});

// ─── REPORT_DEFS ──────────────────────────────────────────────────────────────

describe('REPORT_DEFS', () => {
  it('defines batch and consolidated report keys', () => {
    expect(Object.keys(REPORT_DEFS)).toEqual(['batch', 'consolidated']);
  });

  it.each(['batch', 'consolidated'])(
    '%s report has title, description, icon and includes',
    (key) => {
      const report = REPORT_DEFS[key];
      expect(report).toHaveProperty('title');
      expect(report).toHaveProperty('description');
      expect(report).toHaveProperty('icon');
      expect(report).toHaveProperty('includes');
    }
  );

  it('batch report title is "Batch report"', () => {
    expect(REPORT_DEFS.batch.title).toBe('Batch report');
  });

  it('consolidated report title is "Consolidated report"', () => {
    expect(REPORT_DEFS.consolidated.title).toBe('Consolidated report');
  });

  it('batch includes array has four entries', () => {
    expect(REPORT_DEFS.batch.includes).toHaveLength(4);
  });

  it('consolidated includes array has four entries', () => {
    expect(REPORT_DEFS.consolidated.includes).toHaveLength(4);
  });

  it('all includes entries are non-empty strings', () => {
    [...REPORT_DEFS.batch.includes, ...REPORT_DEFS.consolidated.includes].forEach((item) => {
      expect(typeof item).toBe('string');
      expect(item.length).toBeGreaterThan(0);
    });
  });

  it('batch report icon is a valid React component (non-null)', () => {
    // Lucide icons are React.forwardRef objects, not plain functions
    expect(REPORT_DEFS.batch.icon).toBeTruthy();
  });

  it('consolidated report icon is a valid React component (non-null)', () => {
    expect(REPORT_DEFS.consolidated.icon).toBeTruthy();
  });

  it('batch and consolidated use different icon components', () => {
    expect(REPORT_DEFS.batch.icon).not.toBe(REPORT_DEFS.consolidated.icon);
  });
});

// ─── DOC_ICONS ────────────────────────────────────────────────────────────────

describe('DOC_ICONS', () => {
  const KNOWN_TYPES = [
    'Policy Document',
    'Service Agreement',
    'Enrollment Form',
    'Claims Guide',
    'Other',
  ];

  it('defines exactly five document type keys', () => {
    expect(Object.keys(DOC_ICONS)).toHaveLength(5);
  });

  it.each(KNOWN_TYPES)('"%s" key is present', (type) => {
    expect(DOC_ICONS).toHaveProperty(type);
  });

  it.each(KNOWN_TYPES)('"%s" maps to a valid React component (non-null)', (type) => {
    // Lucide icons are React.forwardRef objects, not plain functions
    expect(DOC_ICONS[type]).toBeTruthy();
  });

  it('"Policy Document" uses a different icon than "Other"', () => {
    expect(DOC_ICONS['Policy Document']).not.toBe(DOC_ICONS['Other']);
  });
});
