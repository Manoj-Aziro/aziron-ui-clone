import { fireEvent, render, screen } from '@testing-library/react';
import { Users } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  PillList,
  TextBlock,
  formatLabel,
  normalizeList,
  safeArray,
} from '../detailHelpers';

describe('normalizeList', () => {
  it.each([
    ['nested data.data', { data: { data: [1, 2] } }, [1, 2]],
    ['flat data array', { data: [3, 4] }, [3, 4]],
    ['empty when nothing', {}, []],
    ['null response', null, []],
  ])('%s', (_label, response, expected) => {
    expect(normalizeList(response)).toEqual(expected);
  });
});

describe('formatLabel', () => {
  it.each([
    ['snake case', 'ready_for_interview', 'Ready For Interview'],
    ['single word', 'active', 'Active'],
    ['empty -> not set', '', 'Not Set'],
    ['null -> not set', null, 'Not Set'],
    ['number coerced', 42, '42'],
  ])('%s', (_label, value, expected) => {
    expect(formatLabel(value)).toBe(expected);
  });
});

describe('safeArray', () => {
  it.each([
    ['array passthrough', ['a', 'b'], ['a', 'b']],
    ['comma string split', 'a, b ,c', ['a', 'b', 'c']],
    ['empty string', '', []],
    ['null', null, []],
    ['number returns empty', 5, []],
    ['object returns empty', {}, []],
  ])('%s', (_label, value, expected) => {
    expect(safeArray(value)).toEqual(expected);
  });
});

describe('DetailShell', () => {
  it('renders title, subtitle, icon, actions, and children', () => {
    render(
      <MemoryRouter>
        <DetailShell
          backTo="/back"
          backLabel="Back"
          title="My Title"
          subtitle="My subtitle"
          icon={Users}
          actions={<button>Act</button>}
        >
          <div>child-content</div>
        </DetailShell>
      </MemoryRouter>
    );
    expect(screen.getByText('My Title')).toBeInTheDocument();
    expect(screen.getByText('My subtitle')).toBeInTheDocument();
    expect(screen.getByText('child-content')).toBeInTheDocument();
    expect(screen.getByText('Act')).toBeInTheDocument();
    expect(screen.getByText('Back')).toBeInTheDocument();
  });

  it('renders without subtitle, icon, or actions', () => {
    render(
      <MemoryRouter>
        <DetailShell backTo="/back" backLabel="Back" title="Bare">
          <div>only-child</div>
        </DetailShell>
      </MemoryRouter>
    );
    expect(screen.getByText('Bare')).toBeInTheDocument();
    expect(screen.getByText('only-child')).toBeInTheDocument();
  });
});

describe('LoadingDetail', () => {
  it('renders default and custom rows', () => {
    const { rerender, container } = render(<LoadingDetail />);
    expect(container.querySelectorAll('.h-32').length).toBe(6);
    rerender(<LoadingDetail rows={3} />);
    expect(container.querySelectorAll('.h-32').length).toBe(3);
  });
});

describe('EmptyDetail', () => {
  it('renders defaults and custom props', () => {
    const { rerender } = render(<EmptyDetail />);
    expect(screen.getByText('Not found')).toBeInTheDocument();
    rerender(<EmptyDetail title="Gone" message="custom msg" />);
    expect(screen.getByText('Gone')).toBeInTheDocument();
    expect(screen.getByText('custom msg')).toBeInTheDocument();
  });
});

describe('InfoGrid', () => {
  it('renders items with values and em-dash fallback', () => {
    render(
      <InfoGrid
        items={[
          { label: 'Email', value: 'a@b.com' },
          { label: 'Phone', value: '' },
        ]}
      />
    );
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('a@b.com')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('PillList', () => {
  it('renders pills when items present', () => {
    render(<PillList title="Skills" items={['Go', 'React']} />);
    expect(screen.getByText('Skills')).toBeInTheDocument();
    expect(screen.getByText('2 items')).toBeInTheDocument();
    expect(screen.getByText('Go')).toBeInTheDocument();
  });

  it('renders empty state', () => {
    render(<PillList title="Skills" items={[]} empty="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('0 items')).toBeInTheDocument();
  });

  it('uses default empty message', () => {
    render(<PillList title="Skills" items={null} />);
    expect(screen.getByText('None captured.')).toBeInTheDocument();
  });
});

describe('TextBlock', () => {
  it('renders value with description', () => {
    render(<TextBlock title="CV" description="file.pdf" value="resume text" />);
    expect(screen.getByText('CV')).toBeInTheDocument();
    expect(screen.getByText('file.pdf')).toBeInTheDocument();
    expect(screen.getByText('resume text')).toBeInTheDocument();
  });

  it('renders empty state without description', () => {
    render(<TextBlock title="CV" value="" empty="No CV" />);
    expect(screen.getByText('No CV')).toBeInTheDocument();
  });

  it('uses default empty message', () => {
    render(<TextBlock title="CV" value="" />);
    expect(screen.getByText('No text available.')).toBeInTheDocument();
  });
});

describe('JsonBlock', () => {
  it('renders json value', () => {
    render(<JsonBlock title="Struct" value={{ a: 1 }} />);
    expect(screen.getByText('Struct')).toBeInTheDocument();
    expect(screen.getByText(/"a": 1/)).toBeInTheDocument();
  });

  it('renders empty object when no value', () => {
    render(<JsonBlock title="Struct" value={null} />);
    expect(screen.getByText('Struct')).toBeInTheDocument();
  });
});

describe('ActionButton', () => {
  it('renders icon and fires onClick', () => {
    const onClick = vi.fn();
    render(
      <ActionButton icon={Users} onClick={onClick}>
        Go
      </ActionButton>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalled();
  });

  it('renders loading spinner and is disabled', () => {
    render(<ActionButton loading>Loading</ActionButton>);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('renders without icon when none provided', () => {
    render(<ActionButton>Plain</ActionButton>);
    expect(screen.getByRole('button', { name: 'Plain' })).toBeInTheDocument();
  });

  it('respects explicit disabled prop', () => {
    render(<ActionButton disabled>Disabled</ActionButton>);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
