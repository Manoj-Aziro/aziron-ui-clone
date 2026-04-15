import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationMessage } from '../message';

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

const measurementState = {
  scrollHeight: 80,
};

describe('NotificationMessage', () => {
  beforeEach(() => {
    measurementState.scrollHeight = 80;

    const originalGetComputedStyle = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const styles = originalGetComputedStyle(element);

      return {
        ...styles,
        lineHeight: '20px',
        getPropertyValue: (property) => {
          if (property === 'line-height') {
            return '20px';
          }

          return styles.getPropertyValue(property);
        },
      };
    });

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return measurementState.scrollHeight;
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders markdown formatting using the shared markdown renderer', () => {
    const { container } = render(
      <NotificationMessage message={'This has **bold** text and `inline code`.'} />
    );

    expect(screen.getByText('bold')).toBeInTheDocument();
    expect(screen.getByText('inline code', { selector: 'code' })).toBeInTheDocument();
    expect(container.querySelector('[data-streamdown="strong"]')).toHaveTextContent('bold');
  });

  it('keeps the collapsed clamp behavior for long markdown content', async () => {
    const { container } = render(
      <NotificationMessage
        message={'Paragraph one\n\n- item one\n- item two\n- item three\n\n`code`'}
      />
    );

    await waitFor(() => {
      expect(container.firstChild).toHaveClass('line-clamp-3');
    });
  });
});
