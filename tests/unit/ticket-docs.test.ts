import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const AGENTS = [
  "design/agents/00-pm.md",
  "design/agents/01-architect.md",
  "design/agents/02-backend-payments.md",
  "design/agents/03-frontend-scanner.md",
  "design/agents/04-testing.md",
  "design/agents/05-security-reviewer.md",
  "design/agents/06-design-system.md",
];

describe("link-based ticket notes", () => {
  it("matches D-156 and ticket_secrets in the agent notes and the tickets table", () => {
    for (const file of AGENTS) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toContain("signed-in online open");
      expect(text, file).toContain("unguessable link");
      expect(text, file).toContain("ticket_secrets");
    }
    const spec = readFileSync("docs/SPEC.md", "utf8");
    const tickets = spec.split("\n").find((line) => line.startsWith("| `tickets` |"));
    expect(tickets).toContain("ticket_secrets");
    expect(tickets).not.toContain("encrypted private key (D-156)");
  });
});
