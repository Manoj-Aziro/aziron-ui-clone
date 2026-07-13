import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HighlightedText } from '../highlighted-text';

describe('HighlightedText', () => {
  it('shows a match-centered snippet when the search term is buried later', () => {
    const text =
      'Start with overview details that do not include the user search term. '.repeat(3) +
      'Apply the smallest safe change and validate with the relevant checks.';

    const { container } = render(
      <p>
        <HighlightedText text={text} query="apply" snippet snippetBefore={18} snippetAfter={36} />
      </p>
    );

    expect(container.textContent).toMatch(/^\.\.\. /);
    expect(container.textContent).toContain('Apply the smallest safe change');
    expect(container.textContent).not.toContain('Start with overview details');
    expect(screen.getByText('Apply')).toBeInTheDocument();
  });
});
