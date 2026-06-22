import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  RootRenderer,
  PageRenderer,
  ContainerRenderer,
  SectionRenderer,
  RowRenderer,
  ColumnRenderer,
  GridRenderer,
  StackRenderer,
  DividerRenderer,
  SeparatorRenderer,
  CardRenderer,
} from '../layout';

const el = (props) => ({ props });

describe('layout renderers', () => {
  it('RootRenderer renders title and children', () => {
    render(<RootRenderer element={el({ title: 'R' })}>kid</RootRenderer>);
    expect(screen.getByText('R')).toBeInTheDocument();
    expect(screen.getByText('kid')).toBeInTheDocument();
  });

  it('RootRenderer without title', () => {
    const { container } = render(<RootRenderer element={el({})}>k</RootRenderer>);
    expect(container.querySelector('h3')).toBeFalsy();
  });

  it('PageRenderer renders heading', () => {
    render(<PageRenderer element={el({ title: 'P' })}>c</PageRenderer>);
    expect(screen.getByText('P')).toBeInTheDocument();
  });

  it('PageRenderer without title omits the heading', () => {
    const { container } = render(<PageRenderer element={el({})}>pc</PageRenderer>);
    expect(container.querySelector('h2')).toBeFalsy();
    expect(screen.getByText('pc')).toBeInTheDocument();
  });

  it('SectionRenderer without title omits the heading', () => {
    const { container } = render(<SectionRenderer element={el({})}>sx</SectionRenderer>);
    expect(container.querySelector('h4')).toBeFalsy();
    expect(screen.getByText('sx')).toBeInTheDocument();
  });

  it('CardRenderer without title omits the heading', () => {
    const { container } = render(<CardRenderer element={el({})}>cb</CardRenderer>);
    expect(container.querySelector('h4')).toBeFalsy();
    expect(screen.getByText('cb')).toBeInTheDocument();
  });

  it('ContainerRenderer / ColumnRenderer / StackRenderer render children', () => {
    render(<ContainerRenderer>c1</ContainerRenderer>);
    expect(screen.getByText('c1')).toBeInTheDocument();
    render(<ColumnRenderer>c2</ColumnRenderer>);
    expect(screen.getByText('c2')).toBeInTheDocument();
    render(<StackRenderer>c3</StackRenderer>);
    expect(screen.getByText('c3')).toBeInTheDocument();
  });

  it('SectionRenderer renders title', () => {
    render(<SectionRenderer element={el({ title: 'S' })}>x</SectionRenderer>);
    expect(screen.getByText('S')).toBeInTheDocument();
  });

  it('RowRenderer renders with extracted style', () => {
    render(<RowRenderer element={el({ style: { gap: '4px' } })}>row</RowRenderer>);
    expect(screen.getByText('row')).toBeInTheDocument();
  });

  it('GridRenderer applies column class variants', () => {
    const { container: c4 } = render(<GridRenderer element={el({ columns: 4 })}>g4</GridRenderer>);
    expect(c4.querySelector('.md\\:grid-cols-4')).toBeTruthy();
    const { container: c2 } = render(<GridRenderer element={el({ columns: 2 })}>g2</GridRenderer>);
    expect(c2.querySelector('.md\\:grid-cols-2')).toBeTruthy();
    const { container: c3 } = render(<GridRenderer element={el({})}>g3</GridRenderer>);
    expect(c3.querySelector('.md\\:grid-cols-3')).toBeTruthy();
  });

  it('DividerRenderer and SeparatorRenderer render', () => {
    const { container: d } = render(<DividerRenderer />);
    expect(d.firstChild).toBeTruthy();
    const { container: s } = render(<SeparatorRenderer />);
    expect(s.firstChild).toBeTruthy();
  });

  it('CardRenderer renders title and children', () => {
    render(<CardRenderer element={el({ title: 'Card' })}>body</CardRenderer>);
    expect(screen.getByText('Card')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });
});
