import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { KnowledgeStep } from '../KnowledgeStep';

describe('KnowledgeStep', () => {
  const onFieldChange = vi.fn();

  const baseProps = {
    values: {
      enableKnowledge: false,
      primaryDataSource: 'none',
      knowledgeNotes: '',
    },
    errors: {},
    showValidation: false,
    onFieldChange,
  };

  it('updates checkbox, select, and textarea values', () => {
    render(<KnowledgeStep {...baseProps} />);

    const checkbox = screen.getByRole('checkbox', { name: /enable knowledge base access/i });
    fireEvent.click(checkbox);
    fireEvent.change(screen.getByLabelText('Primary data source'), {
      target: { value: 'documents' },
    });
    fireEvent.change(screen.getByLabelText('Guidance & guardrails'), {
      target: { value: 'Escalate if uncertain.' },
    });

    expect(onFieldChange).toHaveBeenCalledWith('enableKnowledge', true);
    expect(onFieldChange).toHaveBeenCalledWith('primaryDataSource', 'documents');
    expect(onFieldChange).toHaveBeenCalledWith('knowledgeNotes', 'Escalate if uncertain.');
  });

  it('renders validation errors when enabled', () => {
    render(
      <KnowledgeStep
        {...baseProps}
        showValidation
        errors={{
          primaryDataSource: 'Choose one source',
          knowledgeNotes: 'Add guidance notes',
        }}
      />
    );

    expect(screen.getByText('Choose one source')).toBeInTheDocument();
    expect(screen.getByText('Add guidance notes')).toBeInTheDocument();
    expect(screen.getByLabelText('Primary data source')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Guidance & guardrails')).toHaveAttribute('aria-invalid', 'true');
  });
});
