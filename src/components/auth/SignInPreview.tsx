import type { AuthFrameId } from "@/lib/auth/profile";

import { PasskeyScreen, ProfileScreen, VerifyScreen, WhatsAppCodeScreen } from "./screens";

export function AuthPreview({ id }: { id: AuthFrameId }) {
  switch (id) {
    case "a2w":
      return (
        <WhatsAppCodeScreen
          preview
          phoneLabel="+233 24 412 3456"
          digits={["4", "8", "", "", "", ""]}
        />
      );
    case "a3":
      return (
        <ProfileScreen
          preview
          greeting="Almost there, Ama"
          signedLine="Signed in with Google · ama.mensah@gmail.com"
          name="Ama Mensah"
          national="24 412 3456"
          city="Accra"
          reminders
        />
      );
    case "a3e":
      return (
        <ProfileScreen
          preview
          error
          greeting="Almost there"
          signedLine="Signed in with email · kofi.d@gmail.com"
          name="Kofi Danso"
          national=""
          city="Accra"
          reminders={false}
        />
      );
    case "a3v":
      return (
        <VerifyScreen
          preview
          phoneLabel="+233 24 412 3456"
          digits={["4", "8", "2", "9", "", ""]}
        />
      );
    case "a3ve":
      return (
        <VerifyScreen
          preview
          wrong
          phoneLabel="+233 24 412 3456"
          digits={["4", "8", "2", "9", "1", "3"]}
        />
      );
    case "a4":
      return <PasskeyScreen preview />;
    default: {
      const never: never = id;
      return never;
    }
  }
}
