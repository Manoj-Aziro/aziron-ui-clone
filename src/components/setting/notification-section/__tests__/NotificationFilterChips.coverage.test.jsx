import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationFilterChips } from '../NotificationFilterChips';

// Use the REAL @/components/notification/constants (no mock) so the style
// lookup / fallback branches and the tag sampling logic are exercised
// authentically. Only i18n is stubbed.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

describe('NotificationFilterChips (complementary branch coverage)', () => {
  it('falls back to the info style when a filtered type is unknown', () => {
    const onRemove = vi.fn();
    render(
      <NotificationFilterChips
        filters={{ types: ['totally-unknown-type'], tags: [], statuses: [] }}
        notifications={[]}
        onRemove={onRemove}
        onClear={vi.fn()}
      />
    );

    // The real info style label is "INFO" with accent #64748b.
    const chip = screen.getByRole('button', { name: /INFO/i });
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveStyle({ backgroundColor: '#64748b' });

    fireEvent.click(chip);
    expect(onRemove).toHaveBeenCalledWith('types', 'totally-unknown-type');
  });

  it('uses the known type style label/accent when the type is recognized', () => {
    render(
      <NotificationFilterChips
        filters={{ types: ['critical'], tags: [], statuses: [] }}
        notifications={[]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );

    const chip = screen.getByRole('button', { name: /CRITICAL/i });
    expect(chip).toHaveStyle({ backgroundColor: '#ef4444' });
  });

  it('translates status labels that use the filter.status_options. prefix', () => {
    render(
      <NotificationFilterChips
        filters={{ types: [], tags: [], statuses: ['unread', 'persistent'] }}
        notifications={[]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );

    // Status option labels start with "filter.status_options." so they go
    // through the t() branch. With our stub t() returns the key itself.
    expect(
      screen.getByRole('button', { name: 'filter.status_options.unread' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'filter.status_options.persistent' })
    ).toBeInTheDocument();

    // Status chips always use the slate color.
    expect(
      screen.getByRole('button', { name: 'filter.status_options.unread' })
    ).toHaveStyle({ backgroundColor: '#64748b' });
  });

  it('uses the raw status value as label when the status is not a known option', () => {
    // A status value that is not in FILTER_STATUS_OPTIONS hits the
    // `option?.label ?? value` fallback AND the non-prefixed (no-translate)
    // branch since the raw label does not start with the i18n prefix.
    render(
      <NotificationFilterChips
        filters={{ types: [], tags: [], statuses: ['archived'] }}
        notifications={[]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'archived' })).toBeInTheDocument();
  });

  it('colors a tag chip from a matching notification sample', () => {
    const onRemove = vi.fn();
    // A security-category notification produces the SECURITY display tag and a
    // "warning" visual type (accent #f97316).
    const notifications = [{ id: 1, category: 'security', type: 'security' }];

    render(
      <NotificationFilterChips
        filters={{ types: [], tags: ['SECURITY'], statuses: [] }}
        notifications={notifications}
        onRemove={onRemove}
        onClear={vi.fn()}
      />
    );

    const chip = screen.getByRole('button', { name: /SECURITY/i });
    expect(chip).toHaveStyle({ backgroundColor: '#f97316' });

    fireEvent.click(chip);
    expect(onRemove).toHaveBeenCalledWith('tags', 'SECURITY');
  });

  it('falls back to the info style for a tag with no matching notification sample', () => {
    // No notification produces this tag, so `sample` is undefined and the
    // style lookup falls back to info (accent #64748b).
    render(
      <NotificationFilterChips
        filters={{ types: [], tags: ['NONEXISTENT_TAG'], statuses: [] }}
        notifications={[{ id: 1, type: 'info' }]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );

    const chip = screen.getByRole('button', { name: /NONEXISTENT_TAG/i });
    expect(chip).toHaveStyle({ backgroundColor: '#64748b' });
  });

  it('renders the active label and clear-all control and wires onClear', () => {
    const onClear = vi.fn();
    render(
      <NotificationFilterChips
        filters={{ types: ['info'], tags: [], statuses: [] }}
        notifications={[]}
        onRemove={vi.fn()}
        onClear={onClear}
      />
    );

    expect(screen.getByText('filter.active_label')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'toolbar.clear_all' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when no filters are active', () => {
    const { container } = render(
      <NotificationFilterChips
        filters={{ types: [], tags: [], statuses: [] }}
        notifications={[]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });
});
