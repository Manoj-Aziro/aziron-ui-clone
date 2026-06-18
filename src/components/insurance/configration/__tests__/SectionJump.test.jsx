import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SectionJumpNav from '../SectionJump';

describe('SectionJumpNav', () => {
  it('renders all the section jump buttons', () => {
    render(<SectionJumpNav />);
    expect(screen.getByText('Insurer & contacts')).toBeInTheDocument();
    expect(screen.getByText('Default coverage')).toBeInTheDocument();
    expect(screen.getByText('Premium by age')).toBeInTheDocument();
  });

  it('scrolls to the section when present in the DOM', () => {
    const target = document.createElement('div');
    target.id = 'section-premium';
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;
    document.body.appendChild(target);

    render(<SectionJumpNav />);
    fireEvent.click(screen.getByText('Premium by age'));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    document.body.removeChild(target);
  });

  it('does not throw when the target section is missing', () => {
    render(<SectionJumpNav />);
    expect(() => fireEvent.click(screen.getByText('Insurer & contacts'))).not.toThrow();
  });
});
