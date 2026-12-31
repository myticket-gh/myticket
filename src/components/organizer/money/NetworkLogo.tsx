const LOGOS = {
  mtn: { src: "/images/momo/mtn-momo.svg", alt: "MTN MoMo" },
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
}: {
  network: "mtn" | "telecel" | "at";
  /** Set to false when the logo is shown without an adjacent network name. */
  decorative?: boolean;
}) {
  const logo = LOGOS[network];
  return (
    <span
      className="om-logo"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        width: 44,
        height: 36,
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
        src={logo.src}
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
