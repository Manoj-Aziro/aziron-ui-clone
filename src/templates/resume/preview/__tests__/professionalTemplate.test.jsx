import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import professionalTemplate from '../professionalTemplate';

const styleConfig = {
  content: 'content',
  nameSection: 'nameSection',
  name: 'name',
  section: 'section',
  sectionTitle: 'sectionTitle',
  baseText: 'baseText',
  paragraph: 'paragraph',
  keyValueContainer: 'kv',
  timelineContainer: 'timelineContainer',
  timelineItem: 'timelineItem',
  timelineTitle: 'timelineTitle',
  timelineOrganization: 'timelineOrg',
  timelineDate: 'timelineDate',
  timelineDescription: 'timelineDesc',
  list: 'list',
  listItem: 'listItem',
  tagsGroupContainer: 'tagsGroupContainer',
  cardsContainer: 'cardsContainer',
  card: 'card',
  cardTitle: 'cardTitle',
  tagsContainer: 'tagsContainer',
  tag: 'tag',
  cardMetadata: 'cardMetadata',
  cardMetadataItem: 'cardMetadataItem',
};

describe('professionalTemplate preview', () => {
  it('returns null for missing documentData/sections', () => {
    expect(professionalTemplate({ documentData: null, styleConfig })).toBeNull();
    expect(professionalTemplate({ documentData: {}, styleConfig })).toBeNull();
  });

  it('renders name fallback and multiple section types', () => {
    const documentData = {
      metadata: { author: 'Jane Doe' },
      sections: [
        {
          id: 'contact',
          type: 'keyValue',
          title: 'Contact',
          data: { Name: 'John Smith', Email: 'a@b.com' },
        },
        { id: 'summary', type: 'paragraph', title: 'Summary', data: 'Short bio' },
        {
          id: 'exp',
          type: 'timeline',
          title: 'Experience',
          data: [
            {
              title: 'Engineer',
              organization: 'Aziron',
              startDate: '2020',
              endDate: '2022',
              description: 'Built things',
              highlights: ['Did X'],
            },
          ],
        },
        {
          id: 'skills',
          type: 'tags',
          title: 'Skills',
          data: [{ title: 'Frontend', highlights: ['React', 'Vite'] }],
        },
        {
          id: 'certs',
          type: 'list',
          title: 'Certifications',
          data: [{ name: 'Cert A', issuer: 'Org', date: '2024' }],
        },
        {
          id: 'projects',
          type: 'cards',
          title: 'Projects',
          data: [{ title: 'Proj', description: 'Desc', tags: ['A'], metadata: { role: 'Lead' } }],
        },
      ],
    };

    const Comp = professionalTemplate;
    render(<Comp documentData={documentData} styleConfig={styleConfig} />);

    expect(screen.getByRole('heading', { name: 'JOHN SMITH' })).toBeInTheDocument();
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Short bio')).toBeInTheDocument();
    expect(screen.getByText('Engineer')).toBeInTheDocument();
    expect(screen.getByText('Aziron')).toBeInTheDocument();
    expect(screen.getByText('Did X')).toBeInTheDocument();
    expect(screen.getByText('Frontend:')).toBeInTheDocument();
    expect(screen.getByText('React, Vite')).toBeInTheDocument();
    expect(screen.getByText('Cert A')).toBeInTheDocument();
    expect(screen.getByText('Proj')).toBeInTheDocument();
    expect(screen.getByText('role: Lead')).toBeInTheDocument();
  });

  it('renders unsupported section type message', () => {
    const Comp = professionalTemplate;
    render(
      <Comp
        documentData={{
          metadata: {},
          sections: [{ id: 'x', type: 'unknown-type', title: 'X', data: 'Y' }],
        }}
        styleConfig={styleConfig}
      />
    );

    expect(screen.getByText('Unsupported section type: unknown-type')).toBeInTheDocument();
  });

  it('keeps timeline entries and highlights mounted when non-identity timeline fields change', () => {
    const Comp = professionalTemplate;
    const documentData = {
      metadata: { author: 'Jane Doe' },
      sections: [
        {
          id: 'exp',
          type: 'timeline',
          title: 'Experience',
          data: [
            {
              title: 'Engineer',
              organization: 'Aziron',
              startDate: '2020',
              endDate: '2022',
              description: 'Built things',
              highlights: ['Delivered platform'],
            },
          ],
        },
      ],
    };

    const { rerender } = render(<Comp documentData={documentData} styleConfig={styleConfig} />);
    const timelineEntry = screen.getByTestId('resume-timeline-entry-0');
    const highlight = screen.getByText('Delivered platform');

    rerender(
      <Comp
        documentData={{
          ...documentData,
          sections: [
            {
              ...documentData.sections[0],
              data: [
                {
                  ...documentData.sections[0].data[0],
                  description: 'Built better things',
                },
              ],
            },
          ],
        }}
        styleConfig={styleConfig}
      />
    );

    expect(screen.getByTestId('resume-timeline-entry-0')).toBe(timelineEntry);
    expect(screen.getByText('Delivered platform')).toBe(highlight);
    expect(screen.getByText('Built better things')).toBeInTheDocument();
  });
});
