"use client";

import { useState, type ReactNode } from "react";

import { Glyph } from "./Glyphs";
import { EventActionsSheet, ManageHubScreen, type ManageHubModel } from "./Screens";

export function LiveManage({
  model,
  extras,
  eventBase,
}: {
  model: ManageHubModel;
  extras?: ReactNode;
  eventBase: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ManageHubScreen
      {...model}
      onMore={
        <button className="hb-more" type="button" aria-label="Event actions" onClick={() => setOpen(true)}>
          <Glyph name="more" />
        </button>
      }
      overlay={
        <>
          {open ? (
            <EventActionsSheet
              title={model.title}
              closeHref={eventBase}
              editHref={model.editHref}
              dateHref={`${eventBase}/date`}
              duplicateHref="/organizer/events/new"
              cancelHref={`${eventBase}/cancel`}
              changesLeft={2}
              onClose={() => setOpen(false)}
            />
          ) : null}
          {extras}
        </>
      }
    />
  );
}
