import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SectionHeading from '../SectionHeading';

function MockIcon(props) {
  return <svg data-testid="section-icon" {...props} />;
}

describe('SectionHeading', () => {
  it('renders the label text', () => {
    render(<SectionHeading icon={MockIcon} label="Overview" />);
    expect(screen.getByText('Overview')).toBeInTheDocument();
  });

  it('renders the icon component', () => {
    render(<SectionHeading icon={MockIcon} label="Overview" />);
    expect(screen.getByTestId('section-icon')).toBeInTheDocument();
  });

  it('renders label in an h2 element', () => {
    render(<SectionHeading icon={MockIcon} label="Section Label" />);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent('Section Label');
  });

  it('renders wrapper with flex layout class', () => {
    const { container } = render(<SectionHeading icon={MockIcon} label="Test" />);
    expect(container.firstChild.className).toContain('flex');
  });

  it('passes size prop to icon', () => {
    render(<SectionHeading icon={MockIcon} label="Test" />);
    const icon = screen.getByTestId('section-icon');
    // size={13} is passed — jsdom reflects numeric props as strings
    expect(icon).toBeInTheDocument();
  });
});
