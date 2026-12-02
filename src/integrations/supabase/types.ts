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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_requests: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          id: string
          target_id: string | null
          target_type: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      deletion_requests: {
        Row: {
          created_at: string
          handled_at: string | null
          id: string
          reason: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          handled_at?: string | null
          id?: string
          reason?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          id?: string
          reason?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
        }
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          author_name: string
          body: string
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        Insert: {
          author_name: string
          body: string
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      homework: {
        Row: {
          created_at: string
          due_at: string
          id: string
          instructions: string
          subject_id: string
          teacher_id: string
          title: string
        }
        Insert: {
          created_at?: string
          due_at: string
          id?: string
          instructions: string
          subject_id: string
          teacher_id: string
          title: string
        }
        Update: {
          created_at?: string
          due_at?: string
          id?: string
          instructions?: string
          subject_id?: string
          teacher_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      private_details: {
        Row: {
          created_at: string
          date_of_birth: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date_of_birth: string
          user_id: string
        }
        Update: {
          created_at?: string
          date_of_birth?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          class_name: string
          created_at: string
          first_name: string
          id: string
          last_name: string
          level: string
          preferred_locale: string
          status: Database["public"]["Enums"]["account_status"]
          subject: string | null
          updated_at: string
        }
        Insert: {
          class_name?: string
          created_at?: string
          first_name: string
          id: string
          last_name: string
          level?: string
          preferred_locale?: string
          status?: Database["public"]["Enums"]["account_status"]
          subject?: string | null
          updated_at?: string
        }
        Update: {
          class_name?: string
          created_at?: string
          first_name?: string
          id?: string
          last_name?: string
          level?: string
          preferred_locale?: string
          status?: Database["public"]["Enums"]["account_status"]
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      registration_attempts: {
        Row: {
          created_at: string
          id: number
          ip_hash: string
        }
        Insert: {
          created_at?: string
          id?: never
          ip_hash: string
        }
        Update: {
          created_at?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      registration_requests: {
        Row: {
          admin_note: string | null
          class_name: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          email: string
          first_name: string
          id: string
          last_name: string
          level: string
          reference: string
          requested_role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["account_status"]
          subject: string | null
          user_id: string
          verification_info: string | null
        }
        Insert: {
          admin_note?: string | null
          class_name: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email: string
          first_name: string
          id?: string
          last_name: string
          level: string
          reference: string
          requested_role: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["account_status"]
          subject?: string | null
          user_id: string
          verification_info?: string | null
        }
        Update: {
          admin_note?: string | null
          class_name?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          level?: string
          reference?: string
          requested_role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["account_status"]
          subject?: string | null
          user_id?: string
          verification_info?: string | null
        }
        Relationships: []
      }
      resources: {
        Row: {
          academic_year: string
          class_name: string | null
          created_at: string
          created_by: string | null
          id: string
          last_checked_at: string | null
          level: string
          license_status: string
          moderation_status: string
          original_language: string
          retrieval_date: string | null
          reviewer_id: string | null
          source_institution: string | null
          source_url: string | null
          subject_id: string | null
          title: string
          verification_status: Database["public"]["Enums"]["verification_status"]
        }
        Insert: {
          academic_year: string
          class_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_checked_at?: string | null
          level?: string
          license_status?: string
          moderation_status?: string
          original_language: string
          retrieval_date?: string | null
          reviewer_id?: string | null
          source_institution?: string | null
          source_url?: string | null
          subject_id?: string | null
          title: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Update: {
          academic_year?: string
          class_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_checked_at?: string | null
          level?: string
          license_status?: string
          moderation_status?: string
          original_language?: string
          retrieval_date?: string | null
          reviewer_id?: string | null
          source_institution?: string | null
          source_url?: string | null
          subject_id?: string | null
          title?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "resources_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          academic_year: string
          ai_enabled: boolean
          ai_pause_reason: string | null
          default_class: string
          default_level: string
          enabled_locales: string[]
          id: number
          moderation_required: boolean
          registration_open: boolean
          rejected_retention_days: number
          site_title: string
          updated_at: string
          upload_max_mb: number
        }
        Insert: {
          academic_year?: string
          ai_enabled?: boolean
          ai_pause_reason?: string | null
          default_class?: string
          default_level?: string
          enabled_locales?: string[]
          id?: number
          moderation_required?: boolean
          registration_open?: boolean
          rejected_retention_days?: number
          site_title?: string
          updated_at?: string
          upload_max_mb?: number
        }
        Update: {
          academic_year?: string
          ai_enabled?: boolean
          ai_pause_reason?: string | null
          default_class?: string
          default_level?: string
          enabled_locales?: string[]
          id?: number
          moderation_required?: boolean
          registration_open?: boolean
          rejected_retention_days?: number
          site_title?: string
          updated_at?: string
          upload_max_mb?: number
        }
        Relationships: []
      }
      study_conversations: {
        Row: {
          messages: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          messages?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          messages?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_groups: {
        Row: {
          created_at: string
          id: string
          invite_code: string
          name: string
          owner_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invite_code?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invite_code?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      subjects: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          level: string
          name_ar: string
          name_en: string
          name_fr: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          level?: string
          name_ar: string
          name_en: string
          name_fr: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          level?: string
          name_ar?: string
          name_en?: string
          name_fr?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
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
      admin_add_resource: {
        Args: {
          _class: string
          _institution: string
          _lang: string
          _level: string
          _license: string
          _retrieval: string
          _subject_id: string
          _title: string
          _url: string
          _year: string
        }
        Returns: undefined
      }
      admin_add_subject: {
        Args: {
          _ar: string
          _code: string
          _en: string
          _fr: string
          _level: string
        }
        Returns: undefined
      }
      admin_decide_request: {
        Args: { _decision: string; _note?: string; _request_id: string }
        Returns: undefined
      }
      admin_handle_deletion: { Args: { _id: string }; Returns: undefined }
      admin_overview: { Args: never; Returns: Json }
      admin_purge_rejected: { Args: never; Returns: number }
      admin_set_resource_status: {
        Args: { _id: string; _status: string }
        Returns: undefined
      }
      admin_set_user_status: {
        Args: { _status: string; _user_id: string }
        Returns: undefined
      }
      admin_study_settings: {
        Args: { _enabled: boolean; _max: number; _title: string }
        Returns: undefined
      }
      admin_toggle_subject: { Args: { _id: string }; Returns: undefined }
      admin_update_settings: {
        Args: {
          _academic_year: string
          _default_class: string
          _enabled_locales: string[]
          _moderation_required: boolean
          _registration_open: boolean
          _retention_days: number
        }
        Returns: undefined
      }
      bootstrap_admin: { Args: { _email: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      is_group_member: { Args: { _group: string }; Returns: boolean }
      manage_study_group: {
        Args: {
          _action: string
          _body?: string
          _code?: string
          _group?: string
          _name?: string
        }
        Returns: string
      }
      require_admin: { Args: never; Returns: undefined }
      reserve_ai_request: { Args: never; Returns: undefined }
      set_my_locale: { Args: { _locale: string }; Returns: undefined }
    }
    Enums: {
      account_status: "pending" | "approved" | "rejected" | "suspended"
      app_role: "student" | "teacher" | "admin"
      verification_status:
        | "discovered"
        | "imported"
        | "needs_review"
        | "verified"
        | "published"
        | "outdated"
        | "unavailable"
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
      account_status: ["pending", "approved", "rejected", "suspended"],
      app_role: ["student", "teacher", "admin"],
      verification_status: [
        "discovered",
        "imported",
        "needs_review",
        "verified",
        "published",
        "outdated",
        "unavailable",
      ],
    },
  },
} as const
