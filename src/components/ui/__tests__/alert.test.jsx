import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Alert, AlertTitle, AlertDescription } from '../alert';

describe('Alert', () => {
  it('renders default variant', () => {
    render(
      <Alert>
        <AlertTitle>Title</AlertTitle>
        <AlertDescription>Desc</AlertDescription>
      </Alert>
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Title').tagName).toBe('H5');
    expect(screen.getByText('Desc')).toBeInTheDocument();
  });

  it('renders destructive variant with custom className', () => {
    render(
      <Alert variant="destructive" className="extra">
        body
      </Alert>
    );
    expect(screen.getByRole('alert').className).toContain('extra');
  });

  it('forwards refs', () => {
    const ref = createRef();
    render(<Alert ref={ref}>x</Alert>);
    expect(ref.current).toBe(screen.getByRole('alert'));
  });
});
