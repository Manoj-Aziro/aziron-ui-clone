import { extractJsonRendererStyle } from '../../utils/getProps';
import { propsOf, str } from './helpers';
import { ChatImage } from '../../../generated-image/ChatImage';

export function TextRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <p className="text-sm leading-6 text-foreground" style={style}>
      {str(
        props.text || props.content || props.value || props.label || props.title || props.children
      )}
    </p>
  );
}

export function HeadingRenderer({ element }) {
  const props = propsOf(element);
  const Tag = `h${props.level || 3}`;
  const style = extractJsonRendererStyle(element);
  // Prefer children, then text/title
  const content = props.children ? str(props.children) : str(props.text || props.title);
  return (
    <Tag className="font-semibold text-foreground" style={style}>
      <p>{content}</p>
    </Tag>
  );
}

export function ParagraphRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <p className="text-sm leading-6 text-muted-foreground" style={style}>
      {str(props.text || props.content)}
    </p>
  );
}

export function MarkdownRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <div className="whitespace-pre-wrap text-sm leading-6 text-foreground" style={style}>
      {str(props.markdown || props.text)}
    </div>
  );
}

export function CodeBlockRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <pre
      className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground"
      style={style}
    >
      {JSON.stringify(props.code || props.value || props, null, 2)}
    </pre>
  );
}

export function LinkRenderer({ element }) {
  const props = propsOf(element);
  const href = str(props.href || props.url);
  const style = extractJsonRendererStyle(element);
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-sm text-primary underline"
      style={style}
    >
      {str(props.label || props.text || href)}
    </a>
  ) : null;
}

export function ImageRenderer({ element }) {
  const props = propsOf(element);
  const src = str(props.src || props.url);
  const mimeType = str(props.mimeType || props.mime_type || props.contentType) || undefined;
  const style = extractJsonRendererStyle(element);
  if (!src) return null;
  return (
    <ChatImage
      src={src}
      alt={str(props.alt || 'image')}
      mimeType={mimeType}
      className="max-h-64 w-full rounded-md object-contain"
      style={style}
    />
  );
}

export function IconRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <span className="inline-flex text-sm text-muted-foreground" style={style}>
      {str(props.name || props.icon)}
    </span>
  );
}

export function AvatarRenderer({ element }) {
  const props = propsOf(element);
  const src = str(props.src || props.url);
  const label = str(props.label || props.name || 'A');
  const style = extractJsonRendererStyle(element);
  return src ? (
    <img src={src} alt={label} className="h-8 w-8 rounded-full object-cover" style={style} />
  ) : (
    <div
      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-medium"
      style={style}
    >
      {label.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function BadgeRenderer({ element }) {
  const props = propsOf(element);

  const style = extractJsonRendererStyle(element);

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
  const style = extractJsonRendererStyle(element);
  return (
    <span className="inline-flex rounded-md border border-border px-2 py-1 text-xs" style={style}>
      {str(props.text || props.label)}
    </span>
  );
}

export function ListRenderer({ element }) {
  const props = propsOf(element);
  const items = Array.isArray(props.items) ? props.items : [];

  const style = extractJsonRendererStyle(element);

  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-foreground" style={style}>
      {items.map((item, index) => (
        <li key={`list-item-${index}`}>{str(item?.label || item?.text || item)}</li>
      ))}
    </ul>
  );
}
