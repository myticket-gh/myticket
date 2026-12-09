import { Chip, RadioGroup } from "./Choices";

const NETWORKS = ["MTN", "Telecel", "AT Money"] as const;

export type MomoNetwork = (typeof NETWORKS)[number];

export function PayMethod({
  method,
  network,
  onMethod,
  onNetwork,
}: {
  method: "momo" | "card";
  network: MomoNetwork;
  onMethod: (method: "momo" | "card") => void;
  onNetwork: (network: MomoNetwork) => void;
}) {
  return (
    <div className="sc-stack">
      <RadioGroup
        legend="How do you want to pay?"
        name="pay-method"
        value={method}
        options={[
          { value: "momo", label: "Mobile Money" },
          { value: "card", label: "Card" },
        ]}
        onChange={(value) => onMethod(value === "card" ? "card" : "momo")}
      />
      {method === "momo" ? (
        <div className="sc-chips" role="group" aria-label="Network">
          {NETWORKS.map((item) => (
            <Chip key={item} label={item} pressed={network === item} onChange={() => onNetwork(item)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
