export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="1S5 HUB" fill="none">
      <defs>
        <linearGradient id="lg-1s5" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--color-primary)" />
          <stop offset="1" stopColor="var(--color-electric)" />
        </linearGradient>
      </defs>
      <path d="M24 3 42 13.5v21L24 45 6 34.5v-21L24 3Z" stroke="url(#lg-1s5)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 18.5 19.5 16v16" stroke="var(--color-foreground)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M33 16.5h-6.5l-1 7a5 5 0 1 1-1.2 7.6"
        stroke="url(#lg-1s5)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5" dir="ltr">
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">
        <span className="text-brand">1S5</span> <span className="text-foreground">HUB</span>
      </span>
    </span>
  );
}
