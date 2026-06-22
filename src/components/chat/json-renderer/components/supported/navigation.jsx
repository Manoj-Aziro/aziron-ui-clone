import { arr, isRecord, propsOf, str } from './helpers';

export function NavBarRenderer({ element, children }) {
  const props = propsOf(element);
  const brand = str(props.brand || props.title || props.name);
  const links = arr(props.links || props.items);

  return (
    <nav className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2">
      {brand ? <span className="mr-2 text-sm font-semibold text-foreground">{brand}</span> : null}

      {links.map((link, index) => {
        const href = str(link?.href || link?.url || '#');
        // For object links without a text key, fall back to the href rather than
        // dumping the raw object; for primitive links, use the value itself.
        const label = str(
          link?.label || link?.title || link?.text || (isRecord(link) ? href : link)
        );

        return (
          <a
            key={`nav-link-${index}`}
            href={href}
            target={href.startsWith('http') ? '_blank' : undefined}
            rel={href.startsWith('http') ? 'noreferrer' : undefined}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {label}
          </a>
        );
      })}

      {children}
    </nav>
  );
}

export function SideBarRenderer({ children }) {
  return <aside className="space-y-2 rounded-md border border-border p-2">{children}</aside>;
}

export function BreadcrumbRenderer({ element }) {
  const props = propsOf(element);
  const items = arr(props.items);
  return (
    <div className="text-xs text-muted-foreground">
      {items
        .map((item) =>
          str(item?.label || item?.title || item?.text || (isRecord(item) ? '' : item))
        )
        .filter(Boolean)
        .join(' / ')}
    </div>
  );
}

export function PaginationRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="text-xs text-muted-foreground">{`Page ${str(props.page || 1)} of ${str(props.totalPages || 1)}`}</div>
  );
}

export function StepperRenderer({ element }) {
  const props = propsOf(element);
  const steps = arr(props.steps);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((step, index) => (
        <span key={`step-${index}`} className="rounded-full border border-border px-2 py-1 text-xs">
          {str(step?.label || step?.title || step?.text || (isRecord(step) ? '' : step))}
        </span>
      ))}
    </div>
  );
}
