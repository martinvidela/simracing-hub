type SimuHubLogoProps = {
  size?: number;
  className?: string;
};

export function SimuHubLogo({ size = 28, className }: SimuHubLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Trazo geométrico de curva de pista */}
      <path
        d="M6 24V15a9 9 0 0 1 9-9h11"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 26v-7a5 5 0 0 1 5-5h7"
        stroke="var(--accent)"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Segmentos de piano / kerb en el vértice */}
      <path
        d="M10 10.5l2.5-2.5M7 16l2.5-2.5"
        stroke="var(--accent)"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}
