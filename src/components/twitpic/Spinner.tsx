/**
 * The site's loading indicator: a grey ring with a blue arc running round it. Every loading state
 * uses it, so waiting looks the same everywhere.
 */
export function Spinner({
  size = 28,
  label = "Loading",
  className = "",
}: {
  size?: number;
  /** Read out by screen readers. */
  label?: string;
  className?: string;
}) {
  return (
    <svg
      role="status"
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 animate-spin [animation-duration:0.8s] ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="3"
        className="text-white/20"
      />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="15 60"
        className="text-primary"
      />
    </svg>
  );
}
