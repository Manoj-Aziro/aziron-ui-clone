function Usage() {
  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground" data-testid="usage-heading">
          Usage
        </h1>
        <p className="text-muted-foreground">
          Keep track of consumption, quotas, and billing insights across the platform.
        </p>
      </header>
      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <p className="text-muted-foreground">
          Placeholder content for the Usage route. Add charts and reports in the upcoming release.
        </p>
      </article>
    </section>
  );
}

export default Usage;
