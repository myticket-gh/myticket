import { SAMPLE_EMAIL, type FrontDoorFrameId } from "@/lib/auth/front-door";

import {
  EmailCodeScreen,
  FindCodeScreen,
  FindContactScreen,
  FindExpiredScreen,
  FindSameAnswerScreen,
  FindTicketsScreen,
  MoreOptionsScreen,
  SignInSheet,
  TapLinkScreen,
  WrongCodeScreen,
} from "./screens";

const SAMPLE_TICKETS = [
  { title: "Accra Sunset Sessions", meta: "General · Sat 19 Dec · 4 PM", tone: "ember" as const },
  { title: "Carols by Candlelight", meta: "Free · Sun 20 Dec · 6 PM", tone: "forest" as const },
];

export function FrontDoorPreview({ id }: { id: FrontDoorFrameId }) {
  switch (id) {
    case "a1":
      return <SignInSheet preview email={SAMPLE_EMAIL} />;
    case "a2":
      return (
        <EmailCodeScreen
          preview
          keyboard
          email={SAMPLE_EMAIL}
          digits={["4", "8", "2", "0", "", ""]}
        />
      );
    case "a2b":
      return <MoreOptionsScreen preview email={SAMPLE_EMAIL} password="password12" />;
    case "cx1":
      return <WrongCodeScreen preview email={SAMPLE_EMAIL} digits={["4", "8", "1", "9", "2", "0"]} triesLeft={2} />;
    case "a2l":
      return <TapLinkScreen preview email={SAMPLE_EMAIL} />;
    case "fm1":
      return <FindContactScreen preview contact={SAMPLE_EMAIL} />;
    case "fm2":
      return <FindCodeScreen preview email={SAMPLE_EMAIL} digits={["4", "8", "2", "", "", ""]} />;
    case "fm3":
      return <FindTicketsScreen preview email={SAMPLE_EMAIL} tickets={SAMPLE_TICKETS} />;
    case "fm4":
      return <FindSameAnswerScreen preview />;
    case "cx2":
      return <FindExpiredScreen preview email={SAMPLE_EMAIL} digits={["7", "3", "1", "9", "0", "6"]} />;
    default: {
      const never: never = id;
      return never;
    }
  }
}
