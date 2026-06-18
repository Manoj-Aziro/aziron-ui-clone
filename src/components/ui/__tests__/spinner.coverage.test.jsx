import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Spinner } from '@/components/ui/spinner';

// Helper: the rendered svg/icon is the root element of the container.
const root = (container) => container.querySelector('svg, div');

describe('Spinner', () => {
  it('renders the default variant (LoaderIcon) when no variant given', () => {
    const { container } = render(<Spinner data-testid="sp-default" />);
    const el = container.querySelector('[data-testid="sp-default"]');
    expect(el).toBeTruthy();
    // lucide icons render as svg with animate-spin from cn()
    expect(el.tagName.toLowerCase()).toBe('svg');
    expect(el.getAttribute('class')).toContain('animate-spin');
  });

  it('renders the default variant for an unknown variant value', () => {
    const { container } = render(<Spinner variant="not-a-real-variant" data-testid="sp-unknown" />);
    const el = container.querySelector('[data-testid="sp-unknown"]');
    expect(el).toBeTruthy();
    expect(el.tagName.toLowerCase()).toBe('svg');
    expect(el.getAttribute('class')).toContain('animate-spin');
  });

  it('forwards arbitrary props and merges className on the default variant', () => {
    const { container } = render(
      <Spinner className="custom-class" aria-label="loading" data-testid="sp-props" />,
    );
    const el = container.querySelector('[data-testid="sp-props"]');
    expect(el).toBeTruthy();
    expect(el.getAttribute('class')).toContain('custom-class');
    expect(el.getAttribute('class')).toContain('animate-spin');
    expect(el.getAttribute('aria-label')).toBe('loading');
  });

  it('renders the circle variant', () => {
    const { container } = render(<Spinner variant="circle" data-testid="sp-circle" />);
    const el = container.querySelector('[data-testid="sp-circle"]');
    expect(el).toBeTruthy();
    expect(el.tagName.toLowerCase()).toBe('svg');
    expect(el.getAttribute('class')).toContain('animate-spin');
  });

  it('renders the pinwheel variant', () => {
    const { container } = render(<Spinner variant="pinwheel" data-testid="sp-pinwheel" />);
    const el = container.querySelector('[data-testid="sp-pinwheel"]');
    expect(el).toBeTruthy();
    expect(el.tagName.toLowerCase()).toBe('svg');
    expect(el.getAttribute('class')).toContain('animate-spin');
  });

  it('renders the circle-filled variant with two layered icons and default size', () => {
    const { container } = render(<Spinner variant="circle-filled" />);
    const wrapper = container.querySelector('div.relative');
    expect(wrapper).toBeTruthy();
    // default size = 24 applied to wrapper style
    expect(wrapper.style.width).toBe('24px');
    expect(wrapper.style.height).toBe('24px');
    // two layered loader-circle svgs (foreground + background)
    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBe(2);
    // background layer gets opacity utility classes via cn()
    const opacityLayer = container.querySelector('.opacity-20');
    expect(opacityLayer).toBeTruthy();
  });

  it('honors a custom size for circle-filled and forwards className', () => {
    const { container } = render(
      <Spinner variant="circle-filled" size={48} className="cf-class" />,
    );
    const wrapper = container.querySelector('div.relative');
    expect(wrapper.style.width).toBe('48px');
    expect(wrapper.style.height).toBe('48px');
    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBe(2);
    svgs.forEach((svg) => {
      expect(svg.getAttribute('class')).toContain('cf-class');
      expect(svg.getAttribute('width')).toBe('48');
      expect(svg.getAttribute('height')).toBe('48');
    });
  });

  it('renders the ellipsis variant with three animated circles and a title', () => {
    const { container } = render(<Spinner variant="ellipsis" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    // default size = 24
    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('height')).toBe('24');
    expect(container.querySelector('title')?.textContent).toBe('Loading...');
    expect(container.querySelectorAll('circle').length).toBe(3);
    expect(container.querySelectorAll('animate').length).toBe(3);
  });

  it('renders the ellipsis variant with a custom size', () => {
    const { container } = render(<Spinner variant="ellipsis" size={36} />);
    const svg = container.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('36');
    expect(svg.getAttribute('height')).toBe('36');
  });

  it('renders the ring variant with two pulse circles', () => {
    const { container } = render(<Spinner variant="ring" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('viewBox')).toBe('0 0 44 44');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(container.querySelectorAll('circle').length).toBe(2);
    // each circle has two animate children -> 4 total
    expect(container.querySelectorAll('animate').length).toBe(4);
  });

  it('renders the bars variant with three rects and an inline style block', () => {
    const { container } = render(<Spinner variant="bars" size={30} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('width')).toBe('30');
    expect(svg.getAttribute('height')).toBe('30');
    expect(container.querySelectorAll('rect').length).toBe(3);
    const styleTag = container.querySelector('style');
    expect(styleTag).toBeTruthy();
    expect(styleTag.textContent).toContain('spinner-bars-animation');
    expect(container.querySelector('.spinner-bars-2')).toBeTruthy();
    expect(container.querySelector('.spinner-bars-3')).toBeTruthy();
  });

  it('renders the infinite variant with an animated path', () => {
    const { container } = render(<Spinner variant="infinite" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('viewBox')).toBe('0 0 100 100');
    expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid');
    const path = container.querySelector('path');
    expect(path).toBeTruthy();
    expect(path.getAttribute('stroke')).toBe('currentColor');
    expect(container.querySelector('animate')).toBeTruthy();
  });

  it('forwards props through Spinner to svg-based variants', () => {
    const { container } = render(
      <Spinner variant="ring" data-testid="sp-ring" aria-label="busy" />,
    );
    const el = container.querySelector('[data-testid="sp-ring"]');
    expect(el).toBeTruthy();
    expect(el.getAttribute('aria-label')).toBe('busy');
  });

  it('exposes a usable root element for every variant', () => {
    const variants = [
      undefined,
      'circle',
      'pinwheel',
      'circle-filled',
      'ellipsis',
      'ring',
      'bars',
      'infinite',
    ];
    variants.forEach((variant) => {
      const { container, unmount } = render(<Spinner variant={variant} />);
      expect(root(container)).toBeTruthy();
      unmount();
    });
  });
});
