const LOGOS = {
  mtn: { src: "/images/momo/mtn-momo.png", alt: "MTN MoMo" },
  telecel: { src: "/images/momo/telecel-cash.png", alt: "Telecel Cash" },
  at: { src: "/images/momo/at-money.png", alt: "AT Money" },
} as const;

/**
 * Official MTN MoMo, Telecel and AT brand marks on a neutral white badge.
 * Badge styles are inline so buyer checkout pages, which do not load the organiser
 * stylesheet, render the same crisp badge.
 */
export function NetworkLogo({
  network,
  decorative = true,
  compact = false,
}: {
  network: "mtn" | "telecel" | "at";
  /** Set to false when the logo is shown without an adjacent network name. */
  decorative?: boolean;
  /** Compact pill (manage page): use the square MTN MoMo icon, which stays legible at 18px. */
  compact?: boolean;
}) {
  const logo = LOGOS[network];
  const src = network === "mtn" && compact ? "/images/momo/mtn-momo.svg" : logo.src;
  // The MTN MoMo mark is the official icon stacked over the official "MoMo" wordmark,
  // so the badge is taller than the square Telecel / AT badges.
  const mtnLockup = network === "mtn" && !compact;
  return (
    <span
      className="om-logo"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        width: mtnLockup ? 48 : 44,
        height: mtnLockup ? 60 : 36,
        padding: 2,
        boxSizing: "border-box",
        borderRadius: 6,
        border: "1px solid #e2e2e2",
        background: "#ffffff",
        overflow: "hidden",
      }}
    >
      <img
        className="om-logo-img"
        src={src}
        alt={decorative ? "" : logo.alt}
        aria-hidden={decorative ? "true" : undefined}
        width={34}
        height={22}
        decoding="async"
        style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
      />
    </span>
  );
}
