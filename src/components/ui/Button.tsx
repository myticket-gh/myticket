import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger-quiet";
type Size = "default" | "small";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  busy?: boolean;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};

function variantClass(variant: Variant): string {
  switch (variant) {
    case "primary":
      return "sc-btn-primary";
    case "secondary":
      return "sc-btn-secondary";
    case "quiet":
      return "sc-btn-quiet";
    case "danger-quiet":
      return "sc-btn-danger";
    default: {
      const unreachable: never = variant;
      return unreachable;
    }
  }
}

function sizeClass(size: Size): string {
  switch (size) {
    case "default":
      return "";
    case "small":
      return "sc-btn-small";
    default: {
      const unreachable: never = size;
      return unreachable;
    }
  }
}

export function Button({
  variant = "primary",
  size = "default",
  busy = false,
  className = "",
  children,
  disabled,
  ref,
  ...rest
}: Props) {
  const classes = ["sc-btn", variantClass(variant), sizeClass(size), className].filter(Boolean).join(" ");
  return (
    <button
      type="button"
      {...rest}
      ref={ref}
      className={classes}
      aria-busy={busy || undefined}
      disabled={Boolean(disabled) || busy}
    >
      {busy ? (
        <>
          <span className="sc-spin" aria-hidden="true" />
          <span className="sc-busy-label">{children}</span>
          <span className="sc-busy-still">Loading…</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
