import { useTranslation } from 'react-i18next';

function Logs() {
  const { t } = useTranslation('logs');
  
  return (
    <section className="space-y-6  px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">{t('title')}</h1>
        <p className="text-muted-foreground">
          {t('subtitle')}
        </p>
      </header>
      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <p className="text-muted-foreground">
          {t('placeholderContent')}
        </p>
      </article>
    </section>
  );
}

export default Logs;
