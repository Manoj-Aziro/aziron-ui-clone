import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  TableBodyRenderer,
  TableRenderer,
  TimelineRenderer,
  AccordionRenderer,
  TabsRenderer,
  TreeRenderer,
  MenuRenderer,
} from '../data-display';

const el = (props) => ({ props });

describe('data-display renderers', () => {
  it('TableRenderer renders headers and object rows', () => {
    render(
      <TableRenderer
        element={el({
          headers: [{ key: 'name', label: 'Name' }, 'Age'],
          rows: [{ name: 'Bob', Age: 30 }],
        })}
      />
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('TableRenderer infers headers from object rows when none given', () => {
    render(<TableRenderer element={el({ rows: [{ a: 1, b: 2 }] })} />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('TableRenderer handles array rows', () => {
    render(<TableRenderer element={el({ columns: ['X', 'Y'], rows: [[1, 2]] })} />);
    expect(screen.getByText('X')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('TableBodyRenderer renders primitive rows', () => {
    render(
      <table>
        <TableBodyRenderer rows={['Alpha', 'Beta']} headerDefs={[]} />
      </table>
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('TimelineRenderer renders events', () => {
    render(
      <TimelineRenderer
        element={el({ events: [{ title: 'Start', description: 'go' }] })}
      />
    );
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getByText('go')).toBeInTheDocument();
  });

  it('AccordionRenderer renders details/summary', () => {
    render(
      <AccordionRenderer element={el({ items: [{ title: 'Q', content: 'A' }] })} />
    );
    expect(screen.getByText('Q')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('TabsRenderer renders tab pills and first content', () => {
    render(
      <TabsRenderer element={el({ tabs: [{ label: 'T1', content: 'body1' }, { label: 'T2' }] })} />
    );
    expect(screen.getByText('T1')).toBeInTheDocument();
    expect(screen.getByText('body1')).toBeInTheDocument();
  });

  it('TabsRenderer without content renders just pills', () => {
    render(<TabsRenderer element={el({ items: [{ label: 'Only' }] })} />);
    expect(screen.getByText('Only')).toBeInTheDocument();
  });

  it('TreeRenderer dumps json', () => {
    render(<TreeRenderer element={el({ nodes: [{ id: 1 }] })} />);
    expect(screen.getByText(/"id": 1/)).toBeInTheDocument();
  });

  it('MenuRenderer renders list from items', () => {
    render(<MenuRenderer element={el({ items: [{ label: 'Home' }, 'About'] })} />);
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('About')).toBeInTheDocument();
  });

  // -- header definition fallbacks (toHeaderDef key/label chains) --------------

  it('TableRenderer resolves header key/label from accessor and title', () => {
    render(
      <TableRenderer
        element={el({
          headers: [{ accessor: 'acc', title: 'Accessor Col' }],
          rows: [{ acc: 'val-a' }],
        })}
      />
    );
    expect(screen.getByText('Accessor Col')).toBeInTheDocument();
    expect(screen.getByText('val-a')).toBeInTheDocument();
  });

  it('TableRenderer resolves header key from id', () => {
    render(
      <TableRenderer
        element={el({ headers: [{ id: 'idcol' }], rows: [{ idcol: 'v' }] })}
      />
    );
    // label falls back to the key (id) value
    expect(screen.getByText('idcol')).toBeInTheDocument();
    expect(screen.getByText('v')).toBeInTheDocument();
  });

  it('TableRenderer handles a null header (col-<index> fallback)', () => {
    render(<TableRenderer element={el({ headers: [null], rows: [['x']] })} />);
    expect(screen.getByText('col-0')).toBeInTheDocument();
    expect(screen.getByText('x')).toBeInTheDocument();
  });

  it('TableBodyRenderer uses Object.values for object rows with no header defs', () => {
    render(
      <table>
        <TableBodyRenderer rows={[{ a: 'aa', b: 'bb' }]} headerDefs={[]} />
      </table>
    );
    // inferHeaderDefs derives keys, then resolveRowCells maps them
    expect(screen.getByText('aa')).toBeInTheDocument();
    expect(screen.getByText('bb')).toBeInTheDocument();
  });

  // -- TimelineRenderer label/content fallback paths ---------------------------

  it('TimelineRenderer falls back to label and content fields', () => {
    render(
      <TimelineRenderer element={el({ items: [{ label: 'L', content: 'C' }] })} />
    );
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  // -- AccordionRenderer label/description fallback paths -----------------------

  it('AccordionRenderer falls back to label and description fields', () => {
    render(
      <AccordionRenderer element={el({ items: [{ label: 'AL', description: 'AD' }] })} />
    );
    expect(screen.getByText('AL')).toBeInTheDocument();
    expect(screen.getByText('AD')).toBeInTheDocument();
  });

  // -- TabsRenderer title fallback ---------------------------------------------

  it('TabsRenderer falls back to tab title when label absent', () => {
    render(<TabsRenderer element={el({ tabs: [{ title: 'TabTitle' }] })} />);
    expect(screen.getByText('TabTitle')).toBeInTheDocument();
  });

  // -- TreeRenderer tree/props fallbacks ---------------------------------------

  it('TreeRenderer dumps the tree prop when nodes absent', () => {
    render(<TreeRenderer element={el({ tree: { branch: 1 } })} />);
    expect(screen.getByText(/"branch": 1/)).toBeInTheDocument();
  });

  it('TreeRenderer dumps the whole props object when nodes and tree absent', () => {
    render(<TreeRenderer element={el({ leaf: 'only' })} />);
    expect(screen.getByText(/"leaf": "only"/)).toBeInTheDocument();
  });
});
