/** Opt-in primitives. Layout (grid, alignment and gaps) belongs to the caller. */
export function Heading({ page = false, className = '', ...props }) {
  const Tag = page ? 'h1' : 'h2';
  return <Tag className={`font-display text-left tracking-tight ${page ? 'text-title' : 'text-section'} ${className}`} {...props} />;
}

const surfaces = { page: 'bg-page text-ink', band: 'bg-band text-ink', ink: 'bg-ink text-page' };

export function Band({ tone = 'page', bleed = false, className = '', children, ...props }) {
  return (
    <section className={surfaces[tone]} {...props}>
      <div className={`mx-auto max-w-7xl py-section ${bleed ? 'sm:px-gutter' : 'px-gutter'} ${className}`}>
        {children}
      </div>
    </section>
  );
}

export function InfoCard({ children }) {
  return <div className="rounded-info bg-band p-4 text-ink">{children}</div>;
}
