import { formatCountdown, holdWarns } from "@/lib/ui/countdown";

import { Button } from "./Button";

export function Countdown({ remainingMs }: { remainingMs: number }) {
  return <span className="sc-count">{formatCountdown(remainingMs)}</span>;
}

export function HoldTimer({
  remainingMs,
  offerMoreTime = false,
  onOfferMoreTime,
}: {
  remainingMs: number;
  offerMoreTime?: boolean;
  onOfferMoreTime?: () => void;
}) {
  const warn = holdWarns(remainingMs);
  return (
    <div className="sc-timer" data-warn={warn ? "true" : undefined}>
      <p>
        <span className="sc-timer-value" aria-label="Time left on this hold">
          {formatCountdown(remainingMs)}
        </span>
      </p>
      {warn && offerMoreTime ? (
        <>
          <p role="status">Less than 2 minutes left. You can add 5 minutes once.</p>
          <Button variant="quiet" onClick={onOfferMoreTime}>
            Add 5 minutes
          </Button>
        </>
      ) : null}
      {warn && !offerMoreTime ? <p role="status">Less than 2 minutes left.</p> : null}
    </div>
  );
}
