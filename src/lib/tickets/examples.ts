/** Public example pass copy. Not a real order. */
export const EXAMPLE_PASS_TITLE = "Highlife Night";

export const EXAMPLE_PASS_HOLDERS = ["Ama Mensah", "Kojo Boateng", "Efua Owusu"] as const;

/** Worst-case names for layout tests. Not shown on the public example pass. */
export const WORST_TICKET_NAMES = [
  "A".repeat(60),
  `Guest of ${"B".repeat(51)}`,
  "阿梅".repeat(12),
  "Guest of Ama 🎉🎫",
  "Kojo Boateng",
  "Guest of Kojo Boateng",
  "Ñandú Osei-Mensah",
  "Guest of 李雷",
  "Efua 🎟️",
  "Guest of Efua",
];
