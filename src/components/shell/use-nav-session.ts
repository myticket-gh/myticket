"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function useNavSession(initialSignedIn = false, initialName = ""): { signedIn: boolean; name: string } {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [name, setName] = useState(initialName);

  useEffect(() => {
    setSignedIn(initialSignedIn);
    setName(initialName);
  }, [initialSignedIn, initialName]);

  useEffect(() => {
    try {
      const supabase = createClient();
      void supabase.auth
        .getUser()
        .then(({ data }) => {
          const user = data.user;
          setSignedIn(Boolean(user));
          const meta = user?.user_metadata ?? {};
          const label =
            (typeof meta.full_name === "string" && meta.full_name) ||
            (typeof meta.name === "string" && meta.name) ||
            user?.email ||
            "";
          setName(label);
        })
        .catch(() => {
          if (!initialSignedIn) setSignedIn(false);
        });
    } catch {
      if (!initialSignedIn) setSignedIn(false);
    }
  }, [initialSignedIn]);

  return { signedIn, name };
}
