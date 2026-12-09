import Link from "next/link";
import type { ComponentProps } from "react";

import { prefetchTarget } from "@/lib/nav/public-links";

type Props = ComponentProps<typeof Link>;

export function SiteLink({ href, prefetch, ...props }: Props) {
  const path = typeof href === "string" ? href : (href.pathname ?? "");
  const resolved = prefetch ?? (prefetchTarget(path) ? undefined : false);
  return <Link href={href} prefetch={resolved} {...props} />;
}
