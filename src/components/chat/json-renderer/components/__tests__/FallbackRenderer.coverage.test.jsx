import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import FallbackRenderer from '../FallbackRenderer';

describe('FallbackRenderer', () => {
  it('renders an empty card when element has no props', () => {
    const { container } = render(<FallbackRenderer element={{}} />);
    const card = container.querySelector('div.rounded-md.border');
    expect(card).toBeInTheDocument();
    // No visible/remaining entries and no children -> card is empty.
    expect(card.childNodes.length).toBe(0);
  });

  it('handles element being undefined (defaults to empty props)', () => {
    const { container } = render(<FallbackRenderer />);
    const card = container.querySelector('div.rounded-md.border');
    expect(card).toBeInTheDocument();
    expect(card.childNodes.length).toBe(0);
  });

  it('handles non-object element.props by defaulting to empty props', () => {
    const { container } = render(
      <FallbackRenderer element={{ props: 'not-an-object' }} />
    );
    const card = container.querySelector('div.rounded-md.border');
    expect(card).toBeInTheDocument();
    expect(card.childNodes.length).toBe(0);
  });

  it('renders title and label as semibold headings (String coercion branch)', () => {
    render(
      <FallbackRenderer
        element={{ props: { title: 'My Title', label: 123 } }}
      />
    );
    const title = screen.getByText('My Title');
    expect(title).toBeInTheDocument();
    expect(title).toHaveClass('font-semibold');
    // label is a number -> String(123)
    const label = screen.getByText('123');
    expect(label).toBeInTheDocument();
    expect(label).toHaveClass('font-semibold');
  });

  it('renders preferred non-heading keys via renderStructuredValue', () => {
    render(
      <FallbackRenderer
        element={{
          props: {
            value: 'a value',
            text: 'some text',
            content: 'the content',
            description: 'a description',
          },
        }}
      />
    );
    expect(screen.getByText('a value')).toBeInTheDocument();
    expect(screen.getByText('some text')).toBeInTheDocument();
    expect(screen.getByText('the content')).toBeInTheDocument();
    expect(screen.getByText('a description')).toBeInTheDocument();
  });

  it('skips preferred keys whose value is null or undefined', () => {
    render(
      <FallbackRenderer
        element={{
          props: { title: null, value: undefined, text: 'visible text' },
        }}
      />
    );
    expect(screen.getByText('visible text')).toBeInTheDocument();
    // null title should not render anything
    expect(screen.queryByText('null')).not.toBeInTheDocument();
  });

  it('renders remaining (non-preferred) keys with uppercase key labels', () => {
    render(
      <FallbackRenderer
        element={{ props: { customField: 'custom value', count: 7 } }}
      />
    );
    // Key labels are rendered (raw key names)
    expect(screen.getByText('customField')).toBeInTheDocument();
    expect(screen.getByText('count')).toBeInTheDocument();
    // Values rendered via renderStructuredValue
    expect(screen.getByText('custom value')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('excludes the "children" prop from remaining entries', () => {
    render(
      <FallbackRenderer
        element={{ props: { children: 'inner-prop-children', other: 'kept' } }}
      />
    );
    expect(screen.getByText('kept')).toBeInTheDocument();
    // children prop key should not appear as a label
    expect(screen.queryByText('children')).not.toBeInTheDocument();
    expect(screen.queryByText('inner-prop-children')).not.toBeInTheDocument();
  });

  it('renders an array remaining value as a bulleted list', () => {
    render(
      <FallbackRenderer
        element={{ props: { tags: ['alpha', 'beta', 'gamma'] } }}
      />
    );
    expect(screen.getByText('tags')).toBeInTheDocument();
    const list = screen.getByRole('list');
    const items = within(list).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('renders an object remaining value as JSON in a pre block', () => {
    const { container } = render(
      <FallbackRenderer
        element={{ props: { meta: { nested: true, n: 1 } } }}
      />
    );
    expect(screen.getByText('meta')).toBeInTheDocument();
    const pre = container.querySelector('pre');
    expect(pre).toBeInTheDocument();
    expect(pre.textContent).toContain('"nested": true');
    expect(pre.textContent).toContain('"n": 1');
  });

  it('renders children wrapper when children are provided', () => {
    render(
      <FallbackRenderer element={{ props: { title: 'T' } }}>
        <span data-testid="child-node">child content</span>
      </FallbackRenderer>
    );
    expect(screen.getByText('T')).toBeInTheDocument();
    const child = screen.getByTestId('child-node');
    expect(child).toBeInTheDocument();
    expect(child.textContent).toBe('child content');
  });

  it('does not render a children wrapper when children is falsy', () => {
    const { container } = render(
      <FallbackRenderer element={{ props: { title: 'Only Title' } }}>
        {null}
      </FallbackRenderer>
    );
    // Only the title div should be present inside the card.
    const card = container.querySelector('div.rounded-md.border');
    expect(within(card).getByText('Only Title')).toBeInTheDocument();
    expect(card.childNodes.length).toBe(1);
  });

  it('renders both preferred and remaining entries together', () => {
    render(
      <FallbackRenderer
        element={{
          props: {
            title: 'Header',
            value: 'val',
            extra: 'extra-value',
            items: [1, 2],
          },
        }}
      >
        <div data-testid="kid">kid</div>
      </FallbackRenderer>
    );
    expect(screen.getByText('Header')).toBeInTheDocument();
    expect(screen.getByText('val')).toBeInTheDocument();
    expect(screen.getByText('extra')).toBeInTheDocument();
    expect(screen.getByText('extra-value')).toBeInTheDocument();
    expect(screen.getByText('items')).toBeInTheDocument();
    expect(screen.getByTestId('kid')).toBeInTheDocument();
  });
});
