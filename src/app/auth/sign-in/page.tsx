import { SignInLive } from "@/components/auth/front-door/live";
import { readReturnTo } from "@/lib/auth/return-to";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[]; next?: string | string[] }>;
}) {
  const params = await searchParams;
  return <SignInLive returnTo={readReturnTo(params)} />;
}
