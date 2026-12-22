"use client";

import { MoneyGlyph } from "./MoneyFrame";

export function DownloadPayouts({ csv }: { csv: string }) {
  return (
    <button
      className="mp-icon-btn"
      type="button"
      aria-label="Download payouts"
      onClick={() => {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "payouts.csv";
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      <MoneyGlyph name="down" />
    </button>
  );
}
