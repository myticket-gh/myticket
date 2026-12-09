import Link from "next/link";

import { StatusScreen } from "@/components/status/StatusScreen";
import "@/styles/home.css";

export default function MissingEvent() {
  return (
    <StatusScreen
      heading="We cannot find that event"
      line="Check the link, or ask the host to send it again."
      actions={
        <Link className="hm-btn" href="/e/example-highlife">
          See Highlife Night
        </Link>
      }
    />
  );
}
