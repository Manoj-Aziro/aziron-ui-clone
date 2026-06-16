function Templates() {
  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground" data-testid="templates-heading">
          Templates
        </h1>
        <p className="text-muted-foreground">
          Browse reusable building blocks to accelerate new agent and flow creation.
        </p>
      </header>
      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <p className="text-muted-foreground">
          Placeholder content for the Templates route. Populate this view with curated templates
          soon.
        </p>
      </article>
    </section>
  );
}

export default Templates;
