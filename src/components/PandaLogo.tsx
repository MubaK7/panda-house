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
    {/* Panda Ears */}
    <circle cx="19" cy="17" r="6.5" fill="#FAF7F2" />
    <circle cx="45" cy="17" r="6.5" fill="#FAF7F2" />
    <circle cx="19" cy="17" r="3.2" fill="#2A2724" />
    <circle cx="45" cy="17" r="3.2" fill="#2A2724" />
    {/* Panda Head */}
    <circle cx="32" cy="27" r="15.5" fill="#FAF7F2" />
    {/* Eye Patches & Eyes */}
    <ellipse cx="25.5" cy="24.5" rx="4" ry="4.8" transform="rotate(-14 25.5 24.5)" fill="#171717" />
    <ellipse cx="38.5" cy="24.5" rx="4" ry="4.8" transform="rotate(14 38.5 24.5)" fill="#171717" />
    <circle cx="26" cy="23.8" r="1.4" fill="#FAF7F2" />
    <circle cx="38" cy="23.8" r="1.4" fill="#FAF7F2" />
    {/* Rosy Cheeks & Smile */}
    <circle cx="21" cy="29.5" r="2.2" fill="#F4A28C" opacity="0.7" />
    <circle cx="43" cy="29.5" r="2.2" fill="#F4A28C" opacity="0.7" />
    <ellipse cx="32" cy="29.2" rx="2.7" ry="1.9" fill="#171717" />
    <path d="M28.5 32.2c1.2 1.6 5.8 1.6 7 0" stroke="#171717" strokeWidth="1.9" strokeLinecap="round" />

    {/* Juicy Burger Held at Bottom */}
    {/* Top Sesame Bun */}
    <path d="M19 43.5c0-5 5.8-8.2 13-8.2s13 3.2 13 8.2H19Z" fill="#E69A3A" stroke="#171717" strokeWidth="1.4" />
    <circle cx="27" cy="39.5" r="0.9" fill="#FFF3D6" />
    <circle cx="32.5" cy="38.2" r="0.9" fill="#FFF3D6" />
    <circle cx="37.5" cy="40" r="0.9" fill="#FFF3D6" />
    {/* Crisp Lettuce */}
    <path d="M17.5 44.5c2.2-1.2 4.3 1.2 6.5 0s4.3 1.2 6.5 0 4.3 1.2 6.5 0 4.3 1.2 6.5 0 2.5 0.5 3 1.2" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" />
    {/* Melted Cheddar Cheese */}
    <path d="M19 46.5h26l-3 3.2-3.5-2-6.5 3.3-6.5-3.3-3.5 2-3-3.2Z" fill="#FACC15" />
    {/* Grilled Beef Patty */}
    <rect x="18.5" y="48.5" width="27" height="4.4" rx="2.2" fill="#7C2D12" stroke="#171717" strokeWidth="1.2" />
    {/* Bottom Bun */}
    <path d="M20 53h24c0 2.8-2.6 4.6-6.2 4.6H26.2C22.6 57.6 20 55.8 20 53Z" fill="#D9822B" stroke="#171717" strokeWidth="1.3" />

    {/* Panda Paws Holding Burger */}
    <ellipse cx="17.5" cy="48.5" rx="3.8" ry="3.2" transform="rotate(-18 17.5 48.5)" fill="#171717" stroke="#FAF7F2" strokeWidth="1.2" />
    <ellipse cx="46.5" cy="48.5" rx="3.8" ry="3.2" transform="rotate(18 46.5 48.5)" fill="#171717" stroke="#FAF7F2" strokeWidth="1.2" />
  </svg>
);
