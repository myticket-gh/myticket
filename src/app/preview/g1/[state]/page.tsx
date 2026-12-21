import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminOpsPreview } from "@/components/admin/AdminOpsPreview";
import { AdminPreview } from "@/components/admin/AdminPreview";
import { AccountPreview } from "@/components/account/AccountPreview";
import { AccountSecurityPreview } from "@/components/account/security/AccountSecurityPreview";
import { FrontDoorPreview } from "@/components/auth/front-door/FrontDoorPreview";
import { AuthPreview } from "@/components/auth/SignInPreview";
import { DiscoverPreview } from "@/components/discover/DiscoverPreview";
import { TransferPreview, transferPreviewId } from "@/components/tickets/TransferPreview";
import { discoverFrameId } from "@/lib/discover/sample";
import { EventSkeleton, EventView } from "@/components/event/EventView";
import { FeaturedPreview } from "@/components/featured/FeaturedPreview";
import { MyTicketsPreview } from "@/components/my-tickets/MyTicketsPreview";
import { isOrganiserFrame, OrganiserPreview } from "@/components/organizer/frames/OrganiserPreview";
import { HubPreview, isHubFrame } from "@/components/organizer/hub/HubPreview";
import { isMoneyFrame } from "@/components/organizer/money/frames";
import { MoneyPreview } from "@/components/organizer/money/MoneyPreview";
import { isSetupFrame, OrganiserSetupPreview } from "@/components/organizer/setup/OrganiserSetupPreview";
import { CreateToolsPreview, isToolsFrame } from "@/components/organizer/tools/CreateToolsPreview";
import { PublicInfoPreview } from "@/components/public-info/PublicInfoPreview";
import { DateChangePreview } from "@/components/date-change/DateChangePreview";
import { BuyerPreview } from "@/components/preview/BuyerPreview";
import { GatePreview } from "@/components/scanner/GatePreview";
import { isAdminFrame } from "@/lib/admin/model";
import { isAdminOpsFrame } from "@/lib/admin/ops-frames";
import { isAccountFrame } from "@/lib/account/model";
import { isAccountSecurityFrame } from "@/lib/account/security-frames";
import { isFrontDoorFrame } from "@/lib/auth/front-door";
import { isAuthFrame } from "@/lib/auth/profile";
import { previewView } from "@/lib/events/preview";
import { isFeaturedFrame } from "@/lib/featured/model";
import { buyerPreviewId } from "@/lib/tickets/buyer-preview";
import { isPublicInfoId } from "@/lib/public-info/frames";
import { dateChangePreviewId } from "@/lib/date-change/frames";
import { isGateFrame } from "@/lib/scanner/frames";
import { myTicketsPreviewId } from "@/lib/tickets/my-tickets";
import "@/styles/home.css";
import "@/styles/my-tickets.css";
import "@/styles/account-security.css";

type Props = { params: Promise<{ state: string }>; searchParams: Promise<{ count?: string }> };

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function EventPreviewState({ params, searchParams }: Props) {
  const { state } = await params;
  const query = await searchParams;
  const dateChange = dateChangePreviewId(state);
  if (dateChange) return <DateChangePreview id={dateChange} />;
  if (isGateFrame(state)) return <GatePreview id={state} />;
  const discover = discoverFrameId(state);
  if (discover) return <DiscoverPreview id={discover} />;
  if (isAdminOpsFrame(state)) return <AdminOpsPreview id={state} />;
  if (isAdminFrame(state)) return <AdminPreview id={state} />;
  if (isAccountFrame(state)) return <AccountPreview id={state} />;
  if (transferPreviewId(state)) return <TransferPreview id={state} />;
  if (isFeaturedFrame(state)) return <FeaturedPreview id={state} />;
  const mine = myTicketsPreviewId(state);
  if (mine) return <MyTicketsPreview id={mine} />;
  if (isSetupFrame(state)) return <OrganiserSetupPreview id={state} />;
  if (isToolsFrame(state)) return <CreateToolsPreview id={state} />;
  if (isHubFrame(state)) return <HubPreview id={state} />;
  if (isMoneyFrame(state)) return <MoneyPreview id={state} />;
  if (isOrganiserFrame(state)) return <OrganiserPreview id={state} />;
  if (isPublicInfoId(state)) return <PublicInfoPreview id={state} />;
  if (isFrontDoorFrame(state)) return <FrontDoorPreview id={state} />;
  if (isAuthFrame(state)) return <AuthPreview id={state} />;
  if (isAccountSecurityFrame(state)) return <AccountSecurityPreview id={state} />;
  const buyer = buyerPreviewId(state);
  if (buyer) {
    const count = Number(query.count);
    return <BuyerPreview id={buyer} ticketCount={Number.isFinite(count) && count > 0 ? count : undefined} />;
  }
  const view = previewView(state);
  if (!view || view.kind === "missing") notFound();
  if (view.kind === "skeleton") return <EventSkeleton />;
  return <EventView event={view.event} preview={view.preview} />;
}
