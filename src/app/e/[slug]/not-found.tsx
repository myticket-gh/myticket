import Link from "next/link";

import { StatusScreen } from "@/components/status/StatusScreen";
import { searchResultsHref } from "@/lib/nav/public-links";
import "@/styles/home.css";

export default function MissingEvent() {
  return (
    <StatusScreen
      heading="We cannot find that event"
      line="Check the link, or ask the host to send it again."
      actions={
        <Link className="hm-btn" href={searchResultsHref("")}>
          Browse events
        </Link>
      }
    />
  );
}
