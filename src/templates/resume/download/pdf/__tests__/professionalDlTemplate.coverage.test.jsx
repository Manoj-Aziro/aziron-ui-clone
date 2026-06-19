import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Stub @react-pdf/renderer with lightweight DOM elements so JSX renders in jsdom.
vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }) => <div data-testid="pdf-document">{children}</div>,
  Page: ({ children }) => <div data-testid="pdf-page">{children}</div>,
  Text: ({ children }) => <span>{children}</span>,
  View: ({ children }) => <div>{children}</div>,
  Image: ({ src, alt }) => <img data-testid="pdf-image" src={src} alt={alt} />,
  StyleSheet: { create: (styles) => styles },
}));

vi.mock('@/assets/png/aziroSymbol.png?inline', () => ({ default: 'mock-logo' }));

import professionalDlTemplate from '../professionalDlTemplate';

const Comp = professionalDlTemplate;

describe('professionalDlTemplate - section type branches', () => {
  it('renders keyValue section skipping falsy values', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Anna' } },
            {
              id: 'details',
              type: 'keyValue',
              title: 'Details',
              data: { Email: 'a@b.com', Phone: '', City: null, Country: 'US' },
            },
          ],
        }}
      />
    );

    // Truthy entries are rendered with "key: " label.
    expect(screen.getByText('Email:')).toBeInTheDocument();
    expect(screen.getByText('a@b.com')).toBeInTheDocument();
    expect(screen.getByText('Country:')).toBeInTheDocument();
    expect(screen.getByText('US')).toBeInTheDocument();
    // Falsy values (empty string, null) are skipped -> their labels never render.
    expect(screen.queryByText('Phone:')).not.toBeInTheDocument();
    expect(screen.queryByText('City:')).not.toBeInTheDocument();
  });

  it('returns null from KeyValueSection when data is not an object', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Bob' } },
            { id: 'bad-kv', type: 'keyValue', title: 'BadKV', data: 'not-an-object' },
          ],
        }}
      />
    );

    // Section title still renders but no key/value content from the invalid data.
    expect(screen.getByText('BadKV')).toBeInTheDocument();
    expect(screen.queryByText('not-an-object')).not.toBeInTheDocument();
  });

  it('returns null from ParagraphSection when data is not a string', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Cara' } },
            { id: 'bad-para', type: 'paragraph', title: 'BadPara', data: { not: 'string' } },
          ],
        }}
      />
    );

    expect(screen.getByText('BadPara')).toBeInTheDocument();
  });

  it('renders timeline with start/end dates, description and highlights', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Dan' } },
            {
              id: 'exp',
              type: 'timeline',
              title: 'Experience',
              data: [
                {
                  title: 'Engineer',
                  organization: 'Acme',
                  startDate: '2020',
                  endDate: '2022',
                  description: 'Did engineering work',
                  highlights: ['Shipped X', 'Improved Y'],
                },
              ],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Engineer')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Did engineering work')).toBeInTheDocument();
    // Date string with start and end (rendered as a single combined Text node).
    expect(screen.getByText((c) => c.includes('2020') && c.includes('- 2022'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('Shipped X'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('Improved Y'))).toBeInTheDocument();
  });

  it('renders timeline with only startDate (no endDate), no org, no description', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Eve' } },
            {
              id: 'exp2',
              type: 'timeline',
              title: 'History',
              data: [{ title: 'Intern', startDate: '2019' }, { title: 'NoDates' }],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Intern')).toBeInTheDocument();
    expect(screen.getByText('NoDates')).toBeInTheDocument();
    // Only startDate present: combined node contains 2019 but no trailing range.
    expect(screen.getByText((c) => c.includes('2019'))).toBeInTheDocument();
  });

  it('returns null from TimelineSection when data is not an array', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Finn' } },
            { id: 'bad-tl', type: 'timeline', title: 'BadTimeline', data: 'nope' },
          ],
        }}
      />
    );

    expect(screen.getByText('BadTimeline')).toBeInTheDocument();
  });

  it('renders grouped TagsSection with title and joined highlights', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Gus' } },
            {
              id: 'skills',
              type: 'tags',
              title: 'Skills',
              data: [
                { title: 'Frontend', highlights: ['React', 'Vue'] },
                { title: 'Backend', highlights: ['Node', 'Go'] },
              ],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Frontend:')).toBeInTheDocument();
    expect(screen.getByText('React, Vue')).toBeInTheDocument();
    expect(screen.getByText('Backend:')).toBeInTheDocument();
    expect(screen.getByText('Node, Go')).toBeInTheDocument();
  });

  it('renders ungrouped TagsSection as a comma-separated list', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Gwen' } },
            { id: 'langs', type: 'tags', title: 'Languages', data: ['English', 'French'] },
          ],
        }}
      />
    );

    expect(screen.getByText('English, French')).toBeInTheDocument();
  });

  it('returns null from TagsSection when data is not an array', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Hank' } },
            { id: 'bad-tags', type: 'tags', title: 'BadTags', data: 'oops' },
          ],
        }}
      />
    );

    expect(screen.getByText('BadTags')).toBeInTheDocument();
  });

  it('renders ListSection with string items and object items', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Ivy' } },
            {
              id: 'certs',
              type: 'list',
              title: 'Certifications',
              data: [
                'Plain cert',
                { name: 'AWS', issuer: 'Amazon', date: '2021' },
                { name: 'OnlyName' },
              ],
            },
          ],
        }}
      />
    );

    expect(screen.getByText((c) => c.includes('Plain cert'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('AWS - Amazon - 2021'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('OnlyName'))).toBeInTheDocument();
  });

  it('returns null from ListSection when data is not an array', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Jed' } },
            { id: 'bad-list', type: 'list', title: 'BadList', data: 42 },
          ],
        }}
      />
    );

    expect(screen.getByText('BadList')).toBeInTheDocument();
  });
});

describe('professionalDlTemplate - main template branches', () => {
  it('falls back to metadata.author when contact Name is absent', () => {
    render(
      <Comp
        documentData={{
          metadata: { author: 'Author Person' },
          sections: [{ id: 'contact', type: 'keyValue', data: {} }],
        }}
      />
    );

    expect(screen.getByText('AUTHOR PERSON')).toBeInTheDocument();
  });

  it("falls back to 'DOCUMENT' when no name nor author present", () => {
    render(
      <Comp
        documentData={{
          sections: [{ id: 'summary', type: 'paragraph', title: 'Summary', data: 'x' }],
        }}
      />
    );

    expect(screen.getByText('DOCUMENT')).toBeInTheDocument();
  });

  it('finds contact info via personal-info section id', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'personal-info', type: 'keyValue', data: { Name: 'Personal Info Name' } },
          ],
        }}
      />
    );

    expect(screen.getByText('PERSONAL INFO NAME')).toBeInTheDocument();
  });

  it('hides sections whose visible flag is false', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Kim' } },
            {
              id: 'hidden',
              type: 'paragraph',
              title: 'HiddenSection',
              data: 'secret',
              visible: false,
            },
            {
              id: 'shown',
              type: 'paragraph',
              title: 'ShownSection',
              data: 'public',
              visible: true,
            },
          ],
        }}
      />
    );

    expect(screen.queryByText('HiddenSection')).not.toBeInTheDocument();
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    expect(screen.getByText('ShownSection')).toBeInTheDocument();
    expect(screen.getByText('public')).toBeInTheDocument();
  });

  it('renders a section without a title (no sectionTitle)', () => {
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'Leo' } },
            { id: 'untitled', type: 'paragraph', data: 'no title body' },
          ],
        }}
      />
    );

    expect(screen.getByText('no title body')).toBeInTheDocument();
  });

  it('uses default empty arrays/objects when documentData has no sections', () => {
    render(<Comp documentData={{}} />);

    // With no sections and no author, name falls back to DOCUMENT.
    expect(screen.getByText('DOCUMENT')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-image')).toHaveAttribute('src', 'mock-logo');
  });

  it('returns null when documentData is undefined', () => {
    expect(professionalDlTemplate({ documentData: undefined })).toBeNull();
  });
});
