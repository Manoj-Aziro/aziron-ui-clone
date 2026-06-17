import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock ChatImage so we don't pull in its auth-fetch/redux/context dependencies.
// The stub records the props it receives so we can assert ImageRenderer wiring.
vi.mock('../../../../generated-image/ChatImage', () => ({
  ChatImage: (props) => (
    <img
      data-testid="chat-image"
      data-src={props.src}
      data-alt={props.alt}
      data-mimetype={props.mimeType ?? ''}
      className={props.className}
      style={props.style}
    />
  ),
}));

import {
  TextRenderer,
  HeadingRenderer,
  ParagraphRenderer,
  MarkdownRenderer,
  CodeBlockRenderer,
  LinkRenderer,
  ImageRenderer,
  IconRenderer,
  AvatarRenderer,
  BadgeRenderer,
  ChipRenderer,
  ListRenderer,
} from '../content';

describe('content.jsx renderers', () => {
  describe('TextRenderer', () => {
    it('renders text prop and applies extracted style', () => {
      const { container } = render(
        <TextRenderer element={{ props: { text: 'Hello text', style: { fontWeight: 700 } } }} />
      );
      const p = container.querySelector('p');
      expect(p).toHaveTextContent('Hello text');
      // extractJsonRendererStyle merges props.style and resets color to ''
      expect(p).toHaveStyle({ fontWeight: '700' });
    });

    it('falls back through content/value/label/title/children', () => {
      const { container, rerender } = render(
        <TextRenderer element={{ props: { content: 'from content' } }} />
      );
      expect(container.querySelector('p')).toHaveTextContent('from content');

      rerender(<TextRenderer element={{ props: { value: 'from value' } }} />);
      expect(container.querySelector('p')).toHaveTextContent('from value');

      rerender(<TextRenderer element={{ props: { label: 'from label' } }} />);
      expect(container.querySelector('p')).toHaveTextContent('from label');

      rerender(<TextRenderer element={{ props: { title: 'from title' } }} />);
      expect(container.querySelector('p')).toHaveTextContent('from title');

      rerender(<TextRenderer element={{ props: { children: 'from children' } }} />);
      expect(container.querySelector('p')).toHaveTextContent('from children');
    });

    it('renders empty string when no props at all', () => {
      const { container } = render(<TextRenderer element={{}} />);
      expect(container.querySelector('p')).toHaveTextContent('');
    });
  });

  describe('HeadingRenderer', () => {
    it('renders an h-tag of the given level using children', () => {
      const { container } = render(
        <HeadingRenderer element={{ props: { level: 2, children: 'Child Heading' } }} />
      );
      const h2 = container.querySelector('h2');
      expect(h2).not.toBeNull();
      expect(h2).toHaveTextContent('Child Heading');
    });

    it('defaults to h3 and uses text/title fallback when no children', () => {
      const { container, rerender } = render(
        <HeadingRenderer element={{ props: { text: 'Heading text' } }} />
      );
      const h3 = container.querySelector('h3');
      expect(h3).not.toBeNull();
      expect(h3).toHaveTextContent('Heading text');

      rerender(<HeadingRenderer element={{ props: { title: 'Heading title' } }} />);
      expect(container.querySelector('h3')).toHaveTextContent('Heading title');
    });
  });

  describe('ParagraphRenderer', () => {
    it('renders text prop', () => {
      const { container } = render(
        <ParagraphRenderer element={{ props: { text: 'Paragraph text' } }} />
      );
      expect(container.querySelector('p')).toHaveTextContent('Paragraph text');
    });

    it('falls back to content prop', () => {
      const { container } = render(
        <ParagraphRenderer element={{ props: { content: 'Paragraph content' } }} />
      );
      expect(container.querySelector('p')).toHaveTextContent('Paragraph content');
    });
  });

  describe('MarkdownRenderer', () => {
    it('renders markdown prop', () => {
      const { container } = render(
        <MarkdownRenderer element={{ props: { markdown: '# Title' } }} />
      );
      expect(container.querySelector('div')).toHaveTextContent('# Title');
    });

    it('falls back to text prop', () => {
      const { container } = render(
        <MarkdownRenderer element={{ props: { text: 'plain text' } }} />
      );
      expect(container.querySelector('div')).toHaveTextContent('plain text');
    });
  });

  describe('CodeBlockRenderer', () => {
    it('stringifies code prop', () => {
      const { container } = render(
        <CodeBlockRenderer element={{ props: { code: { a: 1 } } }} />
      );
      const pre = container.querySelector('pre');
      expect(pre.textContent).toContain('"a": 1');
    });

    it('falls back to value prop', () => {
      const { container } = render(
        <CodeBlockRenderer element={{ props: { value: 'some-value' } }} />
      );
      expect(container.querySelector('pre').textContent).toContain('some-value');
    });

    it('falls back to the whole props object', () => {
      const { container } = render(
        <CodeBlockRenderer element={{ props: { foo: 'bar' } }} />
      );
      expect(container.querySelector('pre').textContent).toContain('"foo": "bar"');
    });
  });

  describe('LinkRenderer', () => {
    it('renders an anchor with href and label', () => {
      render(
        <LinkRenderer element={{ props: { href: 'https://example.com', label: 'Click me' } }} />
      );
      const link = screen.getByRole('link', { name: 'Click me' });
      expect(link).toHaveAttribute('href', 'https://example.com');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noreferrer');
    });

    it('uses url fallback and falls back to href text when no label/text', () => {
      render(<LinkRenderer element={{ props: { url: 'https://fallback.com' } }} />);
      const link = screen.getByRole('link', { name: 'https://fallback.com' });
      expect(link).toHaveAttribute('href', 'https://fallback.com');
    });

    it('returns null when no href/url present', () => {
      const { container } = render(<LinkRenderer element={{ props: {} }} />);
      expect(container.querySelector('a')).toBeNull();
      expect(container.firstChild).toBeNull();
    });
  });

  describe('ImageRenderer', () => {
    it('renders ChatImage with resolved src/alt/mimeType', () => {
      render(
        <ImageRenderer
          element={{
            props: { src: '/img.png', alt: 'my image', mimeType: 'image/png' },
          }}
        />
      );
      const img = screen.getByTestId('chat-image');
      expect(img).toHaveAttribute('data-src', '/img.png');
      expect(img).toHaveAttribute('data-alt', 'my image');
      expect(img).toHaveAttribute('data-mimetype', 'image/png');
    });

    it('falls back to url for src, mime_type/contentType, and default alt', () => {
      render(
        <ImageRenderer element={{ props: { url: '/u.png', mime_type: 'image/jpeg' } }} />
      );
      const img = screen.getByTestId('chat-image');
      expect(img).toHaveAttribute('data-src', '/u.png');
      expect(img).toHaveAttribute('data-alt', 'image');
      expect(img).toHaveAttribute('data-mimetype', 'image/jpeg');
    });

    it('uses contentType fallback for mimeType', () => {
      render(
        <ImageRenderer element={{ props: { src: '/c.png', contentType: 'image/webp' } }} />
      );
      expect(screen.getByTestId('chat-image')).toHaveAttribute('data-mimetype', 'image/webp');
    });

    it('returns null when no src/url', () => {
      const { container } = render(<ImageRenderer element={{ props: {} }} />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe('IconRenderer', () => {
    it('renders the name prop', () => {
      const { container } = render(
        <IconRenderer element={{ props: { name: 'star' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('star');
    });

    it('falls back to icon prop', () => {
      const { container } = render(
        <IconRenderer element={{ props: { icon: 'heart' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('heart');
    });
  });

  describe('AvatarRenderer', () => {
    it('renders an img when src is present', () => {
      const { container } = render(
        <AvatarRenderer element={{ props: { src: '/avatar.png', label: 'Jane' } }} />
      );
      const img = container.querySelector('img');
      expect(img).toHaveAttribute('src', '/avatar.png');
      expect(img).toHaveAttribute('alt', 'Jane');
    });

    it('uses url fallback for the img src', () => {
      const { container } = render(
        <AvatarRenderer element={{ props: { url: '/u-avatar.png', name: 'John' } }} />
      );
      const img = container.querySelector('img');
      expect(img).toHaveAttribute('src', '/u-avatar.png');
      expect(img).toHaveAttribute('alt', 'John');
    });

    it('renders initials fallback when no src/url', () => {
      const { container } = render(
        <AvatarRenderer element={{ props: { label: 'dominic' } }} />
      );
      expect(container.querySelector('img')).toBeNull();
      expect(container.querySelector('div')).toHaveTextContent('DO');
    });

    it('renders default "A" initials when no label/name/src', () => {
      const { container } = render(<AvatarRenderer element={{ props: {} }} />);
      expect(container.querySelector('div')).toHaveTextContent('A');
    });
  });

  describe('BadgeRenderer', () => {
    it('renders text prop', () => {
      const { container } = render(
        <BadgeRenderer element={{ props: { text: 'NEW' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('NEW');
    });

    it('falls back to label prop', () => {
      const { container } = render(
        <BadgeRenderer element={{ props: { label: 'BETA' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('BETA');
    });
  });

  describe('ChipRenderer', () => {
    it('renders text prop', () => {
      const { container } = render(
        <ChipRenderer element={{ props: { text: 'chip-text' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('chip-text');
    });

    it('falls back to label prop', () => {
      const { container } = render(
        <ChipRenderer element={{ props: { label: 'chip-label' } }} />
      );
      expect(container.querySelector('span')).toHaveTextContent('chip-label');
    });
  });

  describe('ListRenderer', () => {
    it('renders list items from label/text/raw value', () => {
      const { container } = render(
        <ListRenderer
          element={{
            props: {
              items: [{ label: 'first' }, { text: 'second' }, 'third'],
            },
          }}
        />
      );
      const lis = within(container.querySelector('ul')).getAllByRole('listitem');
      expect(lis).toHaveLength(3);
      expect(lis[0]).toHaveTextContent('first');
      expect(lis[1]).toHaveTextContent('second');
      expect(lis[2]).toHaveTextContent('third');
    });

    it('renders an empty list when items is not an array', () => {
      const { container } = render(
        <ListRenderer element={{ props: { items: 'not-an-array' } }} />
      );
      const ul = container.querySelector('ul');
      expect(ul).not.toBeNull();
      expect(within(ul).queryAllByRole('listitem')).toHaveLength(0);
    });
  });
});
