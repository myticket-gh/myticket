import { redirect } from "next/navigation";

import { isLocalPreview } from "@/lib/checkout/memory";
import { createClient } from "@/lib/supabase/server";

export type SalesMeter = {
  usedPesewas: number;
  capPesewas: number;
  over: boolean;
  graduated: boolean;
};

export type SalesLimitLoad =
  | { status: "ok"; meter: SalesMeter }
  | { status: "error"; meter: null };

export type LimitRequestRow = {
  id: string;
  organiser: string;
  event: string;
  askedPesewas: number;
  currentPesewas: number;
  note: string;
  ownerOnly: boolean;
};

export const LOCAL_LIMIT_REQUESTS: LimitRequestRow[] = [
  {
    id: "req-kasa",
    organiser: "Kasa Collective",
    event: "Accra Sunset Sessions",
    askedPesewas: 1_000_000,
    currentPesewas: 300_000,
    note: "Annual sunset show, 300 capacity. Vol. 1 and 2 ran with 96 and 180 guests.",
    ownerOnly: false,
  },
  {
    id: "req-grace",
    organiser: "Grace Church Tema",
    event: "Carols",
    askedPesewas: 500_000,
    currentPesewas: 300_000,
    note: "",
    ownerOnly: false,
  },
  {
    id: "req-afro",
    organiser: "Afro Rave Kumasi",
    event: "Afro Rave",
    askedPesewas: 2_500_000,
    currentPesewas: 300_000,
    note: "Stadium show.",
    ownerOnly: true,
  },
];

function localMeter(eventId: string): SalesMeter {
  if (eventId === "e-paused") {
    return { usedPesewas: 400_000, capPesewas: 300_000, over: true, graduated: false };
  }
  return { usedPesewas: 275_000, capPesewas: 300_000, over: false, graduated: false };
}

export async function loadSalesLimit(organizerId: string | undefined, eventId: string): Promise<SalesLimitLoad> {
  if (isLocalPreview()) return { status: "ok", meter: localMeter(eventId) };
  if (!organizerId) return { status: "error", meter: null };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("organizer_limit_meter", {
      p_organizer_id: organizerId,
      p_event_id: eventId,
    });
    const row = data as { used_pesewas?: number; cap_pesewas?: number; over?: boolean; graduated?: boolean; error?: string } | null;
    if (error || !row || row.error || row.used_pesewas == null || row.cap_pesewas == null) {
      return { status: "error", meter: null };
    }
    return {
      status: "ok",
      meter: {
        usedPesewas: row.used_pesewas,
        capPesewas: row.cap_pesewas,
        over: Boolean(row.over),
        graduated: Boolean(row.graduated),
      },
    };
  } catch {
    return { status: "error", meter: null };
  }
}

function askedPesewas(form: FormData): number | null {
  const choice = String(form.get("asked_pesewas") ?? "");
  if (choice === "other") {
    const cedis = Number(String(form.get("asked_cedis") ?? "").replace(/,/g, ""));
    if (!Number.isFinite(cedis) || cedis <= 0) return null;
    const pesewas = Math.round(cedis * 100);
    return Number.isSafeInteger(pesewas) && pesewas > 0 ? pesewas : null;
  }
  const asked = Number(choice);
  return Number.isSafeInteger(asked) && asked > 0 ? asked : null;
}

export async function submitLimitRequest(form: FormData) {
  const eventId = String(form.get("event_id") ?? "");
  const asked = askedPesewas(form);
  const note = String(form.get("note") ?? "").slice(0, 500);
  if (!eventId || asked == null) redirect(`/organizer/events/${eventId}/limit?error=amount`);
  if (isLocalPreview()) redirect(`/organizer/events/${eventId}/limit/sent`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_limit_request", {
    p_event_id: eventId,
    p_asked_pesewas: asked,
    p_note: note,
  });
  const result = data as { ok?: boolean; error?: string } | null;
  if (error || result?.ok !== true) {
    const code =
      result?.error === "already_pending" ? "pending" : result?.error === "not_a_raise" ? "not_a_raise" : "failed";
    redirect(`/organizer/events/${eventId}/limit?error=${code}`);
  }
  redirect(`/organizer/events/${eventId}/limit/sent`);
}

export async function decideLimitRequest(form: FormData) {
  const id = String(form.get("id") ?? "");
  const approve = String(form.get("approve") ?? "") === "true";
  if (isLocalPreview()) {
    redirect(`/admin/limits?done=${approve ? "approved" : "declined"}&id=${encodeURIComponent(id)}`);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decide_limit_request", {
    p_id: id,
    p_approve: approve,
  });
  const result = data as { ok?: boolean; error?: string } | null;
  const code = error ? "failed" : result?.ok ? (approve ? "approved" : "declined") : (result?.error ?? "failed");
  redirect(`/admin/limits?done=${encodeURIComponent(code)}&id=${encodeURIComponent(id)}`);
}
