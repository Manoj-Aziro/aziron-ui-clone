import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SearchBar } from '../SearchBar';

vi.mock('lucide-react', () => ({
  Search: () => <span data-testid="search-icon" />,
  X: () => <span data-testid="x-icon" />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

describe('SearchBar', () => {
  it('renders a search input with placeholder', () => {
    render(<SearchBar value="" onChange={vi.fn()} showClearButton={false} />);
    expect(screen.getByPlaceholderText('Search employees…')).toBeInTheDocument();
  });

  it('renders the search icon', () => {
    render(<SearchBar value="" onChange={vi.fn()} showClearButton={false} />);
    expect(screen.getByTestId('search-icon')).toBeInTheDocument();
  });

  it('reflects the current value in the input', () => {
    render(<SearchBar value="alice" onChange={vi.fn()} showClearButton={false} />);
    expect(screen.getByRole('searchbox')).toHaveValue('alice');
  });

  it('calls onChange with new value when user types', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SearchBar value="" onChange={onChange} showClearButton={false} />);
    await user.type(screen.getByRole('searchbox'), 'b');
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('shows "Clear filter" button when showClearButton is true and onClear is provided', () => {
    render(
      <SearchBar value="test" onChange={vi.fn()} showClearButton onClear={vi.fn()} />
    );
    expect(screen.getByText(/clear filter/i)).toBeInTheDocument();
  });

  it('hides "Clear filter" button when showClearButton is false', () => {
    render(<SearchBar value="test" onChange={vi.fn()} showClearButton={false} onClear={vi.fn()} />);
    expect(screen.queryByText(/clear filter/i)).not.toBeInTheDocument();
  });

  it('hides "Clear filter" button when onClear is not provided', () => {
    render(<SearchBar value="test" onChange={vi.fn()} showClearButton />);
    expect(screen.queryByText(/clear filter/i)).not.toBeInTheDocument();
  });

  it('calls onClear when "Clear filter" button is clicked', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<SearchBar value="test" onChange={vi.fn()} showClearButton onClear={onClear} />);
    await user.click(screen.getByText(/clear filter/i));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
