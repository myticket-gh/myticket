import Link from "next/link";

import "@/styles/featured.css";

export default function FeaturedLandingPage() {
  return (
    <div className="ft-root">
      <main className="ft-main">
        <h1>Get featured</h1>
        <p className="ft-sub">Put a published event at the top of Discover. Each city has 3 Featured slots a day.</p>
        <p className="ft-note">
          Accra homepage is GH₵ 100.00 a day, top of a category is GH₵ 40.00 a day, and all 4 cities is GH₵ 250.00 a day. The Payment fee
          (1.95%) is shown before you pay.
        </p>
        <p>
          <Link className="ft-btn" href="/organizer/featured">
            Open Featured slots
          </Link>
        </p>
      </main>
    </div>
  );
}
