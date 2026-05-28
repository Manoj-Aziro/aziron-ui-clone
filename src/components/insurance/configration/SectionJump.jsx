const SECTION_NAV = [
  { id: 'section-insurer', label: 'Insurer & contacts' },
  { id: 'section-default-coverage', label: 'Default coverage' },
  { id: 'section-premium', label: 'Premium by age' },
  { id: 'section-windows', label: 'Enrollment windows' },
  { id: 'section-documents', label: 'Supporting documents' },
];

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export default function SectionJumpNav() {
  return (
    <nav
      aria-label="Insurance setup sections"
      className="sticky top-0 z-10 -mx-1 mb-5 px-1 py-3 bg-background/95 backdrop-blur-sm border-b border-border"
    >
      <ul className="flex flex-wrap gap-2">
        {SECTION_NAV.map(({ id, label }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => scrollToSection(id)}
              className="inline-flex h-8 items-center px-3 rounded-full text-xs font-medium text-muted-foreground border border-border hover:bg-muted hover:text-foreground transition-colors"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
