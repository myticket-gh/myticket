export const SECURITY_FRAMES = [
  "ph1",
  "ph2",
  "ph2e",
  "ph3",
  "ph3e",
  "ph4",
  "sx1e",
  "ec1",
  "ec1e",
  "ec2",
  "ec2e",
  "ec3",
  "ec4",
  "sx1p",
  "pwd1",
  "a9r",
  "da1",
] as const;

export type SecurityFrameId = (typeof SECURITY_FRAMES)[number];

export function isAccountSecurityFrame(id: string): id is SecurityFrameId {
  return (SECURITY_FRAMES as readonly string[]).includes(id);
}

export const SAMPLE = {
  name: "Ama Mensah",
  email: "ama.mensah@gmail.com",
  newEmail: "ama.k.mensah@outlook.com",
  takenEmail: "ama.mensah@yahoo.com",
  phone: "+233 24 412 3456",
  phoneMasked: "+233 24 ••• 3456",
  newPhone: "+233 20 555 0199",
};

export const LIVE_ROUTES: Record<SecurityFrameId, string> = {
  ph1: "/account/phone",
  ph2: "/account/phone",
  ph2e: "/account/phone",
  ph3: "/account/phone",
  ph3e: "/account/phone",
  ph4: "/account/phone/done",
  sx1e: "/account/email",
  ec1: "/account/email",
  ec1e: "/account/email",
  ec2: "/account/email",
  ec2e: "/account/email",
  ec3: "/account/email/done",
  ec4: "/account/secure/[token]",
  sx1p: "/account/confirm",
  pwd1: "/account/password",
  a9r: "/account/remove",
  da1: "/account/delete",
};
