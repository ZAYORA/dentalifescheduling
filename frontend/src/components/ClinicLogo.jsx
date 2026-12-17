import React from 'react';

export function ClinicLogo({ variant = 'sidebar', subtitle = 'PORTAL DOKTER' }) {
  if (variant === 'hero') {
    return (
      <div className="brand-hero" aria-label="Dentalife">
        <ClinicLogo variant="mark" />
        <span>dentalife<span className="brand-dot">.</span></span>
      </div>
    );
  }

  const mark = (
    <span className="brand-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 5c-2.1 0-2.9-1.7-5-1.7C4.5 3.3 3 5.1 3 7.7c0 2.1 1 3.1 1.5 5.8.4 2.2 1 6.3 2.8 6.3 1.4 0 1.8-2 2.4-4.1.5-1.8 1.3-2.7 2.3-2.7s1.8.9 2.3 2.7c.6 2.1 1 4.1 2.4 4.1 1.8 0 2.4-4.1 2.8-6.3.5-2.7 1.5-3.7 1.5-5.8 0-2.6-1.5-4.4-4-4.4-2.1 0-2.9 1.7-5 1.7Z" />
      </svg>
    </span>
  );

  if (variant === 'mark') return mark;

  return (
    <div className="brand-lockup">
      {mark}
      <div>
        <div className="brand-title">dentalife.</div>
        {subtitle && <div className="brand-subtitle">{subtitle}</div>}
      </div>
    </div>
  );
}
