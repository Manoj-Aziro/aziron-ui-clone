import { useState } from 'react';
import PropTypes from 'prop-types';
import { extractJsonRendererStyle } from '../../utils/getProps';
import { propsOf, str } from './helpers';
import { ChatImage } from '../../../generated-image/ChatImage';
import { HtmlPreview } from './HtmlPreview';

// Languages we can render a live, sandboxed preview for (alongside the source).
const PREVIEWABLE_LANGUAGES = new Set(['html', 'htm', 'xhtml', 'svg']);
const jsonRendererElementPropType = PropTypes.shape({
  props: PropTypes.shape({
    alt: PropTypes.any,
    children: PropTypes.any,
    code: PropTypes.any,
    content: PropTypes.any,
    contentType: PropTypes.any,
    href: PropTypes.any,
    html: PropTypes.any,
    icon: PropTypes.any,
    items: PropTypes.array,
    label: PropTypes.any,
    lang: PropTypes.any,
    language: PropTypes.any,
    level: PropTypes.any,
    markdown: PropTypes.any,
    mime_type: PropTypes.any,
    mimeType: PropTypes.any,
    name: PropTypes.any,
    src: PropTypes.any,
    text: PropTypes.any,
    title: PropTypes.any,
    url: PropTypes.any,
    value: PropTypes.any,
  }),
});
const rendererPropTypes = {
  element: jsonRendererElementPropType,
};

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
TextRenderer.propTypes = rendererPropTypes;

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
HeadingRenderer.propTypes = rendererPropTypes;

export function ParagraphRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <p className="text-sm leading-6 text-muted-foreground" style={style}>
      {str(props.text || props.content)}
    </p>
  );
}
ParagraphRenderer.propTypes = rendererPropTypes;

export function MarkdownRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <div className="whitespace-pre-wrap text-sm leading-6 text-foreground" style={style}>
      {str(props.markdown || props.text)}
    </div>
  );
}
MarkdownRenderer.propTypes = rendererPropTypes;

export function CodeBlockRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  const language = str(props.language || props.lang);
  const rawCode =
    props.code != null || props.value != null || props.content != null
      ? str(props.code ?? props.value ?? props.content)
      : JSON.stringify(props, null, 2);

  const canPreview = PREVIEWABLE_LANGUAGES.has(language.toLowerCase()) && rawCode.trim().length > 0;
  // Default to the rendered preview for previewable languages; otherwise show source.
  const [showPreview, setShowPreview] = useState(canPreview);

  const codeView = (
    <pre
      className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground"
      style={canPreview ? undefined : style}
    >
      {!canPreview && language ? (
        <div className="mb-1 text-[11px] text-muted-foreground">{language}</div>
      ) : null}
      <code>{rawCode}</code>
    </pre>
  );

  if (!canPreview) {
    return codeView;
  }

  return (
    <div className="overflow-hidden rounded-md border border-border" style={style}>
      <div className="flex items-center gap-1 border-b border-border bg-muted/30 px-2 py-1">
        <span className="mr-auto text-[11px] uppercase tracking-wide text-muted-foreground">
          {language}
        </span>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className={`rounded px-2 py-0.5 text-[11px] transition-colors ${
            showPreview
              ? 'bg-background font-medium text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Preview
        </button>
        <button
          type="button"
          onClick={() => setShowPreview(false)}
          className={`rounded px-2 py-0.5 text-[11px] transition-colors ${
            showPreview
              ? 'text-muted-foreground hover:text-foreground'
              : 'bg-background font-medium text-foreground'
          }`}
        >
          Code
        </button>
      </div>
      {showPreview ? (
        <HtmlPreview
          html={rawCode}
          title={`${language} preview`}
          className="block h-80 w-full border-0 bg-white"
        />
      ) : (
        <pre className="overflow-x-auto bg-muted/30 p-2 text-xs text-foreground">
          <code>{rawCode}</code>
        </pre>
      )}
    </div>
  );
}
CodeBlockRenderer.propTypes = rendererPropTypes;

export function HtmlRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  const html = str(props.html ?? props.code ?? props.value ?? props.content);
  if (!html.trim()) return null;
  return (
    <div className="overflow-hidden rounded-md border border-border" style={style}>
      <HtmlPreview html={html} className="block h-80 w-full border-0 bg-white" />
    </div>
  );
}
HtmlRenderer.propTypes = rendererPropTypes;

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
LinkRenderer.propTypes = rendererPropTypes;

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
ImageRenderer.propTypes = rendererPropTypes;

export function IconRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <span className="inline-flex text-sm text-muted-foreground" style={style}>
      {str(props.name || props.icon)}
    </span>
  );
}
IconRenderer.propTypes = rendererPropTypes;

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
AvatarRenderer.propTypes = rendererPropTypes;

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
BadgeRenderer.propTypes = rendererPropTypes;

export function ChipRenderer({ element }) {
  const props = propsOf(element);
  const style = extractJsonRendererStyle(element);
  return (
    <span className="inline-flex rounded-md border border-border px-2 py-1 text-xs" style={style}>
      {str(props.text || props.label)}
    </span>
  );
}
ChipRenderer.propTypes = rendererPropTypes;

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
ListRenderer.propTypes = rendererPropTypes;
