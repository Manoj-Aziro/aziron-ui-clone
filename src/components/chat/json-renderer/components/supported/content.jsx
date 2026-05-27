import { propsOf, str } from './helpers';

export function TextRenderer({ element }) {
  const props = propsOf(element);
  return <p className="text-sm leading-6 text-foreground">{str(props.text || props.content)}</p>;
}

export function HeadingRenderer({ element }) {
  const props = propsOf(element);
  const Tag = `h${props.level || 3}`;
  const style = props.style || {};
  // Prefer children, then text/title
  const content = props.children ? str(props.children) : str(props.text || props.title);
  return (
    <Tag className="font-semibold text-foreground" style={style}>
      {content}
    </Tag>
  );
}

export function ParagraphRenderer({ element }) {
  const props = propsOf(element);
  return (
    <p className="text-sm leading-6 text-muted-foreground">{str(props.text || props.content)}</p>
  );
}

export function MarkdownRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="whitespace-pre-wrap text-sm leading-6 text-foreground">
      {str(props.markdown || props.text)}
    </div>
  );
}

export function CodeBlockRenderer({ element }) {
  const props = propsOf(element);
  return (
    <pre className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground">
      {JSON.stringify(props.code || props.value || props, null, 2)}
    </pre>
  );
}

export function LinkRenderer({ element }) {
  const props = propsOf(element);
  const href = str(props.href || props.url);
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
      {str(props.label || props.text || href)}
    </a>
  ) : null;
}

export function ImageRenderer({ element }) {
  const props = propsOf(element);
  const src = str(props.src || props.url);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={str(props.alt || 'image')}
      className="max-h-64 w-full rounded-md object-contain"
    />
  );
}

export function IconRenderer({ element }) {
  const props = propsOf(element);
  return (
    <span className="inline-flex text-sm text-muted-foreground">
      {str(props.name || props.icon)}
    </span>
  );
}

export function AvatarRenderer({ element }) {
  const props = propsOf(element);
  const src = str(props.src || props.url);
  const label = str(props.label || props.name || 'A');
  return src ? (
    <img src={src} alt={label} className="h-8 w-8 rounded-full object-cover" />
  ) : (
    <div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-medium">
      {label.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function BadgeRenderer({ element }) {
  const props = propsOf(element);

  const style = props.style || {};

  return (
    <span
      className="inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
      style={style}
    >
      {str(props.text || props.label)}
    </span>
  );
}

export function ChipRenderer({ element }) {
  const props = propsOf(element);
  return (
    <span className="inline-flex rounded-md border border-border px-2 py-1 text-xs">
      {str(props.text || props.label)}
    </span>
  );
}

export function ListRenderer({ element }) {
  const props = propsOf(element);
  const items = Array.isArray(props.items) ? props.items : [];

  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
      {items.map((item, index) => (
        <li key={`list-item-${index}`}>{str(item?.label || item?.text || item)}</li>
      ))}
    </ul>
  );
}
