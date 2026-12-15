import "@/styles/organiser-setup.css";

export function OrganiserLegal() {
  return (
    <footer className="os-legal">
      <span>© 2026 My Ticket</span>
      <nav aria-label="Footer">
        <a href="/help">Help centre</a>
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
        <a href="/contact">Contact us</a>
      </nav>
    </footer>
  );
}
