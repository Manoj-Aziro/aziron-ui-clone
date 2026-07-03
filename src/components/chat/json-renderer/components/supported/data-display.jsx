import PropTypes from 'prop-types';

import { arr, propsOf, str } from './helpers';
import { ListRenderer } from './content';

const jsonValuePropType = PropTypes.oneOfType([
  PropTypes.string,
  PropTypes.number,
  PropTypes.bool,
  PropTypes.array,
  PropTypes.object,
]);

const elementPropType = PropTypes.shape({
  props: PropTypes.object,
});

const headerDefPropType = PropTypes.shape({
  key: PropTypes.string,
  label: PropTypes.string,
});

const getStableKey = (prefix, item, index) => {
  const candidate =
    item && typeof item === 'object'
      ? item.id || item.key || item.title || item.label || item.name
      : item;
  const normalized = str(candidate || item);
  return `${prefix}-${normalized || index}`;
};

const JsonDump = ({ value }) => (
  <pre className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground">
    {JSON.stringify(value, null, 2)}
  </pre>
);

const toHeaderDef = (header, index) => {
  if (header && typeof header === 'object' && !Array.isArray(header)) {
    const key = str(header.key || header.accessor || header.id || header.label || `col-${index}`);
    const label = str(header.label || header.title || header.key || header.accessor || key);

    return { key, label };
  }

  const value = str(header || `col-${index}`);
  return { key: value, label: value };
};

const inferHeaderDefs = (rows) => {
  const firstObjectRow = rows.find((row) => row && typeof row === 'object' && !Array.isArray(row));

  if (firstObjectRow) {
    return Object.keys(firstObjectRow).map((key) => ({ key, label: key }));
  }

  return [];
};

const resolveRowCells = (row, headerDefs) => {
  if (Array.isArray(row)) {
    return row;
  }

  if (row && typeof row === 'object') {
    if (headerDefs.length > 0) {
      return headerDefs.map((header) => row?.[header.key]);
    }

    return Object.values(row);
  }

  return [row];
};

function TableBodyRenderer({ rows, headerDefs }) {
  const effectiveHeaderDefs = headerDefs.length > 0 ? headerDefs : inferHeaderDefs(rows);

  return (
    <tbody>
      {rows.map((row, rowIndex) => {
        const cells = resolveRowCells(row, effectiveHeaderDefs);
        const rowKey = getStableKey('row', row, rowIndex);

        return (
          <tr key={rowKey} className="border-t border-border/50">
            {cells.map((cell, cellIndex) => (
              <td
                key={getStableKey(
                  `${rowKey}-cell`,
                  effectiveHeaderDefs[cellIndex]?.key ?? cell,
                  cellIndex
                )}
                className="px-3 py-2"
              >
                {str(cell)}
              </td>
            ))}
          </tr>
        );
      })}
    </tbody>
  );
}

export function TableRenderer({ element }) {
  const props = propsOf(element);
  const headerDefs = arr(props.headers || props.columns).map((header, index) =>
    toHeaderDef(header, index)
  );
  const rows = arr(props.rows || props.data);

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-left text-sm">
        {headerDefs.length > 0 ? (
          <thead className="bg-muted/30 text-xs text-muted-foreground">
            <tr>
              {headerDefs.map((header, index) => (
                <th key={`${header.key}-${index}`} className="px-3 py-2">
                  {header.label}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <TableBodyRenderer rows={rows} headerDefs={headerDefs} />
      </table>
    </div>
  );
}

export function TimelineRenderer({ element }) {
  const props = propsOf(element);
  const items = arr(props.items || props.events);
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={getStableKey('timeline', item, index)} className="flex gap-2">
          <div className="mt-1 h-2 w-2 rounded-full bg-primary" />
          <div className="text-sm">
            <div className="font-medium">{str(item?.title || item?.label)}</div>
            <div className="text-muted-foreground">{str(item?.description || item?.content)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AccordionRenderer({ element }) {
  const props = propsOf(element);
  const items = arr(props.items);
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <details
          key={getStableKey('accordion', item, index)}
          className="rounded-md border border-border p-2"
        >
          <summary className="cursor-pointer text-sm font-medium">
            {str(item?.title || item?.label)}
          </summary>
          <div className="mt-2 text-sm text-muted-foreground">
            {str(item?.content || item?.description)}
          </div>
        </details>
      ))}
    </div>
  );
}

export function TabsRenderer({ element }) {
  const props = propsOf(element);
  const tabs = arr(props.tabs || props.items);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {tabs.map((tab, index) => (
          <span
            key={getStableKey('tab-pill', tab, index)}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            {str(tab?.label || tab?.title)}
          </span>
        ))}
      </div>
      {tabs[0]?.content ? (
        <div className="rounded-md border border-border p-3 text-sm">{str(tabs[0].content)}</div>
      ) : null}
    </div>
  );
}

export function TreeRenderer({ element }) {
  const props = propsOf(element);
  return <JsonDump value={props.nodes || props.tree || props} />;
}

export function MenuRenderer({ element }) {
  const props = propsOf(element);
  return (
    <ListRenderer element={{ props: { items: arr(props.items).map((i) => str(i?.label || i)) } }} />
  );
}

JsonDump.propTypes = {
  value: jsonValuePropType,
};

TableBodyRenderer.propTypes = {
  rows: PropTypes.arrayOf(jsonValuePropType),
  headerDefs: PropTypes.arrayOf(headerDefPropType),
};

TableRenderer.propTypes = {
  element: elementPropType,
};

TimelineRenderer.propTypes = {
  element: elementPropType,
};

AccordionRenderer.propTypes = {
  element: elementPropType,
};

TabsRenderer.propTypes = {
  element: elementPropType,
};

TreeRenderer.propTypes = {
  element: elementPropType,
};

MenuRenderer.propTypes = {
  element: elementPropType,
};
