export function BrandMark() {
  return <svg viewBox="0 0 32 32" aria-hidden="true">
    <rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor" />
    <g fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--on-accent)" }}>
      <path d="M16 8v16" />
      <path d="M8.5 12.5h4M8.5 16.5h4M8.5 20.5h2.5" opacity=".75" />
      <path d="m19.5 16.5 2.4 2.4 4-4.8" />
    </g>
  </svg>;
}
