import Link from "next/link";

export function ProfileAvatar({
  initial,
  logoUrl,
}: {
  initial: string;
  logoUrl?: string | null;
}) {
  const letter = (initial || "O").slice(0, 1).toUpperCase();
  return (
    <Link className="hb-avatar hb-avatar-link" href="/organizer/profile" aria-label="Organiser profile">
      {logoUrl ? <img className="hb-avatar-img" src={logoUrl} alt="" /> : letter}
    </Link>
  );
}
