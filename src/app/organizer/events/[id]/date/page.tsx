import { Suspense } from "react";

import { DateChangeScreen } from "./screen";

export const dynamic = "force-dynamic";

export default function DateChangePage() {
  return (
    <Suspense fallback={<main className="screen"><h1>Move to a new date</h1></main>}>
      <DateChangeScreen />
    </Suspense>
  );
}
