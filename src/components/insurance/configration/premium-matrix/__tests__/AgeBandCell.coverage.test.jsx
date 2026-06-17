import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AgeBandCell from '../AgeBandCell';

describe('AgeBandCell', () => {
  describe('display (non-editing) mode', () => {
    it('renders the age range and edit button by default', () => {
      render(<AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} />);
      expect(screen.getByText('18–30 yrs')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Edit age band 18–30' })
      ).toBeInTheDocument();
    });

    it('calls onStartEdit when the edit button is clicked', () => {
      const onStartEdit = vi.fn();
      render(
        <AgeBandCell band={{ ageFrom: 0, ageTo: 17 }} onStartEdit={onStartEdit} />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Edit age band 0–17' }));
      expect(onStartEdit).toHaveBeenCalledTimes(1);
    });

    it('hides the edit button when showEditButton is false', () => {
      render(
        <AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} showEditButton={false} />
      );
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByText('18–30 yrs')).toBeInTheDocument();
    });

    it('applies the dimmed opacity class when dimmed is true', () => {
      const { container } = render(
        <AgeBandCell band={{ ageFrom: 31, ageTo: 40 }} dimmed />
      );
      expect(container.firstChild).toHaveClass('opacity-50');
    });

    it('does not apply the dimmed class when dimmed is false', () => {
      const { container } = render(
        <AgeBandCell band={{ ageFrom: 31, ageTo: 40 }} dimmed={false} />
      );
      expect(container.firstChild).not.toHaveClass('opacity-50');
    });

    it('does not throw when clicking edit with default no-op handler', () => {
      render(<AgeBandCell band={{ ageFrom: 41, ageTo: 50 }} />);
      expect(() =>
        fireEvent.click(
          screen.getByRole('button', { name: 'Edit age band 41–50' })
        )
      ).not.toThrow();
    });
  });

  describe('editing mode', () => {
    it('renders min/max inputs, save and cancel buttons', () => {
      render(
        <AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} editing />
      );
      expect(screen.getByLabelText('Minimum age')).toHaveValue(18);
      expect(screen.getByLabelText('Maximum age')).toHaveValue(30);
      expect(
        screen.getByRole('button', { name: 'Save age band' })
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });

    it('calls onChange with numeric ageFrom when min input changes', () => {
      const onChange = vi.fn();
      render(
        <AgeBandCell
          band={{ ageFrom: 18, ageTo: 30 }}
          editing
          onChange={onChange}
        />
      );
      fireEvent.change(screen.getByLabelText('Minimum age'), {
        target: { value: '25' },
      });
      expect(onChange).toHaveBeenCalledWith({ ageFrom: 25 });
    });

    it('calls onChange with numeric ageTo when max input changes', () => {
      const onChange = vi.fn();
      render(
        <AgeBandCell
          band={{ ageFrom: 18, ageTo: 30 }}
          editing
          onChange={onChange}
        />
      );
      fireEvent.change(screen.getByLabelText('Maximum age'), {
        target: { value: '40' },
      });
      expect(onChange).toHaveBeenCalledWith({ ageTo: 40 });
    });

    it('calls onChange with empty string for ageFrom when min input cleared', () => {
      const onChange = vi.fn();
      render(
        <AgeBandCell
          band={{ ageFrom: 18, ageTo: 30 }}
          editing
          onChange={onChange}
        />
      );
      fireEvent.change(screen.getByLabelText('Minimum age'), {
        target: { value: '' },
      });
      expect(onChange).toHaveBeenCalledWith({ ageFrom: '' });
    });

    it('calls onChange with empty string for ageTo when max input cleared', () => {
      const onChange = vi.fn();
      render(
        <AgeBandCell
          band={{ ageFrom: 18, ageTo: 30 }}
          editing
          onChange={onChange}
        />
      );
      fireEvent.change(screen.getByLabelText('Maximum age'), {
        target: { value: '' },
      });
      expect(onChange).toHaveBeenCalledWith({ ageTo: '' });
    });

    it('calls onSave when the save button is clicked', () => {
      const onSave = vi.fn();
      render(
        <AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} editing onSave={onSave} />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save age band' }));
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    it('calls onCancel when the cancel button is clicked', () => {
      const onCancel = vi.fn();
      render(
        <AgeBandCell
          band={{ ageFrom: 18, ageTo: 30 }}
          editing
          onCancel={onCancel}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('renders the "yrs" suffix in editing mode', () => {
      render(<AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} editing />);
      expect(screen.getByText('yrs')).toBeInTheDocument();
    });

    it('does not throw with default no-op save/cancel handlers', () => {
      render(<AgeBandCell band={{ ageFrom: 18, ageTo: 30 }} editing />);
      expect(() =>
        fireEvent.click(screen.getByRole('button', { name: 'Save age band' }))
      ).not.toThrow();
      expect(() =>
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      ).not.toThrow();
    });

    it('handles empty band values in editing mode', () => {
      render(<AgeBandCell band={{ ageFrom: '', ageTo: '' }} editing />);
      expect(screen.getByLabelText('Minimum age')).toHaveValue(null);
      expect(screen.getByLabelText('Maximum age')).toHaveValue(null);
    });
  });
});
