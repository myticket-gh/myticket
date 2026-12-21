"use client";

import { useState } from "react";

import { unblockOrganiser } from "@/lib/account/actions";
import type { BlockedRow } from "@/lib/account/model";

import { AccountBar } from "./AccountShell";

export function BlockedScreen({ rows, back, preview }: { rows: BlockedRow[]; back: string; preview: boolean }) {
  const [items, setItems] = useState(rows);

  async function unblock(row: BlockedRow) {
    setItems((current) => current.filter((item) => item.id !== row.id));
    if (preview) return;
    const saved = await unblockOrganiser(row.id);
    if (!saved.ok) setItems((current) => (current.some((item) => item.id === row.id) ? current : [row, ...current]));
  }

  return (
    <>
      <AccountBar title="Blocked organisers" back={back} />
      <div className="ac-wrap">
        <p className="ac-lead">You won&apos;t see events from organisers you block.</p>
        <ul className="ac-blocked">
          {items.map((row) => (
            <li key={row.id}>
              <span className="ac-initial" aria-hidden="true">
                {row.initial}
              </span>
              <span>
                <strong>{row.name}</strong>
                <small>{row.detail}</small>
              </span>
              <button type="button" className="ac-unblock" onClick={() => void unblock(row)}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
        <p className="ac-footnote">Block an organiser from the … menu on any of their events.</p>
      </div>
    </>
  );
}
