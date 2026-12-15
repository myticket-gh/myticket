export function explainSecurityError(error: string | undefined, triesLeft?: number): string {
  switch (error) {
    case "signed_out":
      return "Sign in to continue.";
    case "too_soon":
      return "Wait a minute before asking for another code.";
    case "too_many_resends":
      return "Too many codes were queued in the last hour.";
    case "too_many":
      return "Too many tries. Ask for a new code.";
    case "bad_code":
      return `That code isn't right. ${triesLeft ?? 0} tries left.`;
    case "expired":
      return "That code or link has expired.";
    case "email_taken":
      return "This email is already used by another My Ticket account. Use a different email, or sign in to that account.";
    case "bad_email":
      return "Enter a valid email.";
    case "same_email":
      return "That is already the email on this account.";
    case "bad_phone":
      return "Enter a Ghana mobile number.";
    case "step_up_required":
      return "Confirm it's you before this change. A recent Google sign-in does not skip this.";
    case "organiser_owner":
      return "This account owns an organiser page, so it cannot be deleted here. Close or move that page first.";
    case "confirm":
      return "Type DELETE to confirm.";
    case "not_found":
      return "That code or link was not found.";
    case "used":
      return "This undo link was already used.";
    case "unconfigured":
      return "Account changes are not configured in this environment.";
    case "unlink_unavailable":
      return "Google unlink is not available from this app yet.";
    case "no_google":
      return "Google sign-in is not on this account.";
    case "password_short":
      return "Use at least 10 characters.";
    case "password_mismatch":
      return "Those passwords don't match.";
    case "auth":
      return "The password was not saved.";
    case "bad_action":
      return "That change is not available.";
    case "passkey_unavailable":
      return "Passkeys are not available yet. No passkey was added.";
    default:
      return "That did not work.";
  }
}
