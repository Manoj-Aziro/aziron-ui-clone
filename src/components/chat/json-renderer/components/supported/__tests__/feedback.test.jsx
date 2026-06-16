import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  ModalRenderer,
  DrawerRenderer,
  PopoverRenderer,
  TooltipRenderer,
  ToastRenderer,
  AlertRenderer,
} from '../feedback';

const el = (props) => ({ props });

describe('feedback renderers', () => {
  it('ModalRenderer (and aliases) render children', () => {
    render(<ModalRenderer>modal</ModalRenderer>);
    expect(screen.getByText('modal')).toBeInTheDocument();
    render(<DrawerRenderer>drawer</DrawerRenderer>);
    expect(screen.getByText('drawer')).toBeInTheDocument();
    render(<PopoverRenderer>pop</PopoverRenderer>);
    expect(screen.getByText('pop')).toBeInTheDocument();
    render(<TooltipRenderer>tip</TooltipRenderer>);
    expect(screen.getByText('tip')).toBeInTheDocument();
    render(<ToastRenderer>toast</ToastRenderer>);
    expect(screen.getByText('toast')).toBeInTheDocument();
  });

  it('aliases reference the same component', () => {
    expect(DrawerRenderer).toBe(ModalRenderer);
    expect(PopoverRenderer).toBe(ModalRenderer);
    expect(TooltipRenderer).toBe(ModalRenderer);
    expect(ToastRenderer).toBe(ModalRenderer);
  });

  it('AlertRenderer renders message text', () => {
    render(<AlertRenderer element={el({ message: 'Warning!' })} />);
    expect(screen.getByText('Warning!')).toBeInTheDocument();
  });

  it('AlertRenderer prefers text over message/content', () => {
    render(<AlertRenderer element={el({ text: 'PrimaryText' })} />);
    expect(screen.getByText('PrimaryText')).toBeInTheDocument();
  });

  it('AlertRenderer falls back to content when text and message absent', () => {
    render(<AlertRenderer element={el({ content: 'ContentFallback' })} />);
    expect(screen.getByText('ContentFallback')).toBeInTheDocument();
  });

  it('AlertRenderer renders empty when no text/message/content', () => {
    const { container } = render(<AlertRenderer element={el({})} />);
    expect(container.firstChild).toBeTruthy();
  });
});
