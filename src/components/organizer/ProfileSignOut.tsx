"use client";

import { createClient } from "@/lib/supabase/client";

export function ProfileSignOut() {
  async function signOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      // Local preview has no auth client.
    }
    window.location.assign("/");
  }
  return (
    <button className="og-profile-signout" type="button" onClick={() => void signOut()}>
      Sign out
    </button>
  );
}
