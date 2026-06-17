import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import {
  NavBarRenderer,
  SideBarRenderer,
  BreadcrumbRenderer,
  PaginationRenderer,
  StepperRenderer,
} from '../navigation';

describe('NavBarRenderer', () => {
  it('renders brand from props.brand and link with internal href (no target/rel)', () => {
    const element = {
      props: {
        brand: 'Acme',
        links: [{ label: 'Home', href: '/home' }],
      },
    };
    const { container } = render(<NavBarRenderer element={element} />);

    expect(screen.getByText('Acme')).toBeInTheDocument();
    const link = screen.getByText('Home');
    expect(link).toHaveAttribute('href', '/home');
    // internal href -> no target / rel
    expect(link).not.toHaveAttribute('target');
    expect(link).not.toHaveAttribute('rel');
    expect(container.querySelector('nav')).toBeInTheDocument();
  });

  it('renders external link with target=_blank and rel=noreferrer', () => {
    const element = {
      props: {
        title: 'BrandFromTitle',
        items: [{ text: 'External', url: 'https://example.com' }],
      },
    };
    render(<NavBarRenderer element={element} />);

    // brand falls back to props.title
    expect(screen.getByText('BrandFromTitle')).toBeInTheDocument();
    const link = screen.getByText('External');
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('falls back brand to props.name and uses default href "#" when none provided', () => {
    const element = {
      props: {
        name: 'BrandFromName',
        links: [{ label: 'NoHref' }],
      },
    };
    render(<NavBarRenderer element={element} />);

    expect(screen.getByText('BrandFromName')).toBeInTheDocument();
    const link = screen.getByText('NoHref');
    expect(link).toHaveAttribute('href', '#');
    expect(link).not.toHaveAttribute('target');
  });

  it('uses the link value itself as label when it is a primitive string', () => {
    const element = {
      props: {
        links: ['JustText'],
      },
    };
    render(<NavBarRenderer element={element} />);

    const link = screen.getByText('JustText');
    // string link has no href -> defaults to '#'
    expect(link).toHaveAttribute('href', '#');
  });

  it('omits brand span when no brand/title/name and renders no links for empty/missing data', () => {
    const { container } = render(<NavBarRenderer element={{ props: {} }} />);

    const nav = container.querySelector('nav');
    expect(nav).toBeInTheDocument();
    // no brand span
    expect(nav.querySelector('span')).toBeNull();
    // no links
    expect(nav.querySelectorAll('a')).toHaveLength(0);
  });

  it('renders children inside nav and handles missing/null element gracefully', () => {
    const { container } = render(
      <NavBarRenderer element={null}>
        <button type="button">child-btn</button>
      </NavBarRenderer>,
    );
    const nav = container.querySelector('nav');
    expect(within(nav).getByText('child-btn')).toBeInTheDocument();
  });
});

describe('SideBarRenderer', () => {
  it('renders an aside wrapping children', () => {
    const { container } = render(
      <SideBarRenderer>
        <span>side-content</span>
      </SideBarRenderer>,
    );
    const aside = container.querySelector('aside');
    expect(aside).toBeInTheDocument();
    expect(within(aside).getByText('side-content')).toBeInTheDocument();
  });
});

describe('BreadcrumbRenderer', () => {
  it('joins item labels with " / " using label and primitive fallback', () => {
    const element = {
      props: {
        items: [{ label: 'A' }, 'B', { label: 'C' }],
      },
    };
    render(<BreadcrumbRenderer element={element} />);
    expect(screen.getByText('A / B / C')).toBeInTheDocument();
  });

  it('renders empty string when items missing', () => {
    const { container } = render(<BreadcrumbRenderer element={{ props: {} }} />);
    const div = container.querySelector('div');
    expect(div).toBeInTheDocument();
    expect(div.textContent).toBe('');
  });
});

describe('PaginationRenderer', () => {
  it('renders provided page and totalPages', () => {
    render(<PaginationRenderer element={{ props: { page: 3, totalPages: 9 } }} />);
    expect(screen.getByText('Page 3 of 9')).toBeInTheDocument();
  });

  it('defaults page and totalPages to 1 when missing', () => {
    render(<PaginationRenderer element={{ props: {} }} />);
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });
});

describe('StepperRenderer', () => {
  it('renders steps with label objects and primitive fallback', () => {
    const element = {
      props: {
        steps: [{ label: 'Step One' }, 'Step Two'],
      },
    };
    render(<StepperRenderer element={element} />);
    expect(screen.getByText('Step One')).toBeInTheDocument();
    expect(screen.getByText('Step Two')).toBeInTheDocument();
  });

  it('renders nothing for missing steps', () => {
    const { container } = render(<StepperRenderer element={{ props: {} }} />);
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });
});
