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
      activities: {
        Row: {
          actor_id: string | null
          created_at: string
          description: string | null
          id: string
          lead_id: string | null
          meeting_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lead_id?: string | null
          meeting_id?: string | null
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lead_id?: string | null
          meeting_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          commercial_conditions: string | null
          demo_url: string | null
          id: number
          max_discount: number
          register_url: string
          review_video_path: string | null
          review_video_url: string | null
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          commercial_conditions?: string | null
          demo_url?: string | null
          id?: number
          max_discount?: number
          register_url?: string
          review_video_path?: string | null
          review_video_url?: string | null
          vat_rate?: number
        }
        Update: {
          commercial_conditions?: string | null
          demo_url?: string | null
          id?: number
          max_discount?: number
          register_url?: string
          review_video_path?: string | null
          review_video_url?: string | null
          vat_rate?: number
        }
        Relationships: []
      }
      extras: {
        Row: {
          billing_type: string
          description: string | null
          id: string
          is_promo: boolean
          name: string
          price: number | null
          sort: number
          unit: string | null
          validated: boolean
        }
        ComputedFields: never
        Insert: {
          billing_type?: string
          description?: string | null
          id: string
          is_promo?: boolean
          name: string
          price?: number | null
          sort?: number
          unit?: string | null
          validated?: boolean
        }
        Update: {
          billing_type?: string
          description?: string | null
          id?: string
          is_promo?: boolean
          name?: string
          price?: number | null
          sort?: number
          unit?: string | null
          validated?: boolean
        }
        Relationships: []
      }
      lead_objections: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          discovery_question: string
          escalate_to_telmo: boolean
          id: string
          lead_id: string
          lead_response: string
          next_step: string
          next_step_date: string | null
          objection_id: string | null
          profile: string
          real_reason: string
          response_sent: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          created_by?: string | null
          discovery_question?: string
          escalate_to_telmo?: boolean
          id?: string
          lead_id: string
          lead_response?: string
          next_step?: string
          next_step_date?: string | null
          objection_id?: string | null
          profile: string
          real_reason?: string
          response_sent?: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          discovery_question?: string
          escalate_to_telmo?: boolean
          id?: string
          lead_id?: string
          lead_response?: string
          next_step?: string
          next_step_date?: string | null
          objection_id?: string | null
          profile?: string
          real_reason?: string
          response_sent?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_objections_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_objections_objection_id_fkey"
            columns: ["objection_id"]
            isOneToOne: false
            referencedRelation: "objections"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tasks: {
        Row: {
          assigned_to: string | null
          channel: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_at: string | null
          id: string
          lead_id: string
          notes: string | null
          outcome: string | null
          status: string
          step_code: string
          title: string
          track: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          channel: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          outcome?: string | null
          status?: string
          step_code: string
          title: string
          track: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          channel?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string | null
          status?: string
          step_code?: string
          title?: string
          track?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          avg_commission: number | null
          avg_orders: number | null
          avg_ticket: number | null
          biggest_pain: string | null
          business_structure: NonNullable<Json>
          channels: string[]
          contact_name: string | null
          contact_role: string | null
          created_at: string
          cuisine_type: string | null
          discovery_answers: NonNullable<Json>
          discovery_updated_at: string | null
          email: string | null
          id: string
          location: string | null
          logo_url: string | null
          main_goal: string | null
          monthly_revenue: number | null
          needs: string[]
          next_action: string | null
          next_action_date: string | null
          notes: string | null
          num_locations: number | null
          objections: string | null
          owner_id: string
          phone: string | null
          recommended_plan: string | null
          restaurant: string | null
          services: string[]
          social: string | null
          stage_changed_at: string
          status: string
          systems: string | null
          transfer_pct: number | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          avg_commission?: number | null
          avg_orders?: number | null
          avg_ticket?: number | null
          biggest_pain?: string | null
          business_structure?: NonNullable<Json>
          channels?: string[]
          contact_name?: string | null
          contact_role?: string | null
          created_at?: string
          cuisine_type?: string | null
          discovery_answers?: NonNullable<Json>
          discovery_updated_at?: string | null
          email?: string | null
          id?: string
          location?: string | null
          logo_url?: string | null
          main_goal?: string | null
          monthly_revenue?: number | null
          needs?: string[]
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          num_locations?: number | null
          objections?: string | null
          owner_id?: string
          phone?: string | null
          recommended_plan?: string | null
          restaurant?: string | null
          services?: string[]
          social?: string | null
          stage_changed_at?: string
          status?: string
          systems?: string | null
          transfer_pct?: number | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          avg_commission?: number | null
          avg_orders?: number | null
          avg_ticket?: number | null
          biggest_pain?: string | null
          business_structure?: NonNullable<Json>
          channels?: string[]
          contact_name?: string | null
          contact_role?: string | null
          created_at?: string
          cuisine_type?: string | null
          discovery_answers?: NonNullable<Json>
          discovery_updated_at?: string | null
          email?: string | null
          id?: string
          location?: string | null
          logo_url?: string | null
          main_goal?: string | null
          monthly_revenue?: number | null
          needs?: string[]
          next_action?: string | null
          next_action_date?: string | null
          notes?: string | null
          num_locations?: number | null
          objections?: string | null
          owner_id?: string
          phone?: string | null
          recommended_plan?: string | null
          restaurant?: string | null
          services?: string[]
          social?: string | null
          stage_changed_at?: string
          status?: string
          systems?: string | null
          transfer_pct?: number | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      meetings: {
        Row: {
          calc: NonNullable<Json>
          created_at: string
          current_index: number
          id: string
          join_clicked_at: string | null
          lead_id: string
          modules: string[]
          owner_id: string
          plan_reason: string | null
          presentation_mode: string
          public_token: string | null
          selected_plan: string | null
          status: string
          token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calc?: NonNullable<Json>
          created_at?: string
          current_index?: number
          id?: string
          join_clicked_at?: string | null
          lead_id: string
          modules?: string[]
          owner_id?: string
          plan_reason?: string | null
          presentation_mode?: string
          public_token?: string | null
          selected_plan?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          calc?: NonNullable<Json>
          created_at?: string
          current_index?: number
          id?: string
          join_clicked_at?: string | null
          lead_id?: string
          modules?: string[]
          owner_id?: string
          plan_reason?: string | null
          presentation_mode?: string
          public_token?: string | null
          selected_plan?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          active: boolean
          benefits: string[]
          checklist_title: string | null
          compatible_plans: string[]
          description: string | null
          discovery_questions: NonNullable<Json>
          dor: string[] | null
          estimated_seconds: number | null
          highlight: string | null
          id: string
          is_required: boolean | null
          kicker: string | null
          layout: string | null
          links: NonNullable<Json>
          media: NonNullable<Json>
          needs: string[]
          preview_url: string | null
          show_media: boolean | null
          show_without_vat: boolean | null
          solucao: string[] | null
          sort: number
          stats: Json | null
          title: string
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          benefits?: string[]
          checklist_title?: string | null
          compatible_plans?: string[]
          description?: string | null
          discovery_questions?: NonNullable<Json>
          dor?: string[] | null
          estimated_seconds?: number | null
          highlight?: string | null
          id: string
          is_required?: boolean | null
          kicker?: string | null
          layout?: string | null
          links?: NonNullable<Json>
          media?: NonNullable<Json>
          needs?: string[]
          preview_url?: string | null
          show_media?: boolean | null
          show_without_vat?: boolean | null
          solucao?: string[] | null
          sort?: number
          stats?: Json | null
          title: string
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          active?: boolean
          benefits?: string[]
          checklist_title?: string | null
          compatible_plans?: string[]
          description?: string | null
          discovery_questions?: NonNullable<Json>
          dor?: string[] | null
          estimated_seconds?: number | null
          highlight?: string | null
          id?: string
          is_required?: boolean | null
          kicker?: string | null
          layout?: string | null
          links?: NonNullable<Json>
          media?: NonNullable<Json>
          needs?: string[]
          preview_url?: string | null
          show_media?: boolean | null
          show_without_vat?: boolean | null
          solucao?: string[] | null
          sort?: number
          stats?: Json | null
          title?: string
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      objection_rules: {
        Row: {
          content: NonNullable<Json>
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      objections: {
        Row: {
          created_at: string
          discovery_question: string
          id: string
          internal_notes: string
          is_active: boolean
          order_num: number
          profile: string
          short_response: string
          title: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discovery_question?: string
          id?: string
          internal_notes?: string
          is_active?: boolean
          order_num: number
          profile: string
          short_response?: string
          title: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          discovery_question?: string
          id?: string
          internal_notes?: string
          is_active?: boolean
          order_num?: number
          profile?: string
          short_response?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      plans: {
        Row: {
          conditions: string | null
          features: string[]
          id: string
          monthly: number | null
          name: string
          quarterly: number | null
          quarterly_note: string | null
          setup_fee: number | null
          sort: number
          validated: boolean
        }
        ComputedFields: never
        Insert: {
          conditions?: string | null
          features?: string[]
          id: string
          monthly?: number | null
          name: string
          quarterly?: number | null
          quarterly_note?: string | null
          setup_fee?: number | null
          sort?: number
          validated?: boolean
        }
        Update: {
          conditions?: string | null
          features?: string[]
          id?: string
          monthly?: number | null
          name?: string
          quarterly?: number | null
          quarterly_note?: string | null
          setup_fee?: number | null
          sort?: number
          validated?: boolean
        }
        Relationships: []
      }
      presentation_events: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          lead_id: string
          meeting_id: string
          session_id: string
          slide: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          lead_id: string
          meeting_id: string
          session_id: string
          slide?: string | null
          type: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          lead_id?: string
          meeting_id?: string
          session_id?: string
          slide?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "presentation_events_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          calendar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          calendar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          calendar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      proposal_conversations: {
        Row: {
          contact: NonNullable<Json>
          created_at: string
          handoff: boolean
          id: string
          lead_id: string
          manual: boolean
          meeting_id: string
          pending_question: string | null
          qualification: string
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact?: NonNullable<Json>
          created_at?: string
          handoff?: boolean
          id?: string
          lead_id: string
          manual?: boolean
          meeting_id: string
          pending_question?: string | null
          qualification?: string
          session_id: string
          updated_at?: string
        }
        Update: {
          contact?: NonNullable<Json>
          created_at?: string
          handoff?: boolean
          id?: string
          lead_id?: string
          manual?: boolean
          meeting_id?: string
          pending_question?: string | null
          qualification?: string
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_conversations_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_messages: {
        Row: {
          client_message_id: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          client_message_id?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          client_message_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "proposal_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_team_leader_access_owner: {
        Args: { _owner_id: string }
        Returns: boolean
      }
      get_crm_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      get_public_presentation: { Args: { _token: string }; Returns: Json }
      get_public_quote_state: { Args: { _token: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      lead_engagement: {
        Args: { _decision: string[] }
        Returns: {
          decision_seconds: number
          joins: number
          last_at: string
          last_decision_at: string
          lead_id: string
          reactivated_at: string
          sessions: number
          videos: number
        }[]
      }
      list_assignable_consultants: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      log_public_join_click: { Args: { _token: string }; Returns: undefined }
      public_commercial_text: { Args: { _text: string }; Returns: string }
      public_link_state: { Args: { _token: string }; Returns: string }
      reactivate_public_link: {
        Args: { _session: string; _token: string }
        Returns: boolean
      }
      save_public_discovery: {
        Args: { _answers: Json; _structure: Json; _token: string }
        Returns: undefined
      }
      track_presentation_event: {
        Args: {
          _data: Json
          _session: string
          _slide: string
          _token: string
          _type: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "consultor" | "team_leader"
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
      app_role: ["admin", "consultor", "team_leader"],
    },
  },
} as const
