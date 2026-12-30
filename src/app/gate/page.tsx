import { redirect } from "next/navigation";

export const metadata = { robots: { index: false, follow: false } };

/** Bare /gate has no door token. Send staff to the scanner explainer instead of a 404 dead end. */
export default function GateIndexPage() {
  redirect("/gate-scanner");
}
