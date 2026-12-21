export type AccountHrefs = {
  tickets: string;
  saved: string;
  receipts: string;
  sell: string;
  settings: string;
  help: string;
  logout: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  passkey: string;
  blocked: string;
  feedback: string;
  deleteAccount: string;
  home: string;
};

export const liveHrefs: AccountHrefs = {
  tickets: "/tickets",
  saved: "/account/saved",
  receipts: "/tickets",
  sell: "/organizer",
  settings: "/account/settings",
  help: "/help",
  logout: "/account/settings?logout=1",
  name: "/account/name",
  email: "/account/email",
  phone: "/account/phone",
  password: "/account/password",
  passkey: "/auth/passkey",
  blocked: "/account/blocked",
  feedback: "/account/feedback",
  deleteAccount: "/account/delete",
  home: "/",
};

export const previewHrefs: AccountHrefs = {
  ...liveHrefs,
  saved: "/preview/g1/a8",
  settings: "/preview/g1/a9",
  logout: "/preview/g1/a10",
  name: "/preview/g1/nm1",
  blocked: "/preview/g1/bo1",
  feedback: "/preview/g1/fb1",
  home: "/preview/g1/a11",
};
