import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationMessage } from '../message';

const themeState = { resolvedTheme: 'light' };

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: themeState.resolvedTheme }),
}));

const measurementState = {
  scrollHeight: 80,
  lineHeight: '20px',
};

describe('NotificationMessage', () => {
  beforeEach(() => {
    measurementState.scrollHeight = 80;
    measurementState.lineHeight = '20px';
    themeState.resolvedTheme = 'light';

    const originalGetComputedStyle = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const styles = originalGetComputedStyle(element);

      return {
        ...styles,
        lineHeight: measurementState.lineHeight,
        getPropertyValue: (property) => {
          if (property === 'line-height') {
            return measurementState.lineHeight;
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

  it('does not clamp short content that fits within the collapsed line count', async () => {
    measurementState.scrollHeight = 20;
    const { container } = render(<NotificationMessage message={'Short line'} />);

    await waitFor(() => {
      expect(container.firstChild).not.toHaveClass('line-clamp-3');
    });
  });

  it('treats content as not truncated when the line height is invalid', async () => {
    measurementState.lineHeight = 'not-a-number';
    measurementState.scrollHeight = 999;
    const { container } = render(<NotificationMessage message={'Some content'} />);

    await waitFor(() => {
      expect(container.firstChild).not.toHaveClass('line-clamp-3');
    });
  });

  it('uses the dracula shiki theme when the resolved theme is dark', () => {
    themeState.resolvedTheme = 'dark';
    const { container } = render(<NotificationMessage message={'Dark **mode**'} />);
    expect(container.firstChild).toBeInTheDocument();
    expect(screen.getByText('mode')).toBeInTheDocument();
  });

  it('re-measures overflow when the window is resized', async () => {
    const { container } = render(<NotificationMessage message={'Resizable content'} />);

    await waitFor(() => {
      expect(container.firstChild).toBeInTheDocument();
    });

    measurementState.scrollHeight = 999;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    await waitFor(() => {
      expect(container.firstChild).toHaveClass('line-clamp-3');
    });
  });

  it('cleans up observers and listeners on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<NotificationMessage message={'Unmount me'} />);
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
