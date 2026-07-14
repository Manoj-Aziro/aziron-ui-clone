import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('../../../../generated-image/ChatImage', () => ({
  ChatImage: (p) => <img data-testid="chat-image" src={p.src} alt={p.alt} />,
}));

vi.mock('../HtmlPreview', () => ({
  HtmlPreview: (p) => (
    <iframe data-testid="html-preview" title={p.title} srcDoc={p.html} sandbox="" />
  ),
}));

import {
  TextRenderer,
  HeadingRenderer,
  ParagraphRenderer,
  MarkdownRenderer,
  CodeBlockRenderer,
  HtmlRenderer,
  LinkRenderer,
  ImageRenderer,
  IconRenderer,
  AvatarRenderer,
  BadgeRenderer,
  ChipRenderer,
  ListRenderer,
} from '../content';

const el = (props) => ({ props });

describe('content renderers', () => {
  it('TextRenderer renders text fallback chain', () => {
    render(<TextRenderer element={el({ text: 'Hello' })} />);
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('TextRenderer falls through to content/value/label', () => {
    const { rerender } = render(<TextRenderer element={el({ content: 'C' })} />);
    expect(screen.getByText('C')).toBeInTheDocument();
    rerender(<TextRenderer element={el({ title: 'T' })} />);
    expect(screen.getByText('T')).toBeInTheDocument();
  });

  it('HeadingRenderer prefers children then text', () => {
    const { container, rerender } = render(
      <HeadingRenderer element={el({ level: 1, children: 'Big' })} />
    );
    expect(container.querySelector('h1')).toBeTruthy();
    expect(screen.getByText('Big')).toBeInTheDocument();
    rerender(<HeadingRenderer element={el({ text: 'Mid' })} />);
    expect(screen.getByText('Mid')).toBeInTheDocument();
  });

  it('ParagraphRenderer renders text/content', () => {
    render(<ParagraphRenderer element={el({ content: 'para' })} />);
    expect(screen.getByText('para')).toBeInTheDocument();
  });

  it('MarkdownRenderer renders markdown or text', () => {
    render(<MarkdownRenderer element={el({ markdown: '# md' })} />);
    expect(screen.getByText('# md')).toBeInTheDocument();
  });

  it('CodeBlockRenderer shows source for non-previewable language', () => {
    render(<CodeBlockRenderer element={el({ language: 'js', code: 'const x = 1;' })} />);
    expect(screen.getByText('const x = 1;')).toBeInTheDocument();
    expect(screen.getByText('js')).toBeInTheDocument();
  });

  it('CodeBlockRenderer dumps props json when no code/value', () => {
    render(<CodeBlockRenderer element={el({ foo: 'bar' })} />);
    expect(screen.getByText(/"foo": "bar"/)).toBeInTheDocument();
  });

  it('CodeBlockRenderer shows preview toggle for html', () => {
    render(<CodeBlockRenderer element={el({ language: 'html', code: '<b>hi</b>' })} />);
    expect(screen.getByTestId('html-preview')).toBeInTheDocument();
    // Toggle to code view
    fireEvent.click(screen.getByText('Code'));
    expect(screen.getByText('<b>hi</b>')).toBeInTheDocument();
    // Toggle back to preview
    fireEvent.click(screen.getByText('Preview'));
    expect(screen.getByTestId('html-preview')).toBeInTheDocument();
  });

  it('HtmlRenderer renders preview or null', () => {
    const { container } = render(<HtmlRenderer element={el({ html: '<p>x</p>' })} />);
    expect(screen.getByTestId('html-preview')).toBeInTheDocument();

    const { container: empty } = render(<HtmlRenderer element={el({ html: '   ' })} />);
    expect(empty.firstChild).toBeNull();
    expect(container).toBeTruthy();
  });

  it('LinkRenderer renders anchor or null', () => {
    render(<LinkRenderer element={el({ href: 'https://x.com', label: 'X' })} />);
    expect(screen.getByRole('link', { name: 'X' })).toHaveAttribute('href', 'https://x.com');

    const { container } = render(<LinkRenderer element={el({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('ImageRenderer renders ChatImage or null', () => {
    render(<ImageRenderer element={el({ src: '/img.png', alt: 'pic' })} />);
    expect(screen.getByTestId('chat-image')).toBeInTheDocument();

    const { container } = render(<ImageRenderer element={el({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('IconRenderer renders icon name', () => {
    render(<IconRenderer element={el({ name: 'star' })} />);
    expect(screen.getByText('star')).toBeInTheDocument();
  });

  it('AvatarRenderer renders image or initials fallback', () => {
    render(<AvatarRenderer element={el({ src: '/a.png', name: 'Bob' })} />);
    expect(screen.getByAltText('Bob')).toBeInTheDocument();

    render(<AvatarRenderer element={el({ name: 'Alice' })} />);
    expect(screen.getByText('AL')).toBeInTheDocument();
  });

  it('BadgeRenderer and ChipRenderer render label/text', () => {
    render(<BadgeRenderer element={el({ text: 'New' })} />);
    expect(screen.getByText('New')).toBeInTheDocument();
    render(<ChipRenderer element={el({ label: 'Tag' })} />);
    expect(screen.getByText('Tag')).toBeInTheDocument();
  });

  it('ListRenderer renders items', () => {
    render(<ListRenderer element={el({ items: ['a', { label: 'b' }, { text: 'c' }] })} />);
    expect(screen.getByText('a')).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
    expect(screen.getByText('c')).toBeInTheDocument();
  });

  it('ListRenderer handles missing items', () => {
    const { container } = render(<ListRenderer element={el({})} />);
    expect(container.querySelector('ul')).toBeTruthy();
  });
});
