import { useTranslation } from 'react-i18next';

function Connectors() {
  const { t } = useTranslation('connection');

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">{t('title', 'Connectors')}</h1>
        <p className="text-muted-foreground">
          {t(
            'description',
            'Configure integrations and data pipelines that feed your automation stack.'
          )}
        </p>
      </header>
      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <p className="text-muted-foreground">
          {t(
            'placeHolder',
            'Placeholder content for the Connectors route. Wire up connector management here later.'
          )}
        </p>
      </article>
    </section>
  );
}

export default Connectors;
