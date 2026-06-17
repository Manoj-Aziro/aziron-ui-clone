import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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

describe('professionalDlTemplate PDF', () => {
  it('returns null when documentData is missing', () => {
    expect(professionalDlTemplate({ documentData: null })).toBeNull();
  });

  it('renders sections and name using contact Name and default logo', () => {
    const Comp = professionalDlTemplate;

    render(
      <Comp
        documentData={{
          metadata: { author: 'Fallback Name' },
          sections: [
            { id: 'contact', type: 'keyValue', data: { Name: 'John Doe' } },
            { id: 'summary', type: 'paragraph', title: 'Summary', data: 'Hello world' },
            { id: 'tags', type: 'tags', title: 'Skills', data: ['React', 'JS'] },
            {
              id: 'timeline',
              type: 'timeline',
              title: 'Experience',
              data: [{ title: 'Dev', organization: 'Aziron', highlights: ['Built features'] }],
            },
          ],
        }}
      />
    );

    expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-page')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-image')).toHaveAttribute('src', 'mock-logo');
    expect(screen.getByText('JOHN DOE')).toBeInTheDocument();
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Hello world')).toBeInTheDocument();
    expect(screen.getByText('React, JS')).toBeInTheDocument();
    expect(screen.getByText('Dev')).toBeInTheDocument();
    expect(screen.getByText('Aziron')).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes('Built features'))).toBeInTheDocument();
  });

  it('uses custom header logo when provided', () => {
    const Comp = professionalDlTemplate;

    render(
      <Comp
        documentData={{
          header: { logo: 'custom-logo' },
          sections: [{ id: 'contact', type: 'keyValue', data: { Name: 'Jane' } }],
        }}
      />
    );

    expect(screen.getByTestId('pdf-image')).toHaveAttribute('src', 'custom-logo');
  });

  it('falls back to DOCUMENT name when no contact name or author', () => {
    const Comp = professionalDlTemplate;
    render(<Comp documentData={{ sections: [] }} />);
    expect(screen.getByText('DOCUMENT')).toBeInTheDocument();
  });

  it('renders keyValue, list and grouped tags, skipping empty values and hidden sections', () => {
    const Comp = professionalDlTemplate;
    render(
      <Comp
        documentData={{
          sections: [
            {
              id: 'kv',
              type: 'keyValue',
              title: 'Details',
              data: { Role: 'Engineer', Blank: '' },
            },
            {
              id: 'tagsGrouped',
              type: 'tags',
              title: 'Skills',
              data: [{ title: 'Frontend', highlights: ['React', 'Vue'] }],
            },
            {
              id: 'certs',
              type: 'list',
              title: 'Certifications',
              data: [{ name: 'AWS', issuer: 'Amazon', date: '2024' }, 'Plain Cert'],
            },
            {
              id: 'hidden',
              type: 'paragraph',
              title: 'Hidden Section',
              visible: false,
              data: 'should not render',
            },
          ],
        }}
      />
    );

    // keyValue renders Role but skips Blank (empty value)
    expect(screen.getByText('Role:')).toBeInTheDocument();
    expect(screen.queryByText('Blank:')).not.toBeInTheDocument();
    // grouped tags
    expect(screen.getByText('Frontend:')).toBeInTheDocument();
    expect(screen.getByText('React, Vue')).toBeInTheDocument();
    // list object + string item
    expect(screen.getByText((c) => c.includes('AWS - Amazon - 2024'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('Plain Cert'))).toBeInTheDocument();
    // hidden section is filtered out
    expect(screen.queryByText('Hidden Section')).not.toBeInTheDocument();
  });

  it('renders timeline with dates and skips org/highlights when absent', () => {
    const Comp = professionalDlTemplate;
    render(
      <Comp
        documentData={{
          sections: [
            {
              id: 'exp',
              type: 'timeline',
              title: 'Experience',
              data: [
                {
                  title: 'With Dates',
                  organization: 'Aziron',
                  startDate: '2020',
                  endDate: '2022',
                  description: 'Desc here',
                  highlights: ['H1', 'H2'],
                },
                {
                  title: 'No Org No Dates',
                },
                {
                  title: 'Start Only',
                  startDate: '2019',
                },
              ],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('With Dates')).toBeInTheDocument();
    expect(screen.getByText('Aziron')).toBeInTheDocument();
    expect(screen.getByText('Desc here')).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('H1'))).toBeInTheDocument();
    expect(screen.getByText('No Org No Dates')).toBeInTheDocument();
    expect(screen.getByText('Start Only')).toBeInTheDocument();
  });

  it('renders section components as null for invalid data shapes', () => {
    const Comp = professionalDlTemplate;
    render(
      <Comp
        documentData={{
          sections: [
            { id: 'kvBad', type: 'keyValue', title: 'KVBad', data: null },
            { id: 'paraBad', type: 'paragraph', title: 'ParaBad', data: 42 },
            { id: 'tlBad', type: 'timeline', title: 'TLBad', data: 'not-array' },
            { id: 'tagsBad', type: 'tags', title: 'TagsBad', data: 'not-array' },
            { id: 'listBad', type: 'list', title: 'ListBad', data: null },
          ],
        }}
      />
    );

    // Titles still render even though section bodies are null
    expect(screen.getByText('KVBad')).toBeInTheDocument();
    expect(screen.getByText('ParaBad')).toBeInTheDocument();
    expect(screen.getByText('TLBad')).toBeInTheDocument();
    expect(screen.getByText('TagsBad')).toBeInTheDocument();
    expect(screen.getByText('ListBad')).toBeInTheDocument();
  });
});
