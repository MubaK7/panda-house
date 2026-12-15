import React from 'react';

interface PandaLogoProps {
  size?: number;
  className?: string;
}

export const PandaLogo: React.FC<PandaLogoProps> = ({ size = 40, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect width="64" height="64" rx="16" fill="#171717" />
    <circle cx="19" cy="19" r="7" fill="#FAF7F2" />
    <circle cx="45" cy="19" r="7" fill="#FAF7F2" />
    <circle cx="32" cy="34" r="18" fill="#FAF7F2" />
    <ellipse cx="25" cy="31" rx="4.5" ry="5.5" transform="rotate(-14 25 31)" fill="#171717" />
    <ellipse cx="39" cy="31" rx="4.5" ry="5.5" transform="rotate(14 39 31)" fill="#171717" />
    <circle cx="25.5" cy="30.5" r="1.6" fill="#FAF7F2" />
    <circle cx="38.5" cy="30.5" r="1.6" fill="#FAF7F2" />
    <ellipse cx="32" cy="38" rx="3.4" ry="2.4" fill="#C83E1B" />
    <path d="M27.5 42.5c1.5 2 7.5 2 9 0" stroke="#171717" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
