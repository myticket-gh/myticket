import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { categoryFromSlug } from "@/components/discover/browse-query";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/** Reject an unknown slug before the loading boundary, so the response stays a 404. */
export default async function CategoryLayout({ children, params }: Props) {
  const { slug } = await params;
  if (!categoryFromSlug(slug)) notFound();
  return children;
}
