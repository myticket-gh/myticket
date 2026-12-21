"use client";

import { useEffect, useLayoutEffect } from "react";

import type { AccountHrefs } from "@/lib/account/hrefs";
import type { MenuModel } from "@/lib/account/model";
import { nameInitial } from "@/lib/account/model";

import {
  ChevronIcon,
  GearIcon,
  HeartRowIcon,
  HelpIcon,
  LogoutIcon,
  MegaphoneIcon,
  ReceiptIcon,
  TicketRowIcon,
} from "./icons";
import "@/styles/account.css";

const rows = [
  { key: "tickets", label: "My tickets", icon: TicketRowIcon, kind: "upcoming" as const },
  { key: "saved", label: "Saved events", icon: HeartRowIcon, kind: "saved" as const },
  { key: "receipts", label: "Receipts", icon: ReceiptIcon, kind: "plain" as const },
  { key: "sell", label: "Sell tickets", icon: MegaphoneIcon, kind: "hint" as const },
  { key: "settings", label: "Settings", icon: GearIcon, kind: "plain" as const },
  { key: "help", label: "Help and WhatsApp", icon: HelpIcon, kind: "plain" as const },
] as const;

export function AccountMenu({
  model,
  hrefs,
  closeHref,
}: {
  model: MenuModel;
  hrefs: AccountHrefs;
  closeHref: string;
}) {
  useLayoutEffect(() => {
    for (const img of document.images) {
      if (!img.complete) img.loading = "eager";
    }
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") window.location.assign(closeHref);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref]);

  return (
    <div className="ac-overlay">
      <button
        type="button"
        className="ac-overlay-scrim"
        aria-label="Close account menu"
        onClick={() => window.location.assign(closeHref)}
      />
      <div className="ac-menu" role="dialog" aria-label="Account">
        <div className="ac-menu-person">
          <span className="ac-avatar" aria-hidden="true">
            {nameInitial(model.name)}
          </span>
          <div>
            <p className="ac-menu-name">{model.name}</p>
            {model.email ? <p className="ac-menu-meta">{model.email}</p> : null}
            {model.phone ? <p className="ac-menu-meta">{model.phone}</p> : null}
          </div>
        </div>
        <ul className="ac-menu-list">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <li key={row.label}>
                <a href={hrefs[row.key]}>
                  <Icon />
                  <span>{row.label}</span>
                  {row.kind === "upcoming" && model.upcomingLabel ? (
                    <em className="ac-upcoming">{model.upcomingLabel}</em>
                  ) : null}
                  {row.kind === "saved" && model.savedCount ? <em className="ac-count">{model.savedCount}</em> : null}
                  {row.kind === "hint" ? <em className="ac-hint">Organiser tools</em> : null}
                  <ChevronIcon />
                </a>
              </li>
            );
          })}
          <li>
            <a className="ac-logout" href={hrefs.logout}>
              <LogoutIcon />
              <span>Log out</span>
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}
