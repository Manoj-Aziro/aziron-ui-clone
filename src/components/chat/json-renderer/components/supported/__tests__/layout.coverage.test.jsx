import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  CardRenderer,
  ColumnRenderer,
  ContainerRenderer,
  DividerRenderer,
  GridRenderer,
  PageRenderer,
  RootRenderer,
  RowRenderer,
  SectionRenderer,
  SeparatorRenderer,
  StackRenderer,
} from '../layout';

const child = <span data-testid="child">child-content</span>;

describe('RootRenderer', () => {
  it('renders title and children when title prop is present', () => {
    render(<RootRenderer element={{ props: { title: 'Root Title' } }}>{child}</RootRenderer>);
    expect(screen.getByRole('heading', { level: 3, name: 'Root Title' })).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('omits the heading when title prop is absent', () => {
    render(<RootRenderer element={{ props: {} }}>{child}</RootRenderer>);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('handles missing element gracefully', () => {
    render(<RootRenderer>{child}</RootRenderer>);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});

describe('PageRenderer', () => {
  it('renders title and children when title prop is present', () => {
    render(<PageRenderer element={{ props: { title: 'Page Title' } }}>{child}</PageRenderer>);
    expect(screen.getByRole('heading', { level: 2, name: 'Page Title' })).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('omits the heading when title prop is absent', () => {
    render(<PageRenderer element={{ props: {} }}>{child}</PageRenderer>);
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});

describe('ContainerRenderer', () => {
  it('renders children inside the container wrapper', () => {
    const { container } = render(<ContainerRenderer>{child}</ContainerRenderer>);
    expect(screen.getByTestId('child')).toBeInTheDocument();
    expect(container.querySelector('.max-w-5xl')).toBeInTheDocument();
  });
});

describe('SectionRenderer', () => {
  it('renders title (h4) and children when title prop is present', () => {
    render(
      <SectionRenderer element={{ props: { title: 'Section Title' } }}>{child}</SectionRenderer>,
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Section Title' })).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('omits the heading when title prop is absent', () => {
    render(<SectionRenderer element={{ props: {} }}>{child}</SectionRenderer>);
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});

describe('RowRenderer', () => {
  it('applies extracted style and renders children', () => {
    const { container } = render(
      <RowRenderer element={{ props: { style: { backgroundColor: 'rgb(255, 0, 0)' } } }}>
        {child}
      </RowRenderer>,
    );
    expect(screen.getByTestId('child')).toBeInTheDocument();
    const grid = container.querySelector('.grid');
    expect(grid).toBeInTheDocument();
    expect(grid).toHaveStyle({ backgroundColor: 'rgb(255, 0, 0)' });
  });

  it('renders with default style when no style prop given', () => {
    const { container } = render(<RowRenderer element={{ props: {} }}>{child}</RowRenderer>);
    expect(container.querySelector('.grid')).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});

describe('ColumnRenderer', () => {
  it('renders children in a flex column', () => {
    const { container } = render(<ColumnRenderer>{child}</ColumnRenderer>);
    expect(screen.getByTestId('child')).toBeInTheDocument();
    expect(container.querySelector('.flex.flex-col')).toBeInTheDocument();
  });
});

describe('GridRenderer', () => {
  it('uses md:grid-cols-4 when columns >= 4', () => {
    const { container } = render(
      <GridRenderer element={{ props: { columns: 5 } }}>{child}</GridRenderer>,
    );
    expect(container.querySelector('.md\\:grid-cols-4')).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('uses md:grid-cols-2 when columns === 2', () => {
    const { container } = render(
      <GridRenderer element={{ props: { columns: 2 } }}>{child}</GridRenderer>,
    );
    expect(container.querySelector('.md\\:grid-cols-2')).toBeInTheDocument();
  });

  it('defaults to md:grid-cols-3 when no columns prop (default 3)', () => {
    const { container } = render(<GridRenderer element={{ props: {} }}>{child}</GridRenderer>);
    expect(container.querySelector('.md\\:grid-cols-3')).toBeInTheDocument();
  });

  it('uses md:grid-cols-3 for an explicit columns value of 3', () => {
    const { container } = render(
      <GridRenderer element={{ props: { columns: 3 } }}>{child}</GridRenderer>,
    );
    expect(container.querySelector('.md\\:grid-cols-3')).toBeInTheDocument();
  });
});

describe('StackRenderer', () => {
  it('renders children in a flex column stack', () => {
    const { container } = render(<StackRenderer>{child}</StackRenderer>);
    expect(screen.getByTestId('child')).toBeInTheDocument();
    expect(container.querySelector('.flex.flex-col.gap-3')).toBeInTheDocument();
  });
});

describe('DividerRenderer', () => {
  it('renders a horizontal rule div', () => {
    const { container } = render(<DividerRenderer />);
    expect(container.querySelector('.h-px.w-full.bg-border')).toBeInTheDocument();
  });
});

describe('SeparatorRenderer', () => {
  it('renders a thin separator div', () => {
    const { container } = render(<SeparatorRenderer />);
    expect(container.querySelector('.h-px.w-full')).toBeInTheDocument();
  });
});

describe('CardRenderer', () => {
  it('renders title (h4) and children when title prop is present', () => {
    render(<CardRenderer element={{ props: { title: 'Card Title' } }}>{child}</CardRenderer>);
    expect(screen.getByRole('heading', { level: 4, name: 'Card Title' })).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('omits the heading when title prop is absent', () => {
    render(<CardRenderer element={{ props: {} }}>{child}</CardRenderer>);
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});
