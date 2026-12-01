export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      action_checkins: {
        Row: {
          created_at: string;
          id: string;
          note: string | null;
          result: string;
          user_action_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          note?: string | null;
          result: string;
          user_action_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note?: string | null;
          result?: string;
          user_action_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'action_checkins_user_action_id_fkey';
            columns: ['user_action_id'];
            isOneToOne: false;
            referencedRelation: 'user_actions';
            referencedColumns: ['id'];
          },
        ];
      };
      actions: {
        Row: {
          ayah_id: number;
          created_at: string;
          id: number;
          language: string;
          status: string;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_id: number;
          created_at?: string;
          id?: never;
          language: string;
          status?: string;
          text: string;
        };
        Update: {
          ayah_id?: number;
          created_at?: string;
          id?: never;
          language?: string;
          status?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'actions_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      ask_logs: {
        Row: {
          answered: boolean;
          ayah_id: number | null;
          created_at: string;
          id: number;
          question_hash: string;
          question_redacted: string | null;
          refused_reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          answered: boolean;
          ayah_id?: number | null;
          created_at?: string;
          id?: never;
          question_hash: string;
          question_redacted?: string | null;
          refused_reason?: string | null;
        };
        Update: {
          answered?: boolean;
          ayah_id?: number | null;
          created_at?: string;
          id?: never;
          question_hash?: string;
          question_redacted?: string | null;
          refused_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ask_logs_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      assignment_submissions: {
        Row: {
          assignment_id: string;
          id: string;
          session_id: string | null;
          submitted_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          id?: string;
          session_id?: string | null;
          submitted_at?: string;
          user_id?: string;
        };
        Update: {
          assignment_id?: string;
          id?: string;
          session_id?: string | null;
          submitted_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assignment_submissions_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'assignments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'assignment_submissions_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'recitation_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      assignments: {
        Row: {
          ayah_end_id: number;
          ayah_start_id: number;
          circle_id: string;
          created_at: string;
          created_by: string;
          due_at: string | null;
          id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_end_id: number;
          ayah_start_id: number;
          circle_id: string;
          created_at?: string;
          created_by: string;
          due_at?: string | null;
          id?: string;
          title: string;
        };
        Update: {
          ayah_end_id?: number;
          ayah_start_id?: number;
          circle_id?: string;
          created_at?: string;
          created_by?: string;
          due_at?: string | null;
          id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assignments_ayah_end_id_fkey';
            columns: ['ayah_end_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'assignments_ayah_start_id_fkey';
            columns: ['ayah_start_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'assignments_circle_id_fkey';
            columns: ['circle_id'];
            isOneToOne: false;
            referencedRelation: 'circles';
            referencedColumns: ['id'];
          },
        ];
      };
      ayahs: {
        Row: {
          ayah: number;
          hizb: number | null;
          id: number;
          is_mutashabih: boolean;
          juz: number;
          page: number | null;
          revelation_place: string | null;
          surah: number;
          text_imlaei: string | null;
          text_search: string | null;
          text_uthmani: string;
          verse_key: string;
        };
        ComputedFields: never;
        Insert: {
          ayah: number;
          hizb?: number | null;
          id: number;
          is_mutashabih?: boolean;
          juz: number;
          page?: number | null;
          revelation_place?: string | null;
          surah: number;
          text_imlaei?: string | null;
          text_search?: string | null;
          text_uthmani: string;
          verse_key: string;
        };
        Update: {
          ayah?: number;
          hizb?: number | null;
          id?: number;
          is_mutashabih?: boolean;
          juz?: number;
          page?: number | null;
          revelation_place?: string | null;
          surah?: number;
          text_imlaei?: string | null;
          text_search?: string | null;
          text_uthmani?: string;
          verse_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ayahs_surah_fkey';
            columns: ['surah'];
            isOneToOne: false;
            referencedRelation: 'surahs';
            referencedColumns: ['number'];
          },
        ];
      };
      bookmarks: {
        Row: {
          ayah_id: number;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_id: number;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          ayah_id?: number;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'bookmarks_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      circle_members: {
        Row: {
          circle_id: string;
          joined_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          circle_id: string;
          joined_at?: string;
          role?: string;
          user_id: string;
        };
        Update: {
          circle_id?: string;
          joined_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'circle_members_circle_id_fkey';
            columns: ['circle_id'];
            isOneToOne: false;
            referencedRelation: 'circles';
            referencedColumns: ['id'];
          },
        ];
      };
      circle_posts: {
        Row: {
          ayah_id: number | null;
          body: string;
          circle_id: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_id?: number | null;
          body: string;
          circle_id: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          ayah_id?: number | null;
          body?: string;
          circle_id?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'circle_posts_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'circle_posts_circle_id_fkey';
            columns: ['circle_id'];
            isOneToOne: false;
            referencedRelation: 'circles';
            referencedColumns: ['id'];
          },
        ];
      };
      circles: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          invite_code: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          invite_code: string;
          name: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          invite_code?: string;
          name?: string;
        };
        Relationships: [];
      };
      citations: {
        Row: {
          display_ref: string;
          id: number;
          passage_id: number;
          quote_span: string | null;
          reflection_id: number;
          sentence_index: number;
        };
        ComputedFields: never;
        Insert: {
          display_ref: string;
          id?: never;
          passage_id: number;
          quote_span?: string | null;
          reflection_id: number;
          sentence_index: number;
        };
        Update: {
          display_ref?: string;
          id?: never;
          passage_id?: number;
          quote_span?: string | null;
          reflection_id?: number;
          sentence_index?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'citations_passage_id_fkey';
            columns: ['passage_id'];
            isOneToOne: false;
            referencedRelation: 'passages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'citations_reflection_id_fkey';
            columns: ['reflection_id'];
            isOneToOne: false;
            referencedRelation: 'reflections';
            referencedColumns: ['id'];
          },
        ];
      };
      consents: {
        Row: {
          granted_at: string;
          id: string;
          revoked_at: string | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          id?: string;
          revoked_at?: string | null;
          type: string;
          user_id?: string;
        };
        Update: {
          granted_at?: string;
          id?: string;
          revoked_at?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      content_reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: string;
          reflection_id: number | null;
          status: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: string;
          reflection_id?: number | null;
          status?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: string;
          reflection_id?: number | null;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'content_reports_reflection_id_fkey';
            columns: ['reflection_id'];
            isOneToOne: false;
            referencedRelation: 'reflections';
            referencedColumns: ['id'];
          },
        ];
      };
      draft_runs: {
        Row: {
          ayahs_drafted: number;
          ayahs_flagged: number;
          finished_at: string | null;
          id: number;
          model_id: string;
          notes: string | null;
          started_at: string;
          tokens_in: number;
          tokens_out: number;
        };
        ComputedFields: never;
        Insert: {
          ayahs_drafted?: number;
          ayahs_flagged?: number;
          finished_at?: string | null;
          id?: never;
          model_id: string;
          notes?: string | null;
          started_at?: string;
          tokens_in?: number;
          tokens_out?: number;
        };
        Update: {
          ayahs_drafted?: number;
          ayahs_flagged?: number;
          finished_at?: string | null;
          id?: never;
          model_id?: string;
          notes?: string | null;
          started_at?: string;
          tokens_in?: number;
          tokens_out?: number;
        };
        Relationships: [];
      };
      entitlements: {
        Row: {
          entitlement: string;
          expires_at: string | null;
          last_event_id: string | null;
          product_id: string | null;
          store: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          entitlement: string;
          expires_at?: string | null;
          last_event_id?: string | null;
          product_id?: string | null;
          store?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          entitlement?: string;
          expires_at?: string | null;
          last_event_id?: string | null;
          product_id?: string | null;
          store?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      hifz_plans: {
        Row: {
          ayah_end_id: number;
          ayah_start_id: number;
          created_at: string;
          id: string;
          pace_ayahs_per_day: number;
          start_date: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_end_id: number;
          ayah_start_id: number;
          created_at?: string;
          id?: string;
          pace_ayahs_per_day?: number;
          start_date?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          ayah_end_id?: number;
          ayah_start_id?: number;
          created_at?: string;
          id?: string;
          pace_ayahs_per_day?: number;
          start_date?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'hifz_plans_ayah_end_id_fkey';
            columns: ['ayah_end_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hifz_plans_ayah_start_id_fkey';
            columns: ['ayah_start_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      mutashabihat: {
        Row: {
          ayah_id: number;
          id: number;
          note: string | null;
          similar_ayah_id: number;
        };
        ComputedFields: never;
        Insert: {
          ayah_id: number;
          id?: never;
          note?: string | null;
          similar_ayah_id: number;
        };
        Update: {
          ayah_id?: number;
          id?: never;
          note?: string | null;
          similar_ayah_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'mutashabihat_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'mutashabihat_similar_ayah_id_fkey';
            columns: ['similar_ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      notes: {
        Row: {
          audio_path: string | null;
          ayah_id: number | null;
          created_at: string;
          id: string;
          text: string | null;
          transcript: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          audio_path?: string | null;
          ayah_id?: number | null;
          created_at?: string;
          id?: string;
          text?: string | null;
          transcript?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          audio_path?: string | null;
          ayah_id?: number | null;
          created_at?: string;
          id?: string;
          text?: string | null;
          transcript?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notes_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      passages: {
        Row: {
          ayah_end_id: number;
          ayah_start_id: number;
          created_at: string;
          embedding: unknown;
          grading: string | null;
          id: number;
          language: string;
          ref: string | null;
          source_id: number;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_end_id: number;
          ayah_start_id: number;
          created_at?: string;
          embedding?: unknown;
          grading?: string | null;
          id?: never;
          language: string;
          ref?: string | null;
          source_id: number;
          text: string;
        };
        Update: {
          ayah_end_id?: number;
          ayah_start_id?: number;
          created_at?: string;
          embedding?: unknown;
          grading?: string | null;
          id?: never;
          language?: string;
          ref?: string | null;
          source_id?: number;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'passages_ayah_end_id_fkey';
            columns: ['ayah_end_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'passages_ayah_start_id_fkey';
            columns: ['ayah_start_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'passages_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          daily_minutes: number | null;
          deleted_at: string | null;
          display_name: string | null;
          goal: string | null;
          id: string;
          is_minor: boolean;
          kid_mode: boolean;
          locale: string;
          reminder_time: string | null;
          riwayah: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_minutes?: number | null;
          deleted_at?: string | null;
          display_name?: string | null;
          goal?: string | null;
          id: string;
          is_minor?: boolean;
          kid_mode?: boolean;
          locale?: string;
          reminder_time?: string | null;
          riwayah?: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          daily_minutes?: number | null;
          deleted_at?: string | null;
          display_name?: string | null;
          goal?: string | null;
          id?: string;
          is_minor?: boolean;
          kid_mode?: boolean;
          locale?: string;
          reminder_time?: string | null;
          riwayah?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      recitation_mistakes: {
        Row: {
          audio_offset_ms: number | null;
          confidence: number | null;
          expected_text: string | null;
          heard_text: string | null;
          id: number;
          session_id: string;
          type: string;
          word_id: number | null;
        };
        ComputedFields: never;
        Insert: {
          audio_offset_ms?: number | null;
          confidence?: number | null;
          expected_text?: string | null;
          heard_text?: string | null;
          id?: never;
          session_id: string;
          type: string;
          word_id?: number | null;
        };
        Update: {
          audio_offset_ms?: number | null;
          confidence?: number | null;
          expected_text?: string | null;
          heard_text?: string | null;
          id?: never;
          session_id?: string;
          type?: string;
          word_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recitation_mistakes_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'recitation_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recitation_mistakes_word_id_fkey';
            columns: ['word_id'];
            isOneToOne: false;
            referencedRelation: 'words';
            referencedColumns: ['id'];
          },
        ];
      };
      recitation_sessions: {
        Row: {
          accuracy: number | null;
          audio_path: string | null;
          audio_saved: boolean;
          ayah_end_id: number;
          ayah_start_id: number;
          ayah_stats: Json | null;
          ended_at: string | null;
          id: string;
          mode: string;
          model_version: string | null;
          plan_id: string | null;
          srs_applied_at: string | null;
          started_at: string;
          token_expires_at: string | null;
          token_jti: string | null;
          token_used_at: string | null;
          user_id: string;
          words_correct: number | null;
          words_total: number | null;
        };
        ComputedFields: never;
        Insert: {
          accuracy?: number | null;
          audio_path?: string | null;
          audio_saved?: boolean;
          ayah_end_id: number;
          ayah_start_id: number;
          ayah_stats?: Json | null;
          ended_at?: string | null;
          id?: string;
          mode?: string;
          model_version?: string | null;
          plan_id?: string | null;
          srs_applied_at?: string | null;
          started_at?: string;
          token_expires_at?: string | null;
          token_jti?: string | null;
          token_used_at?: string | null;
          user_id?: string;
          words_correct?: number | null;
          words_total?: number | null;
        };
        Update: {
          accuracy?: number | null;
          audio_path?: string | null;
          audio_saved?: boolean;
          ayah_end_id?: number;
          ayah_start_id?: number;
          ayah_stats?: Json | null;
          ended_at?: string | null;
          id?: string;
          mode?: string;
          model_version?: string | null;
          plan_id?: string | null;
          srs_applied_at?: string | null;
          started_at?: string;
          token_expires_at?: string | null;
          token_jti?: string | null;
          token_used_at?: string | null;
          user_id?: string;
          words_correct?: number | null;
          words_total?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recitation_sessions_ayah_end_id_fkey';
            columns: ['ayah_end_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recitation_sessions_ayah_start_id_fkey';
            columns: ['ayah_start_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recitation_sessions_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'hifz_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      reflection_versions: {
        Row: {
          body_json: NonNullable<Json>;
          changed_at: string;
          changed_by: string | null;
          id: number;
          reflection_id: number;
          status: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body_json: NonNullable<Json>;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          reflection_id: number;
          status: string;
          version: number;
        };
        Update: {
          body_json?: NonNullable<Json>;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          reflection_id?: number;
          status?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reflection_versions_reflection_id_fkey';
            columns: ['reflection_id'];
            isOneToOne: false;
            referencedRelation: 'reflections';
            referencedColumns: ['id'];
          },
        ];
      };
      reflections: {
        Row: {
          auto_check: Json | null;
          ayah_id: number;
          body_json: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          id: number;
          is_sample: boolean;
          language: string;
          layer: string;
          model_id: string | null;
          review_comment: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          auto_check?: Json | null;
          ayah_id: number;
          body_json: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: never;
          is_sample?: boolean;
          language: string;
          layer: string;
          model_id?: string | null;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          auto_check?: Json | null;
          ayah_id?: number;
          body_json?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: never;
          is_sample?: boolean;
          language?: string;
          layer?: string;
          model_id?: string | null;
          review_comment?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reflections_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      review_items: {
        Row: {
          due_at: string;
          ease: number;
          id: string;
          interval_days: number;
          last_result: number | null;
          mistake_weight: number;
          repetitions: number;
          unit_id: number;
          unit_type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          due_at?: string;
          ease?: number;
          id?: string;
          interval_days?: number;
          last_result?: number | null;
          mistake_weight?: number;
          repetitions?: number;
          unit_id: number;
          unit_type: string;
          user_id?: string;
        };
        Update: {
          due_at?: string;
          ease?: number;
          id?: string;
          interval_days?: number;
          last_result?: number | null;
          mistake_weight?: number;
          repetitions?: number;
          unit_id?: number;
          unit_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sources: {
        Row: {
          attribution_text: string;
          created_at: string;
          id: number;
          licence_status: string;
          name: string;
          type: string;
          updated_at: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          attribution_text: string;
          created_at?: string;
          id?: never;
          licence_status?: string;
          name: string;
          type: string;
          updated_at?: string;
          url?: string | null;
        };
        Update: {
          attribution_text?: string;
          created_at?: string;
          id?: never;
          licence_status?: string;
          name?: string;
          type?: string;
          updated_at?: string;
          url?: string | null;
        };
        Relationships: [];
      };
      surahs: {
        Row: {
          ayah_count: number;
          bismillah_pre: boolean;
          name_arabic: string;
          name_simple: string;
          name_translated: string;
          number: number;
          revelation_place: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_count: number;
          bismillah_pre?: boolean;
          name_arabic: string;
          name_simple: string;
          name_translated: string;
          number: number;
          revelation_place: string;
        };
        Update: {
          ayah_count?: number;
          bismillah_pre?: boolean;
          name_arabic?: string;
          name_simple?: string;
          name_translated?: string;
          number?: number;
          revelation_place?: string;
        };
        Relationships: [];
      };
      teach_logs: {
        Row: {
          ayah_id: number | null;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_id?: number | null;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          ayah_id?: number | null;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'teach_logs_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      translations: {
        Row: {
          ayah_id: number;
          id: number;
          language: string;
          resource_id: number;
          source_name: string;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_id: number;
          id?: never;
          language: string;
          resource_id: number;
          source_name: string;
          text: string;
        };
        Update: {
          ayah_id?: number;
          id?: never;
          language?: string;
          resource_id?: number;
          source_name?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'translations_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      user_actions: {
        Row: {
          action_id: number;
          committed_at: string;
          id: string;
          reminder_at: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          action_id: number;
          committed_at?: string;
          id?: string;
          reminder_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          action_id?: number;
          committed_at?: string;
          id?: string;
          reminder_at?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_actions_action_id_fkey';
            columns: ['action_id'];
            isOneToOne: false;
            referencedRelation: 'actions';
            referencedColumns: ['id'];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      videos: {
        Row: {
          ayah_end_id: number;
          ayah_start_id: number;
          channel_id: string;
          created_at: string;
          end_sec: number | null;
          id: number;
          permission_status: string;
          start_sec: number;
          title: string;
          youtube_id: string;
        };
        ComputedFields: never;
        Insert: {
          ayah_end_id: number;
          ayah_start_id: number;
          channel_id: string;
          created_at?: string;
          end_sec?: number | null;
          id?: never;
          permission_status?: string;
          start_sec?: number;
          title: string;
          youtube_id: string;
        };
        Update: {
          ayah_end_id?: number;
          ayah_start_id?: number;
          channel_id?: string;
          created_at?: string;
          end_sec?: number | null;
          id?: never;
          permission_status?: string;
          start_sec?: number;
          title?: string;
          youtube_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'videos_ayah_end_id_fkey';
            columns: ['ayah_end_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'videos_ayah_start_id_fkey';
            columns: ['ayah_start_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
      words: {
        Row: {
          audio_url: string | null;
          ayah_id: number;
          id: number;
          position: number;
          text_normalised: string;
          text_uthmani: string;
          translation_en: string | null;
          transliteration: string | null;
        };
        ComputedFields: never;
        Insert: {
          audio_url?: string | null;
          ayah_id: number;
          id: number;
          position: number;
          text_normalised: string;
          text_uthmani: string;
          translation_en?: string | null;
          transliteration?: string | null;
        };
        Update: {
          audio_url?: string | null;
          ayah_id?: number;
          id?: number;
          position?: number;
          text_normalised?: string;
          text_uthmani?: string;
          translation_en?: string | null;
          transliteration?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'words_ayah_id_fkey';
            columns: ['ayah_id'];
            isOneToOne: false;
            referencedRelation: 'ayahs';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_session_to_reviews: { Args: { sid: string }; Returns: number };
      has_consent: { Args: { kind: string; uid: string }; Returns: boolean };
      has_role: { Args: { wanted: string }; Returns: boolean };
      is_circle_member: { Args: { circle: string; wanted_role?: string }; Returns: boolean };
      is_kid: { Args: { uid: string }; Returns: boolean };
      srs_quality: { Args: { correct: number; total: number }; Returns: number };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
