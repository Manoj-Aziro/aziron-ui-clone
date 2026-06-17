import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../breadcrumb';

describe('Breadcrumb', () => {
  it('renders a full breadcrumb composition', () => {
    render(
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Home</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Current</BreadcrumbPage>
          </BreadcrumbItem>
          <BreadcrumbEllipsis />
        </BreadcrumbList>
      </Breadcrumb>
    );
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Current')).toBeInTheDocument();
  });

  it('renders BreadcrumbLink asChild', () => {
    render(
      <BreadcrumbLink asChild>
        <button type="button">Btn</button>
      </BreadcrumbLink>
    );
    expect(screen.getByRole('button', { name: 'Btn' })).toBeInTheDocument();
  });

  it('renders BreadcrumbSeparator with custom children', () => {
    render(<BreadcrumbSeparator className="sep">/</BreadcrumbSeparator>);
    expect(screen.getByText('/')).toBeInTheDocument();
  });

  it('forwards refs', () => {
    const ref = createRef();
    render(<Breadcrumb ref={ref} />);
    expect(ref.current).toBeTruthy();
  });
});
