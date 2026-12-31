"use client";

import { useState } from "react";

export type TierField = {
  key: string;
  id: string;
  name: string;
  price: string;
  quantity: string;
};

export function TicketTierFields({ initial }: { initial: TierField[] }) {
  const [rows, setRows] = useState<TierField[]>(initial.length ? initial : [{ key: "tier-0", id: "", name: "General", price: "100", quantity: "50" }]);

  function update(key: string, patch: Partial<TierField>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  return (
    <div className="ot-tier-list">
      {rows.map((row) => (
        <div className="ot-card ot-tier-card" key={row.key}>
          <input type="hidden" name="tierId" value={row.id} />
          <label className="ot-tier-label">
            Ticket name
            <input
              className="ot-field"
              name="tier"
              required
              maxLength={60}
              value={row.name}
              onChange={(event) => update(row.key, { name: event.target.value })}
            />
          </label>
          <div className="ot-tier-pair">
            <label className="ot-tier-label">
              Price (GH¢)
              <input
                className="ot-field"
                name="price"
                inputMode="decimal"
                required
                value={row.price}
                onChange={(event) => update(row.key, { price: event.target.value })}
              />
            </label>
            <label className="ot-tier-label">
              Quantity (tickets)
              <input
                className="ot-field"
                name="quantity"
                inputMode="numeric"
                required
                value={row.quantity}
                onChange={(event) => update(row.key, { quantity: event.target.value })}
              />
            </label>
          </div>
          {rows.length > 1 ? (
            <button
              className="ot-tier-remove"
              type="button"
              onClick={() => setRows((current) => (current.length > 1 ? current.filter((item) => item.key !== row.key) : current))}
            >
              Remove
            </button>
          ) : null}
        </div>
      ))}
      <button
        className="ot-add"
        type="button"
        onClick={() =>
          setRows((current) => [
            ...current,
            { key: "tier-" + Date.now() + "-" + current.length, id: "", name: "", price: "0", quantity: "50" },
          ])
        }
      >
        + Add a ticket type
      </button>
    </div>
  );
}
