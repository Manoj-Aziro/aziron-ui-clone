import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Connectors from '../Connectors';
import Logs from '../Logs';

const tSpy = vi.fn((key, fallback) => fallback ?? `translated:${key}`);
const useTranslationSpy = vi.fn((namespace) => ({ t: tSpy, i18n: { language: namespace } }));

vi.mock('react-i18next', () => ({
  useTranslation: (ns) => useTranslationSpy(ns),
}));

describe('Connectors and Logs pages', () => {
  it('renders connectors content with fallback defaults and connection namespace', () => {
    render(<Connectors />);

    expect(useTranslationSpy).toHaveBeenCalledWith('connection');
    expect(screen.getByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
    expect(
      screen.getByText('Configure integrations and data pipelines that feed your automation stack.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Placeholder content for the Connectors route. Wire up connector management here later.'
      )
    ).toBeInTheDocument();

    expect(tSpy).toHaveBeenCalledWith('title', 'Connectors');
    expect(tSpy).toHaveBeenCalledWith(
      'description',
      'Configure integrations and data pipelines that feed your automation stack.'
    );
    expect(tSpy).toHaveBeenCalledWith(
      'placeHolder',
      'Placeholder content for the Connectors route. Wire up connector management here later.'
    );
  });

  it('renders logs content with translated keys and logs namespace', () => {
    render(<Logs />);

    expect(useTranslationSpy).toHaveBeenCalledWith('logs');
    expect(screen.getByRole('heading', { name: 'translated:title' })).toBeInTheDocument();
    expect(screen.getByText('translated:subtitle')).toBeInTheDocument();
    expect(screen.getByText('translated:placeholderContent')).toBeInTheDocument();

    expect(tSpy).toHaveBeenCalledWith('title');
    expect(tSpy).toHaveBeenCalledWith('subtitle');
    expect(tSpy).toHaveBeenCalledWith('placeholderContent');
  });
});
