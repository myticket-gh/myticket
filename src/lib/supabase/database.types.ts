export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_payout_pauses: {
        Row: {
          created_at: string
          freeze_id: string | null
          id: string
          organizer_id: string
          pause_until: string
          profile_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          freeze_id?: string | null
          id?: string
          organizer_id: string
          pause_until: string
          profile_id: string
          reason: string
        }
        Update: {
          created_at?: string
          freeze_id?: string | null
          id?: string
          organizer_id?: string
          pause_until?: string
          profile_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_payout_pauses_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_payout_pauses_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_allowlist: {
        Row: {
          created_at: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          profile_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_allowlist_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_staff: {
        Row: {
          created_at: string
          profile_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          profile_id: string
          role?: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_staff_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_type: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          resource: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_type: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          resource?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_type?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          resource?: string | null
        }
        Relationships: []
      }
      blocked_organisers: {
        Row: {
          created_at: string
          organizer_id: string
          profile_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organizer_id: string
          profile_id: string
          source?: string
        }
        Update: {
          created_at?: string
          organizer_id?: string
          profile_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocked_organisers_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_organisers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cohost_roles: {
        Row: {
          created_at: string | null
          id: string
          organizer_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cohost_roles_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          topic: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          topic?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          amount_off_pesewas: number | null
          code: string | null
          created_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          kind: string | null
          max_uses: number | null
          percent_off: number | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_off_pesewas?: number | null
          code?: string | null
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          kind?: string | null
          max_uses?: number | null
          percent_off?: number | null
          uses?: number
        }
        Update: {
          active?: boolean
          amount_off_pesewas?: number | null
          code?: string | null
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          kind?: string | null
          max_uses?: number | null
          percent_off?: number | null
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "coupons_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      date_change_choices: {
        Row: {
          created_at: string
          date_change_id: string
          decided_at: string | null
          event_id: string
          id: string
          status: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_change_id: string
          decided_at?: string | null
          event_id: string
          id?: string
          status?: string
          ticket_id: string
        }
        Update: {
          created_at?: string
          date_change_id?: string
          decided_at?: string | null
          event_id?: string
          id?: string
          status?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "date_change_choices_date_change_id_fkey"
            columns: ["date_change_id"]
            isOneToOne: false
            referencedRelation: "date_changes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "date_change_choices_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "date_change_choices_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      date_changes: {
        Row: {
          actor_id: string | null
          announced_at: string | null
          created_at: string | null
          event_id: string | null
          id: string
          new_ends_at: string | null
          new_starts_at: string | null
          old_ends_at: string | null
          old_starts_at: string | null
          window_closes_at: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          announced_at?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          new_ends_at?: string | null
          new_starts_at?: string | null
          old_ends_at?: string | null
          old_starts_at?: string | null
          window_closes_at?: string | null
        }
        Update: {
          actor_id?: string | null
          announced_at?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          new_ends_at?: string | null
          new_starts_at?: string | null
          old_ends_at?: string | null
          old_starts_at?: string | null
          window_closes_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "date_changes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      email_change_requests: {
        Row: {
          code_attempts: number
          code_expires_at: string | null
          code_hash: string | null
          code_salt: string | null
          created_at: string
          id: string
          new_email: string
          old_email: string
          profile_id: string
          undo_expires_at: string | null
          undo_token_hash: string | null
          undone_at: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          code_salt?: string | null
          created_at?: string
          id?: string
          new_email: string
          old_email: string
          profile_id: string
          undo_expires_at?: string | null
          undo_token_hash?: string | null
          undone_at?: string | null
          verified_at?: string | null
        }
        Update: {
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          code_salt?: string | null
          created_at?: string
          id?: string
          new_email?: string
          old_email?: string
          profile_id?: string
          undo_expires_at?: string | null
          undo_token_hash?: string | null
          undone_at?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_change_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_days: {
        Row: {
          event_id: string
          hours: string
          id: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          event_id: string
          hours?: string
          id?: string
          label: string
          sort_order: number
        }
        Update: {
          event_id?: string
          hours?: string
          id?: string
          label?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_days_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_flags: {
        Row: {
          check_found: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          event_id: string
          id: string
          organizer_id: string
          payouts_held: boolean
          reason: string
          status: string
          tickets_sold: number
        }
        ComputedFields: never
        Insert: {
          check_found?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          event_id: string
          id?: string
          organizer_id: string
          payouts_held?: boolean
          reason: string
          status?: string
          tickets_sold?: number
        }
        Update: {
          check_found?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          event_id?: string
          id?: string
          organizer_id?: string
          payouts_held?: boolean
          reason?: string
          status?: string
          tickets_sold?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_flags_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_flags_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_flags_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      event_getting_in: {
        Row: {
          event_id: string
          holders_only: boolean
          instructions: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          holders_only?: boolean
          instructions?: string
          updated_at?: string
        }
        Update: {
          event_id?: string
          holders_only?: boolean
          instructions?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_getting_in_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_good_to_know: {
        Row: {
          access_note: string
          age: string | null
          doors: string
          dress_code: string
          event_id: string
          parking: string
          reentry: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_note?: string
          age?: string | null
          doors?: string
          dress_code?: string
          event_id: string
          parking?: string
          reentry?: boolean
          updated_at?: string
        }
        Update: {
          access_note?: string
          age?: string | null
          doors?: string
          dress_code?: string
          event_id?: string
          parking?: string
          reentry?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_good_to_know_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_lineup: {
        Row: {
          detail: string
          event_id: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          detail?: string
          event_id: string
          id?: string
          name: string
          sort_order: number
        }
        Update: {
          detail?: string
          event_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_lineup_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_passes: {
        Row: {
          cover_label: string
          event_id: string
          id: string
          name: string
          price_pesewas: number
          quantity: number
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          cover_label?: string
          event_id: string
          id?: string
          name: string
          price_pesewas: number
          quantity: number
          sort_order: number
        }
        Update: {
          cover_label?: string
          event_id?: string
          id?: string
          name?: string
          price_pesewas?: number
          quantity?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_passes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          capacity: number | null
          created_at: string
          day_span: string
          description: string | null
          ends_at: string | null
          fixed_qr: boolean
          free_ticket_allowance: number
          id: string
          is_example: boolean
          organizer_id: string
          payout_mode: Database["public"]["Enums"]["payout_mode"]
          poster_url: string | null
          private_key: string | null
          published_at: string | null
          sales_cap_pesewas: number | null
          share_code: string | null
          slug: string
          starts_at: string | null
          status: Database["public"]["Enums"]["event_status"]
          title: string
          venue_name: string | null
          visibility: string
          wallet_backup_qr: boolean
          whatsapp_code: string | null
          whatsapp_sales: boolean
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number | null
          created_at?: string
          day_span?: string
          description?: string | null
          ends_at?: string | null
          fixed_qr?: boolean
          free_ticket_allowance?: number
          id?: string
          is_example?: boolean
          organizer_id: string
          payout_mode?: Database["public"]["Enums"]["payout_mode"]
          poster_url?: string | null
          private_key?: string | null
          published_at?: string | null
          sales_cap_pesewas?: number | null
          share_code?: string | null
          slug: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          venue_name?: string | null
          visibility?: string
          wallet_backup_qr?: boolean
          whatsapp_code?: string | null
          whatsapp_sales?: boolean
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number | null
          created_at?: string
          day_span?: string
          description?: string | null
          ends_at?: string | null
          fixed_qr?: boolean
          free_ticket_allowance?: number
          id?: string
          is_example?: boolean
          organizer_id?: string
          payout_mode?: Database["public"]["Enums"]["payout_mode"]
          poster_url?: string | null
          private_key?: string | null
          published_at?: string | null
          sales_cap_pesewas?: number | null
          share_code?: string | null
          slug?: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          venue_name?: string | null
          visibility?: string
          wallet_backup_qr?: boolean
          whatsapp_code?: string | null
          whatsapp_sales?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "events_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      featured_slots: {
        Row: {
          category: string | null
          checks: NonNullable<Json>
          city: string
          created_at: string | null
          daily_rate_pesewas: number
          days: number | null
          days_count: number
          end_date: string
          ends_on: string | null
          event_id: string | null
          id: string
          idempotency_key: string | null
          organizer_id: string | null
          paid_at: string | null
          paid_pesewas: number | null
          payment_fee_pesewas: number
          payment_method_label: string | null
          paystack_reference: string | null
          placement: string
          price_pesewas: number | null
          receipt_code: string | null
          refusal_reason: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          starts_on: string | null
          status: string
          subtotal_pesewas: number
          total_pesewas: number
          updated_at: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          checks?: NonNullable<Json>
          city?: string
          created_at?: string | null
          daily_rate_pesewas?: number
          days?: number | null
          days_count?: number
          end_date: string
          ends_on?: string | null
          event_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          paid_at?: string | null
          paid_pesewas?: number | null
          payment_fee_pesewas?: number
          payment_method_label?: string | null
          paystack_reference?: string | null
          placement?: string
          price_pesewas?: number | null
          receipt_code?: string | null
          refusal_reason?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          starts_on?: string | null
          status?: string
          subtotal_pesewas?: number
          total_pesewas?: number
          updated_at?: string
          views_count?: number
        }
        Update: {
          category?: string | null
          checks?: NonNullable<Json>
          city?: string
          created_at?: string | null
          daily_rate_pesewas?: number
          days?: number | null
          days_count?: number
          end_date?: string
          ends_on?: string | null
          event_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          paid_at?: string | null
          paid_pesewas?: number | null
          payment_fee_pesewas?: number
          payment_method_label?: string | null
          paystack_reference?: string | null
          placement?: string
          price_pesewas?: number | null
          receipt_code?: string | null
          refusal_reason?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          starts_on?: string | null
          status?: string
          subtotal_pesewas?: number
          total_pesewas?: number
          updated_at?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "featured_slots_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "featured_slots_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "featured_slots_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          profile_id: string
          screenshot_path: string | null
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          profile_id: string
          screenshot_path?: string | null
          topic: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          profile_id?: string
          screenshot_path?: string | null
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_messages_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_pack_usage: {
        Row: {
          created_at: string | null
          id: string
          organizer_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "free_pack_usage_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_link_secrets: {
        Row: {
          code_expires_at: string | null
          code_hash: string | null
          device_hash: string | null
          gate_link_id: string
          locked_until: string | null
          redeemed_at: string | null
          session_hash: string | null
          token_hash: string
          wrong_count: number
        }
        ComputedFields: never
        Insert: {
          code_expires_at?: string | null
          code_hash?: string | null
          device_hash?: string | null
          gate_link_id: string
          locked_until?: string | null
          redeemed_at?: string | null
          session_hash?: string | null
          token_hash: string
          wrong_count?: number
        }
        Update: {
          code_expires_at?: string | null
          code_hash?: string | null
          device_hash?: string | null
          gate_link_id?: string
          locked_until?: string | null
          redeemed_at?: string | null
          session_hash?: string | null
          token_hash?: string
          wrong_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "gate_link_secrets_gate_link_id_fkey"
            columns: ["gate_link_id"]
            isOneToOne: true
            referencedRelation: "gate_links"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_links: {
        Row: {
          created_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          label: string | null
          revoked_at: string | null
          unlock_generation: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          revoked_at?: string | null
          unlock_generation?: number
        }
        Update: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          revoked_at?: string | null
          unlock_generation?: number
        }
        Relationships: [
          {
            foreignKeyName: "gate_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_locks: {
        Row: {
          created_at: string | null
          gate_link_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          gate_link_id?: string | null
          id?: string
        }
        Update: {
          created_at?: string | null
          gate_link_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gate_locks_gate_link_id_fkey"
            columns: ["gate_link_id"]
            isOneToOne: false
            referencedRelation: "gate_links"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_list_requests: {
        Row: {
          channel: string
          contact: string
          created_at: string
          event_id: string
          holder_name: string
          id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          contact: string
          created_at?: string
          event_id: string
          holder_name: string
          id?: string
          status?: string
        }
        Update: {
          channel?: string
          contact?: string
          created_at?: string
          event_id?: string
          holder_name?: string
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_list_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      host_invites: {
        Row: {
          channel: string
          contact: string
          created_at: string
          event_id: string
          id: string
          role: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          contact: string
          created_at?: string
          event_id: string
          id?: string
          role: string
          status?: string
        }
        Update: {
          channel?: string
          contact?: string
          created_at?: string
          event_id?: string
          id?: string
          role?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "host_invites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_events: {
        Row: {
          id: string
          payload: NonNullable<Json>
          provider: string
          provider_event_id: string
          received_at: string
          status: Database["public"]["Enums"]["inbox_status"]
        }
        ComputedFields: never
        Insert: {
          id?: string
          payload?: NonNullable<Json>
          provider: string
          provider_event_id: string
          received_at?: string
          status?: Database["public"]["Enums"]["inbox_status"]
        }
        Update: {
          id?: string
          payload?: NonNullable<Json>
          provider?: string
          provider_event_id?: string
          received_at?: string
          status?: Database["public"]["Enums"]["inbox_status"]
        }
        Relationships: []
      }
      ledger_accounts: {
        Row: {
          created_at: string | null
          event_id: string | null
          id: string
          kind: Database["public"]["Enums"]["ledger_account_kind"]
          organizer_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["ledger_account_kind"]
          organizer_id?: string | null
        }
        Update: {
          created_at?: string | null
          event_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["ledger_account_kind"]
          organizer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_accounts_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          account_id: string | null
          created_at: string | null
          credit_pesewas: number
          debit_pesewas: number
          id: string
          journal_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string | null
          credit_pesewas?: number
          debit_pesewas?: number
          id?: string
          journal_id: string
        }
        Update: {
          account_id?: string | null
          created_at?: string | null
          credit_pesewas?: number
          debit_pesewas?: number
          id?: string
          journal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "ledger_journals"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_journals: {
        Row: {
          created_at: string
          event_id: string | null
          id: string
          idempotency_key: string
          kind: string
          organizer_id: string | null
          payment_id: string | null
          refund_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string | null
          id?: string
          idempotency_key: string
          kind: string
          organizer_id?: string | null
          payment_id?: string | null
          refund_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string | null
          id?: string
          idempotency_key?: string
          kind?: string
          organizer_id?: string | null
          payment_id?: string | null
          refund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_journals_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_journals_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_journals_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_journals_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      limit_requests: {
        Row: {
          asked_pesewas: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_source: string
          event_id: string
          id: string
          note: string | null
          organizer_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          asked_pesewas: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_source?: string
          event_id: string
          id?: string
          note?: string | null
          organizer_id: string
          status?: string
        }
        Update: {
          asked_pesewas?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_source?: string
          event_id?: string
          id?: string
          note?: string | null
          organizer_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "limit_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limit_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limit_requests_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          admits_count: number
          created_at: string | null
          id: string
          line_booking_fee_pesewas: number
          line_ticket_pesewas: number
          order_id: string | null
          quantity: number
          tier_id: string | null
          unit_price_pesewas: number
        }
        ComputedFields: never
        Insert: {
          admits_count?: number
          created_at?: string | null
          id?: string
          line_booking_fee_pesewas?: number
          line_ticket_pesewas?: number
          order_id?: string | null
          quantity?: number
          tier_id?: string | null
          unit_price_pesewas?: number
        }
        Update: {
          admits_count?: number
          created_at?: string | null
          id?: string
          line_booking_fee_pesewas?: number
          line_ticket_pesewas?: number
          order_id?: string | null
          quantity?: number
          tier_id?: string | null
          unit_price_pesewas?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "ticket_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          booking_fee_pesewas: number
          buyer_email: string | null
          buyer_name: string | null
          buyer_phone: string | null
          buyer_profile_id: string | null
          buyer_total_pesewas: number
          coupon_code: string | null
          created_at: string | null
          currency: string
          event_id: string | null
          face_value_pesewas: number
          hold_id: string | null
          id: string
          idempotency_key: string | null
          organizer_id: string | null
          outcome: string | null
          payment_fee_pesewas: number
          status: string
          ticket_pesewas: number
        }
        ComputedFields: never
        Insert: {
          booking_fee_pesewas?: number
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          buyer_profile_id?: string | null
          buyer_total_pesewas?: number
          coupon_code?: string | null
          created_at?: string | null
          currency?: string
          event_id?: string | null
          face_value_pesewas?: number
          hold_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          outcome?: string | null
          payment_fee_pesewas?: number
          status?: string
          ticket_pesewas?: number
        }
        Update: {
          booking_fee_pesewas?: number
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          buyer_profile_id?: string | null
          buyer_total_pesewas?: number
          coupon_code?: string | null
          created_at?: string | null
          currency?: string
          event_id?: string | null
          face_value_pesewas?: number
          hold_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          outcome?: string | null
          payment_fee_pesewas?: number
          status?: string
          ticket_pesewas?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_buyer_profile_id_fkey"
            columns: ["buyer_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_debts: {
        Row: {
          amount_pesewas: number
          created_at: string | null
          event_title: string | null
          freeze_on: string | null
          held_pesewas: number
          id: string
          organizer_id: string | null
          reason: string | null
          recovered_pesewas: number
          reminders: string | null
          sales_paused: boolean
          since_on: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number
          created_at?: string | null
          event_title?: string | null
          freeze_on?: string | null
          held_pesewas?: number
          id?: string
          organizer_id?: string | null
          reason?: string | null
          recovered_pesewas?: number
          reminders?: string | null
          sales_paused?: boolean
          since_on?: string | null
          status?: string
        }
        Update: {
          amount_pesewas?: number
          created_at?: string | null
          event_title?: string | null
          freeze_on?: string | null
          held_pesewas?: number
          id?: string
          organizer_id?: string | null
          reason?: string | null
          recovered_pesewas?: number
          reminders?: string | null
          sales_paused?: boolean
          since_on?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizer_debts_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_free_ticket_packs: {
        Row: {
          authorization_url: string | null
          buyer_total_pesewas: number
          created_at: string | null
          event_id: string | null
          id: string
          idempotency_key: string | null
          organizer_id: string | null
          pack_size: number | null
          payment_reference: string | null
          price_pesewas: number
          status: string
          tickets_bought: number
          tickets_used: number
        }
        ComputedFields: never
        Insert: {
          authorization_url?: string | null
          buyer_total_pesewas?: number
          created_at?: string | null
          event_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          pack_size?: number | null
          payment_reference?: string | null
          price_pesewas?: number
          status?: string
          tickets_bought?: number
          tickets_used?: number
        }
        Update: {
          authorization_url?: string | null
          buyer_total_pesewas?: number
          created_at?: string | null
          event_id?: string | null
          id?: string
          idempotency_key?: string | null
          organizer_id?: string | null
          pack_size?: number | null
          payment_reference?: string | null
          price_pesewas?: number
          status?: string
          tickets_bought?: number
          tickets_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "organizer_free_ticket_packs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_free_ticket_packs_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_identities: {
        Row: {
          created_at: string
          ghana_card_hash: string | null
          id: string
          organizer_id: string
          payout_account_fingerprint: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ghana_card_hash?: string | null
          id?: string
          organizer_id: string
          payout_account_fingerprint?: string | null
        }
        Update: {
          created_at?: string
          ghana_card_hash?: string | null
          id?: string
          organizer_id?: string
          payout_account_fingerprint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizer_identities_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_members: {
        Row: {
          organizer_id: string
          profile_id: string
          role: Database["public"]["Enums"]["organizer_member_role"]
        }
        ComputedFields: never
        Insert: {
          organizer_id: string
          profile_id: string
          role?: Database["public"]["Enums"]["organizer_member_role"]
        }
        Update: {
          organizer_id?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["organizer_member_role"]
        }
        Relationships: [
          {
            foreignKeyName: "organizer_members_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_verifications: {
        Row: {
          checked_by: string | null
          created_at: string
          ghana_card_name: string | null
          ghana_card_verified_at: string | null
          momo_account_name: string | null
          name_matches: boolean | null
          name_mismatch: boolean
          organizer_id: string
          phone_masked: string | null
          recipient_saved: boolean
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          checked_by?: string | null
          created_at?: string
          ghana_card_name?: string | null
          ghana_card_verified_at?: string | null
          momo_account_name?: string | null
          name_matches?: boolean | null
          name_mismatch?: boolean
          organizer_id: string
          phone_masked?: string | null
          recipient_saved?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
        }
        Update: {
          checked_by?: string | null
          created_at?: string
          ghana_card_name?: string | null
          ghana_card_verified_at?: string | null
          momo_account_name?: string | null
          name_matches?: boolean | null
          name_mismatch?: boolean
          organizer_id?: string
          phone_masked?: string | null
          recipient_saved?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizer_verifications_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: true
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_verifications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizers: {
        Row: {
          created_at: string
          display_name: string
          id: string
          logo_url: string | null
          owner_profile_id: string
          payout_ready: boolean
          sales_cap_pesewas: number
          slug: string
          status: string
          whatsapp_contact: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id?: string
          logo_url?: string | null
          owner_profile_id: string
          payout_ready?: boolean
          sales_cap_pesewas?: number
          slug: string
          status?: string
          whatsapp_contact?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          logo_url?: string | null
          owner_profile_id?: string
          payout_ready?: boolean
          sales_cap_pesewas?: number
          slug?: string
          status?: string
          whatsapp_contact?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizers_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outbox_messages: {
        Row: {
          channel: string
          created_at: string
          dedupe_key: string | null
          id: string
          last_error: string | null
          lease_expires_at: string | null
          lease_owner: string | null
          next_try_at: string | null
          payload: NonNullable<Json>
          status: Database["public"]["Enums"]["outbox_status"]
          template_id: string | null
          tries: number
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          last_error?: string | null
          lease_expires_at?: string | null
          lease_owner?: string | null
          next_try_at?: string | null
          payload?: NonNullable<Json>
          status?: Database["public"]["Enums"]["outbox_status"]
          template_id?: string | null
          tries?: number
        }
        Update: {
          channel?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          last_error?: string | null
          lease_expires_at?: string | null
          lease_owner?: string | null
          next_try_at?: string | null
          payload?: NonNullable<Json>
          status?: Database["public"]["Enums"]["outbox_status"]
          template_id?: string | null
          tries?: number
        }
        Relationships: []
      }
      passkeys: {
        Row: {
          created_at: string | null
          id: string
          profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          profile_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "passkeys_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_pesewas: number | null
          authorization_url: string | null
          channel: string | null
          created_at: string | null
          currency: string
          id: string
          idempotency_key: string | null
          network: string | null
          order_id: string | null
          organizer_id: string | null
          post_release_stop_failures: number
          provider: string
          provider_event_id: string | null
          reference: string | null
          refund_includes_fees: boolean | null
          refund_pesewas: number | null
          status: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number | null
          authorization_url?: string | null
          channel?: string | null
          created_at?: string | null
          currency?: string
          id?: string
          idempotency_key?: string | null
          network?: string | null
          order_id?: string | null
          organizer_id?: string | null
          post_release_stop_failures?: number
          provider?: string
          provider_event_id?: string | null
          reference?: string | null
          refund_includes_fees?: boolean | null
          refund_pesewas?: number | null
          status?: string
          verified_at?: string | null
        }
        Update: {
          amount_pesewas?: number | null
          authorization_url?: string | null
          channel?: string | null
          created_at?: string | null
          currency?: string
          id?: string
          idempotency_key?: string | null
          network?: string | null
          order_id?: string | null
          organizer_id?: string | null
          post_release_stop_failures?: number
          provider?: string
          provider_event_id?: string | null
          reference?: string | null
          refund_includes_fees?: boolean | null
          refund_pesewas?: number | null
          status?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_accounts: {
        Row: {
          account_name: string | null
          account_number: string | null
          bank_code: string | null
          created_at: string
          id: string
          kind: string | null
          last_changed_at: string
          network: string | null
          organizer_id: string
          recipient_code: string | null
          status: string
          test_mode: boolean
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          bank_code?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          last_changed_at?: string
          network?: string | null
          organizer_id: string
          recipient_code?: string | null
          status?: string
          test_mode?: boolean
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          bank_code?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          last_changed_at?: string
          network?: string | null
          organizer_id?: string
          recipient_code?: string | null
          status?: string
          test_mode?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "payout_accounts_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_freezes: {
        Row: {
          event_id: string | null
          frozen_at: string
          frozen_by: string | null
          id: string
          lift_reason: string | null
          lifted_at: string | null
          lifted_by: string | null
          organizer_id: string
          reason: string
          source: string
        }
        ComputedFields: never
        Insert: {
          event_id?: string | null
          frozen_at?: string
          frozen_by?: string | null
          id?: string
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          organizer_id: string
          reason: string
          source?: string
        }
        Update: {
          event_id?: string | null
          frozen_at?: string
          frozen_by?: string | null
          id?: string
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          organizer_id?: string
          reason?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_freezes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_freezes_frozen_by_fkey"
            columns: ["frozen_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_freezes_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_holds: {
        Row: {
          created_at: string | null
          id: string
          organizer_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          organizer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payout_holds_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_release_controls: {
        Row: {
          id: number
          limit_auto_approve_enabled: boolean
          pause_reason: string | null
          paused: boolean
          paused_at: string | null
          paused_by: string | null
          release_enabled: boolean
          release_reason: string | null
          release_updated_at: string | null
          release_updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id: number
          limit_auto_approve_enabled?: boolean
          pause_reason?: string | null
          paused?: boolean
          paused_at?: string | null
          paused_by?: string | null
          release_enabled?: boolean
          release_reason?: string | null
          release_updated_at?: string | null
          release_updated_by?: string | null
        }
        Update: {
          id?: number
          limit_auto_approve_enabled?: boolean
          pause_reason?: string | null
          paused?: boolean
          paused_at?: string | null
          paused_by?: string | null
          release_enabled?: boolean
          release_reason?: string | null
          release_updated_at?: string | null
          release_updated_by?: string | null
        }
        Relationships: []
      }
      payout_transfers: {
        Row: {
          amount_pesewas: number | null
          attempt_no: number
          created_at: string | null
          id: string
          organizer_id: string | null
          payout_id: string | null
          recipient_code: string | null
          recipient_kind: string | null
          reference: string | null
          sending_since: string | null
          status: string | null
          verify_failures: number
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number | null
          attempt_no?: number
          created_at?: string | null
          id?: string
          organizer_id?: string | null
          payout_id?: string | null
          recipient_code?: string | null
          recipient_kind?: string | null
          reference?: string | null
          sending_since?: string | null
          status?: string | null
          verify_failures?: number
        }
        Update: {
          amount_pesewas?: number | null
          attempt_no?: number
          created_at?: string | null
          id?: string
          organizer_id?: string | null
          payout_id?: string | null
          recipient_code?: string | null
          recipient_kind?: string | null
          reference?: string | null
          sending_since?: string | null
          status?: string | null
          verify_failures?: number
        }
        Relationships: [
          {
            foreignKeyName: "payout_transfers_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_transfers_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_pesewas: number | null
          created_at: string | null
          event_id: string | null
          id: string
          organizer_id: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          organizer_id?: string | null
          status?: string | null
        }
        Update: {
          amount_pesewas?: number | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          organizer_id?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payouts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      paystack_balance_checks: {
        Row: {
          accra_day: string
          balance_pesewas: number | null
          checked_at: string
          held_pesewas: number
          id: string
          low: boolean
          ok: boolean
          open_refund_pesewas: number
        }
        ComputedFields: never
        Insert: {
          accra_day: string
          balance_pesewas?: number | null
          checked_at?: string
          held_pesewas: number
          id?: string
          low: boolean
          ok: boolean
          open_refund_pesewas: number
        }
        Update: {
          accra_day?: string
          balance_pesewas?: number | null
          checked_at?: string
          held_pesewas?: number
          id?: string
          low?: boolean
          ok?: boolean
          open_refund_pesewas?: number
        }
        Relationships: []
      }
      paystack_balance_claims: {
        Row: {
          accra_day: string
          attempt_id: string | null
          attempts: number
          capped: boolean
          in_flight_until: string | null
          last_error: string | null
          next_attempt_at: string | null
          settled: boolean
        }
        ComputedFields: never
        Insert: {
          accra_day: string
          attempt_id?: string | null
          attempts?: number
          capped?: boolean
          in_flight_until?: string | null
          last_error?: string | null
          next_attempt_at?: string | null
          settled?: boolean
        }
        Update: {
          accra_day?: string
          attempt_id?: string | null
          attempts?: number
          capped?: boolean
          in_flight_until?: string | null
          last_error?: string | null
          next_attempt_at?: string | null
          settled?: boolean
        }
        Relationships: []
      }
      phone_change_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          email_attempts: number
          email_code_hash: string | null
          email_code_salt: string | null
          email_expires_at: string | null
          id: string
          new_phone: string
          old_phone: string | null
          profile_id: string
          whatsapp_attempts: number
          whatsapp_code_hash: string | null
          whatsapp_code_salt: string | null
          whatsapp_expires_at: string | null
          whatsapp_verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          email_attempts?: number
          email_code_hash?: string | null
          email_code_salt?: string | null
          email_expires_at?: string | null
          id?: string
          new_phone: string
          old_phone?: string | null
          profile_id: string
          whatsapp_attempts?: number
          whatsapp_code_hash?: string | null
          whatsapp_code_salt?: string | null
          whatsapp_expires_at?: string | null
          whatsapp_verified_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          email_attempts?: number
          email_code_hash?: string | null
          email_code_salt?: string | null
          email_expires_at?: string | null
          id?: string
          new_phone?: string
          old_phone?: string | null
          profile_id?: string
          whatsapp_attempts?: number
          whatsapp_code_hash?: string | null
          whatsapp_code_salt?: string | null
          whatsapp_expires_at?: string | null
          whatsapp_verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_change_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          appearance: string
          created_at: string
          daily_sales_email: boolean
          deleted_at: string | null
          display_name: string | null
          email_reminders: boolean
          id: string
          is_platform_owner: boolean
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
          whatsapp_reminders: boolean
        }
        ComputedFields: never
        Insert: {
          appearance?: string
          created_at?: string
          daily_sales_email?: boolean
          deleted_at?: string | null
          display_name?: string | null
          email_reminders?: boolean
          id?: string
          is_platform_owner?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          user_id: string
          whatsapp_reminders?: boolean
        }
        Update: {
          appearance?: string
          created_at?: string
          daily_sales_email?: boolean
          deleted_at?: string | null
          display_name?: string | null
          email_reminders?: boolean
          id?: string
          is_platform_owner?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
          whatsapp_reminders?: boolean
        }
        Relationships: []
      }
      promoter_links: {
        Row: {
          code: string | null
          created_at: string | null
          event_id: string | null
          id: string
          name: string | null
          note: string | null
          opens_count: number
          sales_pesewas: number
          tickets_count: number
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          name?: string | null
          note?: string | null
          opens_count?: number
          sales_pesewas?: number
          tickets_count?: number
        }
        Update: {
          code?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          name?: string | null
          note?: string | null
          opens_count?: number
          sales_pesewas?: number
          tickets_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "promoter_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          action: string
          count: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          action: string
          count?: number
          key: string
          window_start: string
        }
        Update: {
          action?: string
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      refund_detail_links: {
        Row: {
          attempts: number
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          refund_id: string
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          refund_id: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          attempts?: number
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          refund_id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_detail_links_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_detail_submissions: {
        Row: {
          account_name: string
          amount_pesewas: number
          created_at: string
          id: string
          link_id: string
          name_matches: boolean
          network: string
          order_name: string
          phone: string
          refund_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          amount_pesewas: number
          created_at?: string
          id?: string
          link_id: string
          name_matches: boolean
          network: string
          order_name: string
          phone: string
          refund_id: string
          status?: string
        }
        Update: {
          account_name?: string
          amount_pesewas?: number
          created_at?: string
          id?: string
          link_id?: string
          name_matches?: boolean
          network?: string
          order_name?: string
          phone?: string
          refund_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_detail_submissions_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: true
            referencedRelation: "refund_detail_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_detail_submissions_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_items: {
        Row: {
          amount_pesewas: number | null
          created_at: string | null
          id: string
          refund_id: string | null
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number | null
          created_at?: string | null
          id?: string
          refund_id?: string | null
          ticket_id?: string | null
        }
        Update: {
          amount_pesewas?: number | null
          created_at?: string | null
          id?: string
          refund_id?: string | null
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "refund_items_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_items_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_safety_stops: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          detail: string | null
          event_id: string | null
          id: string
          organizer_id: string
          paystack_balance_pesewas: number
          status: string
          taken_buyers: number
          taken_pesewas: number
          title: string
          waiting_buyers: number
          waiting_pesewas: number
          would_owe_pesewas: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          detail?: string | null
          event_id?: string | null
          id?: string
          organizer_id: string
          paystack_balance_pesewas?: number
          status?: string
          taken_buyers?: number
          taken_pesewas?: number
          title: string
          waiting_buyers?: number
          waiting_pesewas?: number
          would_owe_pesewas?: number
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          detail?: string | null
          event_id?: string | null
          id?: string
          organizer_id?: string
          paystack_balance_pesewas?: number
          status?: string
          taken_buyers?: number
          taken_pesewas?: number
          title?: string
          waiting_buyers?: number
          waiting_pesewas?: number
          would_owe_pesewas?: number
        }
        Relationships: [
          {
            foreignKeyName: "refund_safety_stops_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_safety_stops_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_safety_stops_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          amount_pesewas: number | null
          created_at: string | null
          decided_by: string | null
          id: string
          includes_fees: boolean
          last_error: string | null
          next_try_at: string | null
          order_id: string | null
          payment_id: string | null
          provider_refund_id: string | null
          provider_status: string | null
          reason: string | null
          refund_reference: string | null
          status: string
          tries: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_pesewas?: number | null
          created_at?: string | null
          decided_by?: string | null
          id?: string
          includes_fees?: boolean
          last_error?: string | null
          next_try_at?: string | null
          order_id?: string | null
          payment_id?: string | null
          provider_refund_id?: string | null
          provider_status?: string | null
          reason?: string | null
          refund_reference?: string | null
          status?: string
          tries?: number
          updated_at?: string
        }
        Update: {
          amount_pesewas?: number | null
          created_at?: string | null
          decided_by?: string | null
          id?: string
          includes_fees?: boolean
          last_error?: string | null
          next_try_at?: string | null
          order_id?: string | null
          payment_id?: string | null
          provider_refund_id?: string | null
          provider_status?: string | null
          reason?: string | null
          refund_reference?: string | null
          status?: string
          tries?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          contact: string | null
          created_at: string
          details: string
          event_id: string
          id: string
          organizer_id: string
          report_type: string
          resolved_at: string | null
          resolved_by: string | null
          resolved_reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          created_at?: string
          details: string
          event_id: string
          id?: string
          organizer_id: string
          report_type: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_reason?: string | null
          status?: string
        }
        Update: {
          contact?: string | null
          created_at?: string
          details?: string
          event_id?: string
          id?: string
          organizer_id?: string
          report_type?: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_reason?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_holds: {
        Row: {
          created_at: string
          event_id: string | null
          id: string
          lifted_at: string | null
          lifted_by: string | null
          lifted_reason: string | null
          organizer_id: string | null
          reason: string
          set_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string | null
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          lifted_reason?: string | null
          organizer_id?: string | null
          reason: string
          set_by: string
        }
        Update: {
          created_at?: string
          event_id?: string | null
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          lifted_reason?: string | null
          organizer_id?: string | null
          reason?: string
          set_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_holds_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_holds_lifted_by_fkey"
            columns: ["lifted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_holds_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_holds_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_events: {
        Row: {
          created_at: string
          event_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stepup_tokens: {
        Row: {
          action: string | null
          attempts: number
          code_hash: string | null
          code_salt: string | null
          consumed_at: string | null
          created_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          profile_id: string | null
          spent_at: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          attempts?: number
          code_hash?: string | null
          code_salt?: string | null
          consumed_at?: string | null
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          profile_id?: string | null
          spent_at?: string | null
        }
        Update: {
          action?: string | null
          attempts?: number
          code_hash?: string | null
          code_salt?: string | null
          consumed_at?: string | null
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          profile_id?: string | null
          spent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stepup_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_holds: {
        Row: {
          created_at: string | null
          event_id: string | null
          expires_at: string | null
          extended_count: number
          id: string
          idempotency_key: string | null
          order_id: string | null
          profile_id: string | null
          quantity: number
          status: string
          tier_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          extended_count?: number
          id?: string
          idempotency_key?: string | null
          order_id?: string | null
          profile_id?: string | null
          quantity?: number
          status?: string
          tier_id?: string | null
        }
        Update: {
          created_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          extended_count?: number
          id?: string
          idempotency_key?: string | null
          order_id?: string | null
          profile_id?: string | null
          quantity?: number
          status?: string
          tier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_holds_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_holds_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_holds_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "ticket_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_recovery_codes: {
        Row: {
          channel: string
          code_hash: string
          contact: string
          created_at: string
          expires_at: string
          id: string
          tries: number
        }
        ComputedFields: never
        Insert: {
          channel: string
          code_hash: string
          contact: string
          created_at?: string
          expires_at: string
          id?: string
          tries?: number
        }
        Update: {
          channel?: string
          code_hash?: string
          contact?: string
          created_at?: string
          expires_at?: string
          id?: string
          tries?: number
        }
        Relationships: []
      }
      ticket_scans: {
        Row: {
          admitted: boolean
          client_scan_id: string | null
          conflict: boolean
          counts_as_qr: boolean
          created_at: string | null
          device_label: string | null
          gate_link_id: string | null
          id: string
          method: string | null
          reason: string | null
          receive_seq: number
          scanned_at: string | null
          ticket_id: string | null
          verdict: string | null
        }
        ComputedFields: never
        Insert: {
          admitted?: boolean
          client_scan_id?: string | null
          conflict?: boolean
          counts_as_qr?: boolean
          created_at?: string | null
          device_label?: string | null
          gate_link_id?: string | null
          id?: string
          method?: string | null
          reason?: string | null
          receive_seq?: number
          scanned_at?: string | null
          ticket_id?: string | null
          verdict?: string | null
        }
        Update: {
          admitted?: boolean
          client_scan_id?: string | null
          conflict?: boolean
          counts_as_qr?: boolean
          created_at?: string | null
          device_label?: string | null
          gate_link_id?: string | null
          id?: string
          method?: string | null
          reason?: string | null
          receive_seq?: number
          scanned_at?: string | null
          ticket_id?: string | null
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_scans_gate_link_id_fkey"
            columns: ["gate_link_id"]
            isOneToOne: false
            referencedRelation: "gate_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_scans_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_secrets: {
        Row: {
          backup_ciphertext: string
          key_id: string
          private_key_ciphertext: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          backup_ciphertext: string
          key_id: string
          private_key_ciphertext: string
          ticket_id: string
        }
        Update: {
          backup_ciphertext?: string
          key_id?: string
          private_key_ciphertext?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_secrets_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_tiers: {
        Row: {
          admits_count: number
          created_at: string
          event_id: string
          hide_after_close: boolean
          id: string
          max_per_order: number | null
          name: string
          price_pesewas: number
          quantity: number
          sales_closes_at: string | null
          sales_opens_at: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          admits_count?: number
          created_at?: string
          event_id: string
          hide_after_close?: boolean
          id?: string
          max_per_order?: number | null
          name?: string
          price_pesewas?: number
          quantity?: number
          sales_closes_at?: string | null
          sales_opens_at?: string | null
          sort_order?: number
        }
        Update: {
          admits_count?: number
          created_at?: string
          event_id?: string
          hide_after_close?: boolean
          id?: string
          max_per_order?: number | null
          name?: string
          price_pesewas?: number
          quantity?: number
          sales_closes_at?: string | null
          sales_opens_at?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_tiers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_transfers: {
        Row: {
          attempts: number
          cancelled_at: string | null
          claim_token_hash: string | null
          claimed_at: string | null
          code_hash: string | null
          code_sent_at: string | null
          created_at: string | null
          expires_at: string | null
          id: string
          recipient_email: string | null
          recipient_name: string | null
          recipient_phone: string | null
          recipient_profile_id: string | null
          resends: number
          sender_id: string | null
          status: string | null
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          cancelled_at?: string | null
          claim_token_hash?: string | null
          claimed_at?: string | null
          code_hash?: string | null
          code_sent_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          recipient_profile_id?: string | null
          resends?: number
          sender_id?: string | null
          status?: string | null
          ticket_id?: string | null
        }
        Update: {
          attempts?: number
          cancelled_at?: string | null
          claim_token_hash?: string | null
          claimed_at?: string | null
          code_hash?: string | null
          code_sent_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          recipient_profile_id?: string | null
          resends?: number
          sender_id?: string | null
          status?: string | null
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_transfers_recipient_profile_id_fkey"
            columns: ["recipient_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_transfers_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_transfers_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          backup_code_hash: string | null
          buyer_profile_id: string | null
          created_at: string | null
          event_id: string | null
          fixed_qr: boolean
          holder_name: string | null
          id: string
          is_guest_list: boolean
          issued_at: string
          not_going_at: string | null
          order_id: string | null
          public_key: string | null
          public_token: string | null
          revocation: number
          seq: number | null
          tier_id: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          backup_code_hash?: string | null
          buyer_profile_id?: string | null
          created_at?: string | null
          event_id?: string | null
          fixed_qr?: boolean
          holder_name?: string | null
          id?: string
          is_guest_list?: boolean
          issued_at?: string
          not_going_at?: string | null
          order_id?: string | null
          public_key?: string | null
          public_token?: string | null
          revocation?: number
          seq?: number | null
          tier_id?: string | null
          voided_at?: string | null
        }
        Update: {
          backup_code_hash?: string | null
          buyer_profile_id?: string | null
          created_at?: string | null
          event_id?: string | null
          fixed_qr?: boolean
          holder_name?: string | null
          id?: string
          is_guest_list?: boolean
          issued_at?: string
          not_going_at?: string | null
          order_id?: string | null
          public_key?: string | null
          public_token?: string | null
          revocation?: number
          seq?: number | null
          tier_id?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_buyer_profile_id_fkey"
            columns: ["buyer_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_by: string
          created_at: string
          lifted_at: string | null
          profile_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_by: string
          created_at?: string
          lifted_at?: string | null
          profile_id: string
          reason?: string | null
        }
        Update: {
          blocked_by?: string
          created_at?: string
          lifted_at?: string | null
          profile_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_chat_state: {
        Row: {
          created_at: string | null
          id: string
          profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          profile_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wa_chat_state_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_entries: {
        Row: {
          created_at: string | null
          event_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id?: string | null
          id?: string
        }
        Update: {
          created_at?: string | null
          event_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_entries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_sessions: {
        Row: {
          lease_expires_at: string | null
          lease_owner: string | null
          phone: string
          state: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          lease_expires_at?: string | null
          lease_owner?: string | null
          phone: string
          state: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          lease_expires_at?: string | null
          lease_owner?: string | null
          phone?: string
          state?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      worker_heartbeats: {
        Row: {
          id: string
          metadata: NonNullable<Json>
          received_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          metadata?: NonNullable<Json>
          received_at?: string
          source?: string
        }
        Update: {
          id?: string
          metadata?: NonNullable<Json>
          received_at?: string
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_consume_stepup: { Args: { p_action: string }; Returns: Json }
      account_stepup_ready: { Args: { p_action: string }; Returns: Json }
      account_stepup_start: { Args: { p_action: string }; Returns: Json }
      account_stepup_verify: {
        Args: { p_action: string; p_code: string }
        Returns: Json
      }
      admin_add_staff: { Args: { p_profile_id: string }; Returns: Json }
      admin_block_user: {
        Args: { p_profile_id: string; p_reason?: string }
        Returns: Json
      }
      admin_debt_freeze: { Args: { p_id: string }; Returns: Json }
      admin_debt_remind: { Args: { p_id: string }; Returns: Json }
      admin_decide_featured: {
        Args: { p_decision: string; p_id: string; p_reason?: string }
        Returns: Json
      }
      admin_decide_flag: {
        Args: { p_decision: string; p_id: string }
        Returns: Json
      }
      admin_decide_refund_details: {
        Args: { p_decision: string; p_reason: string; p_submission_id: string }
        Returns: Json
      }
      admin_decide_refund_stop: {
        Args: { p_decision: string; p_id: string }
        Returns: Json
      }
      admin_decide_verification: {
        Args: { p_decision: string; p_note?: string; p_organizer_id: string }
        Returns: Json
      }
      admin_list_audit: { Args: { p_limit?: number }; Returns: Json }
      admin_list_debts: { Args: { p_status?: string }; Returns: Json }
      admin_list_featured: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_flagged_events: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_list_refund_stops: { Args: { p_status?: string }; Returns: Json }
      admin_list_staff: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_verifications: { Args: { p_status?: string }; Returns: Json }
      admin_open_user: { Args: { p_profile_id: string }; Returns: Json }
      admin_payout_snapshot: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_paystack_balance_view: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_queue_refund_details_link: {
        Args: { p_reason: string; p_refund_id: string }
        Returns: Json
      }
      admin_refund_attention: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_search_users: { Args: { p_query?: string }; Returns: Json }
      apply_coupon: {
        Args: { p_code: string; p_order_id: string }
        Returns: Json
      }
      apply_refund_event: {
        Args: {
          p_amount: number
          p_provider_refund_id: string
          p_provider_status: string
          p_reference: string
        }
        Returns: Json
      }
      apply_transfer_result: {
        Args: { p_outcome: string; p_reference: string }
        Returns: Json
      }
      auto_approve_limit_requests: { Args: { p_limit?: number }; Returns: Json }
      block_transfer: { Args: { p_id: string }; Returns: undefined }
      bump_rate_limit: {
        Args: { p_bucket: string; p_limit: number; p_window_seconds: number }
        Returns: Json
      }
      buy_free_pack: {
        Args: { p_event_id: string; p_pack_size: number }
        Returns: Json
      }
      buyer_date_change_tickets: {
        Args: { p_reference: string }
        Returns: Json
      }
      buyer_my_tickets: { Args: Record<PropertyKey, never>; Returns: Json }
      buyer_receipt: { Args: { p_reference: string }; Returns: Json }
      cancel_event:
        | { Args: { p_event_id: string }; Returns: Json }
        | {
            Args: { p_code: string; p_confirm: string; p_event_id: string }
            Returns: Json
          }
      cancel_event_summary: { Args: { p_event_id: string }; Returns: Json }
      cancel_free_registration: { Args: { p_reference: string }; Returns: Json }
      cancel_transfer: { Args: { p_transfer_id: string }; Returns: Json }
      change_event_date: {
        Args: {
          p_code: string
          p_ends_at: string
          p_event_id: string
          p_starts_at: string
        }
        Returns: Json
      }
      choose_date_change: {
        Args: { p_choice: string; p_ticket_ids: string[] }
        Returns: Json
      }
      claim_daily_paystack_balance: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_email_outbox: {
        Args: { p_limit: number; p_owner: string }
        Returns: Json
      }
      claim_refund_details_outbox: {
        Args: { p_channel: string; p_limit: number; p_owner: string }
        Returns: Json
      }
      claim_scheduled_transfers: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pesewas: number
          attempt_no: number
          id: string
          organizer_id: string
          payout_id: string
          recipient_code: string
          recipient_kind: string
          reference: string
        }[]
      }
      claim_transfer_chunk: { Args: { p_reference: string }; Returns: boolean }
      claim_transfer_lookup: { Args: { p_token: string }; Returns: Json }
      claim_transfer_start:
        | { Args: { p_token: string }; Returns: Json }
        | { Args: { p_reveal: boolean; p_token: string }; Returns: Json }
      claim_transfer_verify: {
        Args: { p_code: string; p_holder_name: string; p_token: string }
        Returns: Json
      }
      claim_whatsapp_outbox: {
        Args: { p_limit: number; p_owner: string }
        Returns: Json
      }
      claim_whatsapp_session: {
        Args: { p_owner: string; p_phone: string }
        Returns: Json
      }
      clean_event_block: { Args: { p_event_id: string }; Returns: string }
      close_expired_date_change_windows: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      contact_has_tickets: { Args: { p_contact: string }; Returns: boolean }
      create_featured_booking: {
        Args: {
          p_category: string
          p_city: string
          p_end: string
          p_event_id: string
          p_idempotency_key: string
          p_placement: string
          p_start: string
        }
        Returns: Json
      }
      create_gate_link: {
        Args: {
          p_actor: string
          p_code_expires_at: string
          p_code_hash: string
          p_event_id: string
          p_expires_at: string
          p_label: string
          p_token_hash: string
        }
        Returns: Json
      }
      create_hold: {
        Args: {
          p_event_id: string
          p_idempotency_key: string
          p_quantity: number
          p_tier_id: string
        }
        Returns: Json
      }
      create_organizer: {
        Args: { p_display_name: string; p_whatsapp: string }
        Returns: string
      }
      create_payment_attempt: {
        Args: {
          p_buyer_email: string
          p_buyer_name: string
          p_buyer_phone: string
          p_channel: string
          p_idempotency_key: string
          p_network: string
          p_order_id: string
        }
        Returns: Json
      }
      date_change_summary: { Args: { p_event_id: string }; Returns: Json }
      decide_limit_request: {
        Args: { p_approve: boolean; p_id: string }
        Returns: Json
      }
      decide_transfer_approval: {
        Args: {
          p_amount: number
          p_organizer_id: string
          p_recipient: string
          p_reference: string
        }
        Returns: Json
      }
      delete_account: { Args: { p_confirm: string }; Returns: Json }
      email_change_start: { Args: { p_email: string }; Returns: Json }
      email_change_undo: { Args: { p_token: string }; Returns: Json }
      email_change_verify: { Args: { p_code: string }; Returns: Json }
      enqueue_outbox: {
        Args: { p_channel: string; p_payload: Json; p_template: string }
        Returns: Json
      }
      enqueue_whatsapp_replies: {
        Args: { p_inbound_id: string; p_messages: Json; p_to: string }
        Returns: Json
      }
      event_free_usage: { Args: { p_event_id: string }; Returns: Json }
      event_has_date_change: { Args: { p_event_id: string }; Returns: boolean }
      event_refund_progress: { Args: { p_event_id: string }; Returns: Json }
      event_sales: { Args: { p_event_id: string }; Returns: Json }
      expire_checkout_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      expire_due_ticket_transfers: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      extend_hold: { Args: { p_hold_id: string }; Returns: Json }
      featured_day_availability: {
        Args: {
          p_category: string
          p_city: string
          p_month_end: string
          p_month_start: string
          p_placement: string
        }
        Returns: {
          capacity: number
          day: string
          remaining: number
        }[]
      }
      finish_daily_paystack_balance: {
        Args: {
          p_attempt: string
          p_balance_pesewas: number
          p_error: string
          p_ok: boolean
        }
        Returns: Json
      }
      finish_email_outbox: {
        Args: { p_error?: string; p_id: string; p_ok: boolean; p_owner: string }
        Returns: undefined
      }
      finish_refund_details_outbox: {
        Args: { p_error?: string; p_id: string; p_ok: boolean; p_owner: string }
        Returns: undefined
      }
      finish_whatsapp_outbox: {
        Args: { p_error?: string; p_id: string; p_ok: boolean; p_owner: string }
        Returns: undefined
      }
      free_claim: {
        Args: {
          p_buyer_name: string
          p_buyer_phone: string
          p_event_id: string
          p_idempotency_key: string
          p_quantity: number
          p_tier_id: string
        }
        Returns: Json
      }
      freeze_payouts: {
        Args: { p_event_id: string; p_organizer_id: string; p_reason: string }
        Returns: Json
      }
      gate_counts: {
        Args: { p_actor: string; p_event_id: string }
        Returns: Json
      }
      gate_pack:
        | { Args: { p_session_hash: string }; Returns: Json }
        | {
            Args: { p_device_hash: string; p_session_hash: string }
            Returns: Json
          }
      hold_transfer_mismatch: { Args: { p_reference: string }; Returns: Json }
      insert_issued_ticket: {
        Args: {
          p_backup_ciphertext: string
          p_event_id: string
          p_fixed_qr: boolean
          p_holder_name: string
          p_key_id: string
          p_order_id: string
          p_private_ciphertext: string
          p_public_key: string
          p_public_token: string
          p_seq: number
          p_tier_id: string
        }
        Returns: Json
      }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      lift_sales_hold: {
        Args: { p_event_id: string; p_organizer_id: string; p_reason: string }
        Returns: Json
      }
      limit_auto_rule_view: { Args: Record<PropertyKey, never>; Returns: Json }
      list_blocked_organisers: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      list_due_refunds: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pesewas: number
          provider_refund_id: string
          provider_status: string
          reference: string
          refund_reference: string
          tries: number
        }[]
      }
      list_event_reports: { Args: Record<PropertyKey, never>; Returns: Json }
      list_failed_refunds: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pesewas: number
          reference: string
          status: string
          tries: number
        }[]
      }
      list_issued_tickets: { Args: { p_order_id: string }; Returns: Json }
      list_pending_payment_refs: {
        Args: Record<PropertyKey, never>
        Returns: {
          reference: string
        }[]
      }
      list_saved_events: { Args: Record<PropertyKey, never>; Returns: Json }
      list_stuck_transfers: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_pesewas: number
          reference: string
        }[]
      }
      mark_featured_paid: {
        Args: { p_amount: number; p_currency: string; p_reference: string }
        Returns: Json
      }
      mark_order_paid: {
        Args: { p_amount: number; p_currency: string; p_reference: string }
        Returns: Json
      }
      mark_pack_paid: {
        Args: { p_amount: number; p_currency: string; p_reference: string }
        Returns: Json
      }
      mark_transfer_sent: { Args: { p_reference: string }; Returns: Json }
      match_recovery_code: {
        Args: { p_code_hash: string; p_contact: string }
        Returns: Json
      }
      my_ticket_transfers: { Args: Record<PropertyKey, never>; Returns: Json }
      note_manual_payout_release: { Args: { p_reason: string }; Returns: Json }
      note_post_release_stop_blocked: {
        Args: { p_reference: string }
        Returns: Json
      }
      note_post_release_stop_error: {
        Args: { p_reference: string }
        Returns: Json
      }
      note_refund_result: {
        Args: {
          p_amount: number
          p_error?: string
          p_ok: boolean
          p_reference: string
        }
        Returns: Json
      }
      note_stuck_verify_failure: {
        Args: { p_reference: string }
        Returns: Json
      }
      note_tickets_issued: { Args: { p_reference: string }; Returns: Json }
      note_whatsapp_rate_limit: { Args: { p_phone: string }; Returns: Json }
      order_for_ticket_issue: { Args: { p_reference: string }; Returns: Json }
      organiser_check_in: {
        Args: { p_event_id: string; p_ticket_id: string }
        Returns: Json
      }
      organiser_guest_list: {
        Args: { p_event_id: string; p_query?: string }
        Returns: {
          admits_count: number
          bought_at: string
          channel: string
          checked_in_at: string
          coupon_code: string
          holder_name: string
          not_going_at: string
          price_pesewas: number
          ticket_id: string
          tier_name: string
        }[]
      }
      organiser_mark_not_going: {
        Args: { p_event_id: string; p_ticket_id: string }
        Returns: Json
      }
      organiser_save_tier: {
        Args: {
          p_event_id: string
          p_hide_after_close: boolean
          p_max_per_order: number
          p_name: string
          p_price_pesewas: number
          p_quantity: number
          p_sales_closes_at: string
          p_sales_opens_at: string
          p_tier_id: string
        }
        Returns: Json
      }
      organizer_event_money: { Args: { p_event_id: string }; Returns: Json }
      organizer_limit_meter: {
        Args: { p_event_id?: string; p_organizer_id: string }
        Returns: Json
      }
      organizer_money_summary: {
        Args: { p_organizer_id: string }
        Returns: Json
      }
      pass_for_token: { Args: { p_token: string }; Returns: Json }
      payout_release_gate: { Args: Record<PropertyKey, never>; Returns: Json }
      phone_change_start: { Args: { p_phone: string }; Returns: Json }
      phone_change_verify_email: { Args: { p_code: string }; Returns: Json }
      phone_change_verify_whatsapp: { Args: { p_code: string }; Returns: Json }
      prepare_transfer_chunks: {
        Args: { p_chunks: Json; p_id: string }
        Returns: Json
      }
      preview_refund_details: { Args: { p_token: string }; Returns: Json }
      public_event: { Args: { p_key?: string; p_slug: string }; Returns: Json }
      publish_event: { Args: { p_event_id: string }; Returns: Json }
      queue_daily_transfer_email: { Args: { p_now?: string }; Returns: Json }
      queue_day_of_nudges: { Args: Record<PropertyKey, never>; Returns: number }
      queue_limit_auto_daily_summary: {
        Args: { p_now?: string }
        Returns: Json
      }
      queue_transfer_approval_alert: {
        Args: { p_reason: string }
        Returns: undefined
      }
      queue_whatsapp_hold_warnings: { Args: { p_now: string }; Returns: number }
      quote_order_fees: { Args: { p_lines: Json }; Returns: Json }
      record_organizer_name_check: {
        Args: {
          p_name_matches: boolean
          p_organizer_id: string
          p_reason: string
        }
        Returns: Json
      }
      record_post_release_refund: {
        Args: {
          p_amount: number
          p_order_id: string
          p_paystack_balance: number
        }
        Returns: Json
      }
      record_post_release_refund_for_payment: {
        Args: {
          p_amount: number
          p_paystack_balance: number
          p_reference: string
        }
        Returns: Json
      }
      record_transfer_fee: { Args: { p_transfer_id: string }; Returns: Json }
      redeem_gate_link: {
        Args: {
          p_code_hash: string
          p_device_hash: string
          p_session_hash: string
          p_token_hash: string
        }
        Returns: Json
      }
      refund_reference_for_payment: {
        Args: { p_reference: string }
        Returns: string
      }
      release_due_payouts: { Args: Record<PropertyKey, never>; Returns: Json }
      release_event_payout: { Args: { p_event_id: string }; Returns: Json }
      release_whatsapp_inbox: {
        Args: { p_message_id: string }
        Returns: undefined
      }
      request_cancel_code: { Args: { p_event_id: string }; Returns: Json }
      request_date_change_code: { Args: { p_event_id: string }; Returns: Json }
      resolve_event_report: {
        Args: { p_id: string; p_reason: string; p_status: string }
        Returns: Json
      }
      resolve_share_code: { Args: { p_code: string }; Returns: Json }
      revoke_gate_link: {
        Args: { p_actor: string; p_link_id: string }
        Returns: Json
      }
      save_event_days: {
        Args: {
          p_days: Json
          p_event_id: string
          p_passes: Json
          p_span: string
        }
        Returns: undefined
      }
      save_lineup_and_notes: {
        Args: {
          p_access: string
          p_age: string
          p_artists: Json
          p_doors: string
          p_dress: string
          p_event_id: string
          p_parking: string
          p_reentry: boolean
        }
        Returns: undefined
      }
      save_pack_authorization: {
        Args: { p_reference: string; p_url: string }
        Returns: undefined
      }
      save_payment_authorization: {
        Args: { p_reference: string; p_url: string }
        Returns: undefined
      }
      save_recovery_code: {
        Args: { p_channel: string; p_code_hash: string; p_contact: string }
        Returns: Json
      }
      save_test_recipient: {
        Args: {
          p_account_name: string
          p_account_number: string
          p_bank_code: string
          p_kind: string
          p_network: string
          p_organizer_id: string
          p_recipient_code: string
          p_status: string
        }
        Returns: string
      }
      save_whatsapp_session: {
        Args: {
          p_owner: string
          p_phone: string
          p_state: Json
          p_version: number
        }
        Returns: Json
      }
      seal_rotated_ticket: {
        Args: {
          p_backup_ciphertext: string
          p_backup_hash: string
          p_key_id: string
          p_private_ciphertext: string
          p_public_key: string
          p_token: string
        }
        Returns: Json
      }
      set_account_appearance: { Args: { p_appearance: string }; Returns: Json }
      set_global_payout_pause: {
        Args: { p_paused: boolean; p_reason: string }
        Returns: Json
      }
      set_limit_auto_approve_enabled: {
        Args: { p_enabled: boolean; p_reason: string }
        Returns: Json
      }
      set_payout_release_enabled: {
        Args: { p_enabled: boolean; p_reason: string }
        Returns: Json
      }
      set_reminder_prefs: {
        Args: { p_daily_sales: boolean; p_email: boolean; p_whatsapp: boolean }
        Returns: Json
      }
      set_sales_hold: {
        Args: { p_event_id: string; p_organizer_id: string; p_reason: string }
        Returns: Json
      }
      set_saved_event: {
        Args: { p_event_id: string; p_saved: boolean }
        Returns: Json
      }
      set_ticket_backup_hash: {
        Args: { p_hash: string; p_token: string }
        Returns: Json
      }
      start_pack_payment: {
        Args: {
          p_event_id: string
          p_idempotency_key: string
          p_pack_size: number
        }
        Returns: Json
      }
      submit_contact_message: {
        Args: { p_email: string; p_message: string; p_topic: string }
        Returns: Json
      }
      submit_event_report: {
        Args: {
          p_contact: string
          p_details: string
          p_event_id: string
          p_type: string
        }
        Returns: Json
      }
      submit_feedback: {
        Args: { p_message: string; p_screenshot_path?: string; p_topic: string }
        Returns: Json
      }
      submit_limit_request: {
        Args: { p_asked_pesewas: number; p_event_id: string; p_note: string }
        Returns: Json
      }
      submit_refund_details: {
        Args: {
          p_account_name: string
          p_network: string
          p_phone: string
          p_token: string
        }
        Returns: Json
      }
      sweep_expired_outbox_leases: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      sync_gate_scans: {
        Args: { p_body: Json; p_proof_key?: string; p_session_hash: string }
        Returns: Json
      }
      ticket_refund_state: { Args: { p_reference: string }; Returns: Json }
      ticket_transfer_for_reference: {
        Args: { p_reference: string }
        Returns: Json
      }
      ticket_transfer_readable: { Args: { p_id: string }; Returns: boolean }
      ticket_verify_material: { Args: { p_token: string }; Returns: Json }
      transfer_expected_amount: {
        Args: { p_reference: string }
        Returns: number
      }
      transfer_sent_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          day_pesewas: number
          hour_pesewas: number
        }[]
      }
      transfer_ticket: {
        Args: { p_contact: string; p_ticket_id: string }
        Returns: Json
      }
      unblock_organiser: { Args: { p_organizer_id: string }; Returns: Json }
      unfreeze_payouts: {
        Args: { p_event_id: string; p_organizer_id: string; p_reason: string }
        Returns: Json
      }
      unlock_gate_link: {
        Args: { p_actor: string; p_link_id: string }
        Returns: Json
      }
      whatsapp_catalogue: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      event_status: "draft" | "published" | "cancelled" | "ended"
      inbox_status: "received" | "processing" | "processed" | "failed"
      ledger_account_kind:
        | "buyer_payment_clearing"
        | "organizer_held"
        | "organizer_payable"
        | "organizer_debt_receivable"
        | "refund_reserve"
        | "platform_fee_revenue"
        | "paystack_fee_liability"
        | "refunds_payable"
        | "payouts_paid"
        | "transfer_fee_expense"
      organizer_member_role: "owner" | "cohost"
      outbox_status: "pending" | "leased" | "sent" | "failed" | "dead"
      payout_mode: "hold_transfer" | "split_next_day"
      user_role: "buyer" | "organiser" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      event_status: ["draft", "published", "cancelled", "ended"],
      inbox_status: ["received", "processing", "processed", "failed"],
      ledger_account_kind: [
        "buyer_payment_clearing",
        "organizer_held",
        "organizer_payable",
        "organizer_debt_receivable",
        "refund_reserve",
        "platform_fee_revenue",
        "paystack_fee_liability",
        "refunds_payable",
        "payouts_paid",
        "transfer_fee_expense",
      ],
      organizer_member_role: ["owner", "cohost"],
      outbox_status: ["pending", "leased", "sent", "failed", "dead"],
      payout_mode: ["hold_transfer", "split_next_day"],
      user_role: ["buyer", "organiser", "admin"],
    },
  },
} as const
