import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ToolsList } from '../ToolsList';

describe('ToolsList', () => {
  it('renders empty message when no tools are available', () => {
    render(
      <ToolsList
        activeTile={{ tools: [] }}
        handleActiveFormSchema={vi.fn()}
        removeActiveFormSchema={vi.fn()}
      />
    );

    expect(screen.getByText('No tools found.')).toBeInTheDocument();
  });

  it('calls add/remove callbacks based on checked state', () => {
    const handleActiveFormSchema = vi.fn();
    const removeActiveFormSchema = vi.fn();

    render(
      <ToolsList
        activeTile={{
          tools: [
            { id: '1', name: 'send-email', description: 'Send message', defaultValue: false },
            { id: '2', name: 'fetch-data', description: 'Fetch records', defaultValue: true },
          ],
        }}
        handleActiveFormSchema={handleActiveFormSchema}
        removeActiveFormSchema={removeActiveFormSchema}
      />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    expect(handleActiveFormSchema).toHaveBeenCalledWith(
      expect.objectContaining({ id: '1', name: 'send-email' })
    );
    expect(removeActiveFormSchema).toHaveBeenCalledWith(
      expect.objectContaining({ id: '2', name: 'fetch-data' })
    );
  });
});
