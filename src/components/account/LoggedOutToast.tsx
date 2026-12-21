"use client";

import { useLayoutEffect } from "react";

import "@/styles/account.css";

export function LoggedOutToast() {
  useLayoutEffect(() => {
    for (const img of document.images) {
      if (!img.complete) img.loading = "eager";
    }
  }, []);

  return (
    <div className="ac-toast" role="status">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="m5 12 5 5L20 7" fill="none" stroke="#3fb27f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p>
        You&apos;re logged out. Tickets on this <span className="ac-phone-word">phone</span>
        <span className="ac-desk-word">device</span> still work offline.
      </p>
    </div>
  );
}
