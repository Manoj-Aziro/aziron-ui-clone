import { extractJsonRendererStyle } from '../../utils/getProps';
import { propsOf, str } from './helpers';

export function RootRenderer({ element, children }) {
  const props = propsOf(element);
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      {props.title ? <h3 className="mb-2 text-sm font-semibold">{str(props.title)}</h3> : null}
      <div className="space-y-2">{children}</div>
    </div>
  );
}

export function PageRenderer({ element, children }) {
  const props = propsOf(element);
  return (
    <article className="space-y-3 rounded-lg border border-border bg-card p-4">
      {props.title ? <h2 className="text-base font-semibold">{str(props.title)}</h2> : null}
      <div className="space-y-2">{children}</div>
    </article>
  );
}

export function ContainerRenderer({ children }) {
  return <div className="mx-auto w-full max-w-5xl space-y-2">{children}</div>;
}

export function SectionRenderer({ element, children }) {
  const props = propsOf(element);
  return (
    <section className="space-y-2 rounded-md border border-border/70 p-3">
      {props.title ? <h4 className="text-sm font-semibold">{str(props.title)}</h4> : null}
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function RowRenderer({ element, children }) {
  const style = extractJsonRendererStyle(element);

  console.log('element', element);

  return (
    <div className="grid gap-2 md:grid-cols-2" style={style}>
      {children}
    </div>
  );
}

export function ColumnRenderer({ children }) {
  return <div className="flex flex-col gap-2">{children}</div>;
}

export function GridRenderer({ element, children }) {
  const props = propsOf(element);
  const columns = Number(props.columns || 3);
  const colsClass =
    columns >= 4 ? 'md:grid-cols-4' : columns === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3';
  return <div className={`grid gap-2 ${colsClass}`}>{children}</div>;
}

export function StackRenderer({ children }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

export function DividerRenderer() {
  return <div className="my-2 h-px w-full bg-border" />;
}

export function SeparatorRenderer() {
  return <div className="my-1 h-px w-full bg-border/70" />;
}

export function CardRenderer({ element, children }) {
  const props = propsOf(element);
  return (
    <div className="space-y-2 rounded-md border border-border bg-card p-3">
      {props.title ? <h4 className="text-sm font-semibold">{str(props.title)}</h4> : null}
      <div className="space-y-2">{children}</div>
    </div>
  );
}
