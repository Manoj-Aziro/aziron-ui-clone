import CounterControls from '@/components/CounterControls';
import { APP_DESCRIPTION, APP_NAME } from '@/constants';
import { useAppSelector } from '@/hooks/useRedux';
import { formatStatus } from '@/utils';

function Home() {
  const { value, status, error } = useAppSelector((state) => state.counter);

  return (
    <section className="space-y-6  px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-wide text-muted-foreground">Welcome to</p>
        <h1 className="text-4xl font-bold text-foreground">{APP_NAME}</h1>
        <p className="max-w-xl text-base text-muted-foreground">{APP_DESCRIPTION}</p>
      </header>

      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-start gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-foreground">Counter</h2>
            <p className="text-sm text-muted-foreground">
              Status: <span className="font-medium text-foreground">{formatStatus(status)}</span>
              {error ? <span className="pl-1 text-destructive">— {error}</span> : null}
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Value: {value}
          </span>
        </div>

        <CounterControls />
      </article>
    </section>
  );
}

export default Home;
