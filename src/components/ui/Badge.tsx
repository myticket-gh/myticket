type Tone = "featured" | "verified" | "held" | "paused";

const LABEL: Record<Tone, string> = {
  featured: "Featured",
  verified: "Verified",
  held: "Held",
  paused: "Paused",
};

export function Badge({ tone }: { tone: Tone }) {
  return (
    <span className="sc-badge" data-tone={tone}>
      {LABEL[tone]}
    </span>
  );
}
