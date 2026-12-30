export function NetworkLogo({ network }: { network: "mtn" | "telecel" | "at" }) {
  if (network === "mtn") {
    return (
      <svg className="om-logo" viewBox="0 0 48 32" width="40" height="28" aria-hidden="true">
        <rect width="48" height="32" rx="6" fill="#FFCC00" />
        <ellipse cx="24" cy="16" rx="16" ry="10" fill="none" stroke="#111111" strokeWidth="2.2" />
        <text x="24" y="20" textAnchor="middle" fontSize="9" fontWeight="800" fill="#111111" fontFamily="Arial, sans-serif">
          MTN
        </text>
      </svg>
    );
  }
  if (network === "telecel") {
    return (
      <svg className="om-logo" viewBox="0 0 48 32" width="40" height="28" aria-hidden="true">
        <rect width="48" height="32" rx="6" fill="#E30613" />
        <text x="24" y="20" textAnchor="middle" fontSize="8" fontWeight="800" fill="#ffffff" fontFamily="Arial, sans-serif">
          Telecel
        </text>
      </svg>
    );
  }
  return (
    <svg className="om-logo" viewBox="0 0 48 32" width="40" height="28" aria-hidden="true">
      <rect width="48" height="32" rx="6" fill="#0033A0" />
      <text x="24" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff" fontFamily="Arial, sans-serif">
        AT
      </text>
    </svg>
  );
}
