"use client";

import { StatusScreen } from "@/components/status/StatusScreen";
import { Button } from "@/components/ui/Button";
import { TextLink } from "@/components/ui/TextControl";
import "@/styles/home.css";

export default function EventLoadError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <meta name="robots" content="noindex" />
      <StatusScreen
        focusHeading
        loadError
        heading="We couldn't load this event"
        line="This is on our side. Please try again in a moment."
        actions={
          <>
            <Button onClick={() => reset()}>Try again</Button>
            <TextLink href="/">Back to events</TextLink>
          </>
        }
      />
    </>
  );
}
