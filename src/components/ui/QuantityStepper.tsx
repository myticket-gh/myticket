"use client";

import { QUANTITY_MAX, QUANTITY_MIN, stepQuantity } from "@/lib/ui/quantity";

export function QuantityStepper({
  value,
  onChange,
  min = QUANTITY_MIN,
  max = QUANTITY_MAX,
  label = "Tickets",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
}) {
  return (
    <div className="sc-stepper" role="group" aria-label={label}>
      <button
        type="button"
        aria-label="Fewer tickets"
        disabled={value <= min}
        onClick={() => onChange(stepQuantity(value, -1, { min, max }))}
      >
        −
      </button>
      <span className="sc-stepper-value" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label="More tickets"
        disabled={value >= max}
        onClick={() => onChange(stepQuantity(value, 1, { min, max }))}
      >
        +
      </button>
    </div>
  );
}
