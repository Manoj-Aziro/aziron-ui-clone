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
});
