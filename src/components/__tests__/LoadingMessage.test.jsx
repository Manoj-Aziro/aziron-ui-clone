import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom';

import LoadingMessage from '../LoadingMessage';

vi.mock('@/utils/chat-loading', () => ({
  getLoadingMessage: vi.fn((count = 0) => {
    const messages = ['Thinking', 'Generating response', 'Synthesizing ideas', 'Working on it'];
    return messages[Math.abs(Number(count)) % messages.length];
  }),
}));

describe('LoadingMessage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('message selection', () => {
    it('renders "Thinking" for message count 0 (index 0)', () => {
      render(<LoadingMessage userMessageCount={0} />);
      expect(screen.getByText(/Thinking/)).toBeInTheDocument();
    });

    it('renders "Generating response" for message count 1 (index 1)', () => {
      render(<LoadingMessage userMessageCount={1} />);
      expect(screen.getByText(/Generating response/)).toBeInTheDocument();
    });

    it('renders "Synthesizing ideas" for message count 2 (index 2)', () => {
      render(<LoadingMessage userMessageCount={2} />);
      expect(screen.getByText(/Synthesizing ideas/)).toBeInTheDocument();
    });

    it('renders "Working on it" for message count 3 (index 3)', () => {
      render(<LoadingMessage userMessageCount={3} />);
      expect(screen.getByText(/Working on it/)).toBeInTheDocument();
    });

    it('uses default userMessageCount of 0 when prop is omitted', () => {
      render(<LoadingMessage />);
      expect(screen.getByText(/Thinking/)).toBeInTheDocument();
    });
  });

  describe('animated dots', () => {
    it('renders message with no dots initially', () => {
      render(<LoadingMessage userMessageCount={0} />);
      expect(screen.getByText('Thinking')).toBeInTheDocument();
    });

    it('appends one dot after 500 ms', () => {
      render(<LoadingMessage userMessageCount={0} />);
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByText('Thinking.')).toBeInTheDocument();
    });

    it('appends two dots after 1 000 ms', () => {
      render(<LoadingMessage userMessageCount={0} />);
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByText('Thinking..')).toBeInTheDocument();
    });

    it('appends three dots after 1 500 ms', () => {
      render(<LoadingMessage userMessageCount={0} />);
      act(() => vi.advanceTimersByTime(1500));
      expect(screen.getByText('Thinking...')).toBeInTheDocument();
    });

    it('resets back to no dots after 2 000 ms (full cycle)', () => {
      render(<LoadingMessage userMessageCount={0} />);
      act(() => vi.advanceTimersByTime(2000));
      expect(screen.getByText('Thinking')).toBeInTheDocument();
    });

    it('continues cycling — one dot again at 2 500 ms', () => {
      render(<LoadingMessage userMessageCount={0} />);
      act(() => vi.advanceTimersByTime(2500));
      expect(screen.getByText('Thinking.')).toBeInTheDocument();
    });
  });

  describe('cleanup', () => {
    it('clears the interval when the component unmounts', () => {
      const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
      const { unmount } = render(<LoadingMessage userMessageCount={0} />);
      unmount();
      expect(clearIntervalSpy).toHaveBeenCalled();
    });
  });
});
