export const CONTACT_TOPICS = [
  "My ticket",
  "Payments and refunds",
  "Selling tickets",
  "Press",
  "Something else",
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export function isContactTopic(value: string): value is ContactTopic {
  return (CONTACT_TOPICS as readonly string[]).includes(value);
}
