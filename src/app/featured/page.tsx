import Link from "next/link";

import { PageChrome } from "@/components/shell/PageChrome";
import "@/styles/featured.css";
import "@/styles/home.css";

export default function FeaturedLandingPage() {
  return (
    <PageChrome>
      <main className="hm-gate hm-wrap ft-landing">
        <p className="hm-gate-back">
          <Link href="/">← Back</Link>
        </p>
        <div className="hm-gate-card">
          <h1>Get featured</h1>
          <p>Put a published event at the top of Discover. Each city has 3 Featured slots a day.</p>
          <p className="hm-gate-meta">
            Accra homepage is GH₵ 100.00 a day, top of a category is GH₵ 40.00 a day, and all 4 cities is GH₵ 250.00 a day. The Payment fee
            (1.95%) is shown before you pay.
          </p>
          <div className="hm-gate-actions">
            <Link className="hm-btn" href="/organizer/featured">
              Open Featured slots
            </Link>
          </div>
        </div>
      </main>
    </PageChrome>
  );
}
