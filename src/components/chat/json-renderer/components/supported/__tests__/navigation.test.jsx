import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  NavBarRenderer,
  SideBarRenderer,
  BreadcrumbRenderer,
  PaginationRenderer,
  StepperRenderer,
} from '../navigation';

const el = (props) => ({ props });

describe('navigation renderers', () => {
  it('NavBarRenderer renders brand and links', () => {
    render(
      <NavBarRenderer
        element={el({
          brand: 'Brand',
          links: [
            { label: 'Home', href: 'https://x.com' },
            { href: '/rel' },
            'Plain',
          ],
        })}
      >
        extra
      </NavBarRenderer>
    );
    expect(screen.getByText('Brand')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('target', '_blank');
    expect(screen.getByText('extra')).toBeInTheDocument();
    expect(screen.getByText('Plain')).toBeInTheDocument();
  });

  it('NavBarRenderer renders without brand', () => {
    const { container } = render(<NavBarRenderer element={el({})} />);
    expect(container.querySelector('nav')).toBeTruthy();
  });

  it('SideBarRenderer renders children', () => {
    render(<SideBarRenderer>side</SideBarRenderer>);
    expect(screen.getByText('side')).toBeInTheDocument();
  });

  it('BreadcrumbRenderer joins labels', () => {
    render(<BreadcrumbRenderer element={el({ items: [{ label: 'A' }, 'B'] })} />);
    expect(screen.getByText('A / B')).toBeInTheDocument();
  });

  it('PaginationRenderer renders page info', () => {
    render(<PaginationRenderer element={el({ page: 2, totalPages: 5 })} />);
    expect(screen.getByText('Page 2 of 5')).toBeInTheDocument();
  });

  it('PaginationRenderer uses defaults', () => {
    render(<PaginationRenderer element={el({})} />);
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('StepperRenderer renders steps', () => {
    render(<StepperRenderer element={el({ steps: [{ label: 'One' }, 'Two'] })} />);
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
  });
});
