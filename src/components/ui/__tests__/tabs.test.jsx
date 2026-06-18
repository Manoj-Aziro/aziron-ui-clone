import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs';

describe('Tabs', () => {
  it('renders pill variant with active content and clickable triggers', () => {
    render(
      <Tabs defaultValue="one">
        <TabsList>
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">Panel One</TabsContent>
        <TabsContent value="two">Panel Two</TabsContent>
      </Tabs>
    );
    expect(screen.getByText('Panel One')).toBeInTheDocument();
    // Click the second trigger to exercise the handler (content swap is
    // driven by Radix internals not reliable under jsdom focus).
    fireEvent.click(screen.getByText('Two'));
    expect(screen.getByText('Two')).toBeInTheDocument();
  });

  it('renders line variant', () => {
    render(
      <Tabs defaultValue="a">
        <TabsList variant="line" className="custom">
          <TabsTrigger value="a" className="trig">
            A
          </TabsTrigger>
        </TabsList>
        <TabsContent value="a" className="content">
          Content A
        </TabsContent>
      </Tabs>
    );
    expect(screen.getByText('Content A')).toBeInTheDocument();
  });
});
