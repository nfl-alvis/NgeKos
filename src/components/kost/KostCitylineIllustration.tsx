/** Bespoke editorial cityscape vector for the Explore Kost header, aligned with NgeKos's warm paper & espresso tokens. */
export default function KostCitylineIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 460 184"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Distant hill ridge & warm morning sun halo */}
      <circle cx="332" cy="54" r="24" fill="#F4EFE1" />
      <circle cx="332" cy="54" r="14" fill="#F5D061" fillOpacity="0.45" />
      <path
        d="M28 176C68 150 118 144 168 158C220 172 276 142 332 146C378 149 414 158 438 176H28Z"
        fill="#F4F2EC"
      />

      {/* Minimal background city & campus blocks */}
      <path
        d="M54 176V96L74 84L94 96V176H54Z"
        fill="#ECE8DE"
        stroke="#D4CEC0"
        strokeWidth="1.2"
      />
      <rect x="64" y="108" width="8" height="10" rx="1" fill="#FDFCF9" />
      <rect x="76" y="108" width="8" height="10" rx="1" fill="#FDFCF9" />
      <rect x="64" y="126" width="8" height="10" rx="1" fill="#FDFCF9" />
      <rect x="76" y="126" width="8" height="10" rx="1" fill="#FDFCF9" />

      <rect
        x="170"
        y="76"
        width="54"
        height="100"
        fill="#ECE8DE"
        stroke="#D4CEC0"
        strokeWidth="1.2"
      />
      <path d="M166 76L197 58L228 76H166Z" fill="#E3DDD0" stroke="#D4CEC0" strokeWidth="1.2" />
      <circle cx="197" cy="96" r="7" fill="#FDFCF9" stroke="#C2BBA9" strokeWidth="1.2" />
      <path d="M197 96V92.5M197 96L199.5 97.5" stroke="#78716C" strokeWidth="1.2" strokeLinecap="round" />

      <rect
        x="376"
        y="88"
        width="50"
        height="88"
        fill="#ECE8DE"
        stroke="#D4CEC0"
        strokeWidth="1.2"
      />
      <rect x="386" y="102" width="12" height="8" rx="1" fill="#FDFCF9" />
      <rect x="404" y="102" width="12" height="8" rx="1" fill="#FDFCF9" />
      <rect x="386" y="118" width="12" height="8" rx="1" fill="#FDFCF9" />
      <rect x="404" y="118" width="12" height="8" rx="1" fill="#FDFCF9" />

      {/* Left foreground boarding house: wide peaked Nusantara gable + balcony */}
      <rect
        x="86"
        y="108"
        width="96"
        height="68"
        rx="2"
        fill="#FFFFFF"
        stroke="#3A2618"
        strokeWidth="1.5"
      />
      <path
        d="M78 110L134 74L190 110H78Z"
        fill="#F4EFE6"
        stroke="#3A2618"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Balcony rail */}
      <line x1="94" y1="138" x2="174" y2="138" stroke="#3A2618" strokeWidth="1.4" />
      <line x1="104" y1="138" x2="104" y2="145" stroke="#78716C" strokeWidth="1.2" />
      <line x1="118" y1="138" x2="118" y2="145" stroke="#78716C" strokeWidth="1.2" />
      <line x1="150" y1="138" x2="150" y2="145" stroke="#78716C" strokeWidth="1.2" />
      <line x1="164" y1="138" x2="164" y2="145" stroke="#78716C" strokeWidth="1.2" />
      {/* Upper study windows (one softly lit) */}
      <rect x="98" y="118" width="22" height="16" rx="1.5" fill="#F5D061" fillOpacity="0.65" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="148" y="118" width="22" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="128" y="118" width="12" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      {/* Ground floor arched kost entrance */}
      <path
        d="M124 176V156C124 150.477 128.477 146 134 146C139.523 146 144 150.477 144 156V176H124Z"
        fill="#3A2618"
      />
      <rect x="98" y="150" width="16" height="14" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="154" y="150" width="16" height="14" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />

      {/* Right foreground coliving townhouse: modern flat parapet + terrace awning */}
      <rect
        x="234"
        y="68"
        width="132"
        height="108"
        rx="2"
        fill="#FFFFFF"
        stroke="#3A2618"
        strokeWidth="1.5"
      />
      <rect
        x="230"
        y="62"
        width="140"
        height="8"
        rx="1.5"
        fill="#3A2618"
      />
      {/* Rooftop AC / tank architectural cap */}
      <rect x="336" y="48" width="20" height="14" rx="1.5" fill="#EDEBE3" stroke="#3A2618" strokeWidth="1.3" />
      {/* Stacked grid windows */}
      <rect x="248" y="84" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="276" y="84" width="18" height="16" rx="1.5" fill="#F5D061" fillOpacity="0.6" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="304" y="84" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="332" y="84" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />

      <rect x="248" y="112" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="276" y="112" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="304" y="112" width="18" height="16" rx="1.5" fill="#F5D061" fillOpacity="0.55" stroke="#3A2618" strokeWidth="1.2" />
      <rect x="332" y="112" width="18" height="16" rx="1.5" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.2" />

      {/* Ground awning & lobby */}
      <path d="M242 142H358L352 152H248L242 142Z" fill="#6E5644" stroke="#3A2618" strokeWidth="1.3" />
      <rect x="252" y="152" width="24" height="24" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.3" />
      <rect x="290" y="152" width="22" height="24" fill="#3A2618" />
      <rect x="324" y="152" width="24" height="24" fill="#F4F3EF" stroke="#3A2618" strokeWidth="1.3" />

      {/* Quiet botanical street trees (muted sage & sandstone) */}
      <circle cx="42" cy="152" r="14" fill="#C9CEBD" stroke="#3A2618" strokeWidth="1.3" />
      <line x1="42" y1="158" x2="42" y2="176" stroke="#3A2618" strokeWidth="1.4" />
      <circle cx="206" cy="154" r="13" fill="#B8C0AA" stroke="#3A2618" strokeWidth="1.3" />
      <circle cx="218" cy="158" r="10" fill="#D5DAC9" stroke="#3A2618" strokeWidth="1.2" />
      <line x1="210" y1="160" x2="210" y2="176" stroke="#3A2618" strokeWidth="1.4" />
      <circle cx="394" cy="152" r="15" fill="#B8C0AA" stroke="#3A2618" strokeWidth="1.3" />
      <line x1="394" y1="159" x2="394" y2="176" stroke="#3A2618" strokeWidth="1.4" />

      {/* Geometric map pin highlight above central roof */}
      <path
        d="M300 22C292.268 22 286 28.268 286 36C286 45.5 300 57 300 57C300 57 314 45.5 314 36C314 28.268 307.732 22 300 22Z"
        fill="#3A2618"
      />
      <circle cx="300" cy="36" r="5" fill="#F5D061" />

      {/* Architectural baseline anchored to header bottom border */}
      <line x1="16" y1="176" x2="444" y2="176" stroke="#3A2618" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="48" y1="181" x2="120" y2="181" stroke="#D4CEC0" strokeWidth="1.2" strokeDasharray="6 6" strokeLinecap="round" />
      <line x1="250" y1="181" x2="408" y2="181" stroke="#D4CEC0" strokeWidth="1.2" strokeDasharray="8 6" strokeLinecap="round" />
    </svg>
  );
}
