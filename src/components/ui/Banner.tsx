type Kind = "offline" | "warning" | "info";

const LEAD: Record<Kind, string> = {
  offline: "Offline",
  warning: "Warning",
  info: "Info",
};

export function Banner({ kind, children }: { kind: Kind; children: string }) {
  return (
    <div className="sc-banner" data-kind={kind} role={kind === "info" ? "status" : "alert"}>
      <p>
        <strong>{LEAD[kind]}.</strong> {children}
      </p>
    </div>
  );
}
