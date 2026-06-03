/**
 * Shared resume section payloads for E2E template tests.
 *
 * Each export is a complete documentData object targeting a specific
 * section type. Tests use temperature=0 + a literal-JSON system prompt
 * so the LLM returns exactly this payload — no non-determinism.
 *
 * PROFESSIONAL_FULL contains every section type in one payload; use it
 * when you need to test the full template in a single agent call.
 */

export const PROFESSIONAL_FULL = {
  metadata: {
    viewType: 'preview',
    type: 'resume',
    title: 'E2E Professional CV',
    filename: 'e2e-professional-cv.pdf',
  },
  sections: [
    {
      id: 'contact',
      type: 'keyValue',
      title: 'Contact Information',
      visible: true,
      data: {
        Name: 'E2E Test User',
        Email: 'e2e@example.com',
        Phone: '+1-555-0000',
        Location: 'Test City, TC',
      },
    },
    {
      id: 'summary',
      type: 'paragraph',
      title: 'Professional Summary',
      visible: true,
      data: 'Experienced E2E test engineer with a proven track record of writing deterministic Playwright suites.',
    },
    {
      id: 'experience',
      type: 'timeline',
      title: 'Work Experience',
      visible: true,
      data: [
        {
          title: 'Senior Test Engineer',
          organization: 'Acme Corp',
          startDate: '2020',
          endDate: '2023',
          description: 'Led E2E automation for the flagship product.',
          highlights: ['Reduced flaky tests by 80%', 'Introduced page object pattern'],
        },
        {
          title: 'QA Engineer',
          organization: 'Beta Inc',
          startDate: '2018',
          endDate: '2020',
          description: 'Built initial Playwright test suite.',
        },
      ],
    },
    {
      id: 'skills',
      type: 'tags',
      title: 'Skills',
      visible: true,
      data: ['JavaScript', 'Playwright', 'React', 'TypeScript'],
    },
    {
      id: 'skills-grouped',
      type: 'tags',
      title: 'Skills (Grouped)',
      visible: true,
      data: [
        { title: 'Frontend', highlights: ['React', 'TypeScript', 'CSS'] },
        { title: 'Testing',  highlights: ['Playwright', 'Vitest', 'Jest'] },
      ],
    },
    {
      id: 'certifications',
      type: 'list',
      title: 'Certifications',
      visible: true,
      data: [
        { name: 'AWS Certified Developer', issuer: 'Amazon', date: '2022' },
        { name: 'ISTQB Foundation', issuer: 'ISTQB', date: '2019' },
      ],
    },
    {
      id: 'projects',
      type: 'cards',
      title: 'Projects',
      visible: true,
      data: [
        {
          title: 'E2E Test Suite',
          description: 'End-to-end Playwright suite covering all critical user paths.',
          tags: ['Playwright', 'CI/CD'],
          metadata: { Status: 'Active', Stars: '42' },
        },
        {
          title: 'Coverage Dashboard',
          description: 'Istanbul/nyc coverage dashboard with JSON-summary integration.',
          tags: ['Istanbul', 'Node.js'],
        },
      ],
    },
    {
      id: 'hidden-section',
      type: 'paragraph',
      title: 'Hidden Section',
      visible: false,
      data: 'This section must not appear in the rendered document.',
    },
  ],
};
