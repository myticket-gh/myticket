import { HomeScreen } from "@/components/home/HomeScreen";
import { previewHrefs } from "@/lib/account/hrefs";
import type { AccountFrameId } from "@/lib/account/model";
import { feedbackSample, sampleBlocked, sampleMenu, sampleSaved, sampleSettings } from "@/lib/account/sample";
import { buildHome } from "@/lib/events/home";

import { AccountMenu } from "./AccountMenu";
import { AccountShell } from "./AccountShell";
import { BlockedScreen } from "./BlockedScreen";
import { FeedbackScreen } from "./FeedbackScreen";
import { LoggedOutToast } from "./LoggedOutToast";
import { NameScreen } from "./NameScreen";
import { SavedScreen } from "./SavedScreen";
import { SettingsScreen } from "./SettingsScreen";

export function AccountPreview({ id }: { id: AccountFrameId }) {
  switch (id) {
    case "a5":
      return (
        <>
          <HomeScreen home={buildHome(new Date(), "Accra")} signedIn />
          <AccountMenu model={sampleMenu} hrefs={previewHrefs} closeHref="/preview/g1/a11" />
        </>
      );
    case "a11":
      return (
        <>
          <HomeScreen home={buildHome(new Date(), "Accra")} signedIn={false} />
          <LoggedOutToast />
        </>
      );
    case "a8":
      return (
        <AccountShell screen="a8">
          <SavedScreen cards={sampleSaved(false)} back="/preview/g1/a5" findHref="/" preview />
        </AccountShell>
      );
    case "es2":
      return (
        <AccountShell screen="es2">
          <SavedScreen cards={sampleSaved(true)} back="/preview/g1/a5" findHref="/" preview />
        </AccountShell>
      );
    case "a9":
      return (
        <AccountShell screen="a9">
          <SettingsScreen person={sampleSettings} hrefs={previewHrefs} back="/preview/g1/a5" preview appearanceOpen={false} logoutOpen={false} />
        </AccountShell>
      );
    case "ap1":
      return (
        <AccountShell screen="ap1">
          <SettingsScreen person={sampleSettings} hrefs={previewHrefs} back="/preview/g1/a5" preview appearanceOpen logoutOpen={false} />
        </AccountShell>
      );
    case "a10":
      return (
        <AccountShell screen="a10">
          <SettingsScreen person={sampleSettings} hrefs={previewHrefs} back="/preview/g1/a5" preview appearanceOpen={false} logoutOpen />
        </AccountShell>
      );
    case "nm1":
      return (
        <AccountShell screen="nm1">
          <NameScreen name={sampleSettings.name} back="/preview/g1/a9" preview />
        </AccountShell>
      );
    case "bo1":
      return (
        <AccountShell screen="bo1">
          <BlockedScreen rows={sampleBlocked} back="/preview/g1/a9" preview />
        </AccountShell>
      );
    case "fb1":
      return (
        <AccountShell screen="fb1">
          <FeedbackScreen message={feedbackSample} back="/preview/g1/a9" preview />
        </AccountShell>
      );
    default: {
      const unreachable: never = id;
      return unreachable;
    }
  }
}
