import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="flex flex-col items-center justify-center gap-6 py-20 text-center w-full max-w-[1920px] mx-auto">
      <div className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">404</p>
        <h1 className="text-4xl font-bold text-foreground" data-testid="not-found-heading">
          Page not found
        </h1>
        <p className="text-muted-foreground">
          The page you are looking for might have been removed, had its name changed, or is
          temporarily unavailable.
        </p>
      </div>
      <Link
        to="/"
        className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
      >
        Go back home
      </Link>
    </section>
  );
}
