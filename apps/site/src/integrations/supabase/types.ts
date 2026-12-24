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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      past_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          event_date: string
          id: string
          name: string
          photos: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          event_date: string
          id?: string
          name: string
          photos?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          event_date?: string
          id?: string
          name?: string
          photos?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          photo_url: string
          quote: string
          role: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          photo_url?: string
          quote: string
          role?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          photo_url?: string
          quote?: string
          role?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      produto_variantes: {
        Row: {
          id: string
          produto_id: string
          tamanho: string
          sku: string | null
          estoque: number
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          produto_id: string
          tamanho: string
          sku?: string | null
          estoque?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          produto_id?: string
          tamanho?: string
          sku?: string | null
          estoque?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      parceiros: {
        Row: {
          id: string
          nome: string
          ativo: boolean
          created_at: string
          email: string | null
          user_id: string | null
        }
        Insert: {
          id?: string
          nome: string
          ativo?: boolean
          created_at?: string
          email?: string | null
          user_id?: string | null
        }
        Update: {
          id?: string
          nome?: string
          ativo?: boolean
          created_at?: string
          email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      marcas_bikes: {
        Row: { created_at: string; id: string; nome: string }
        Insert: { created_at?: string; id?: string; nome: string }
        Update: { created_at?: string; id?: string; nome?: string }
        Relationships: []
      }
      bike_categorias: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          ordem: number
          slug: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          slug: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      tamanho_grades: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          ordem: number
          slug: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          slug: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      tamanho_grade_itens: {
        Row: { grade_id: string; id: string; ordem: number; valor: string }
        Insert: { grade_id: string; id?: string; ordem?: number; valor: string }
        Update: { grade_id?: string; id?: string; ordem?: number; valor?: string }
        Relationships: [
          {
            foreignKeyName: "tamanho_grade_itens_grade_id_fkey"
            columns: ["grade_id"]
            isOneToOne: false
            referencedRelation: "tamanho_grades"
            referencedColumns: ["id"]
          },
        ]
      }
      bikes_estoque: {
        Row: {
          acessorios: string | null
          ano: number | null
          canote: string | null
          categoria: string | null
          condicao: string | null
          cor: string | null
          created_at: string
          created_by: string | null
          data_entrada: string
          desconto_pix_pct: number
          divide_cartao: boolean
          fornecedor: string | null
          foto_cambio_frente: string | null
          foto_cambio_traseiro: string | null
          foto_completa: string | null
          foto_freio: string | null
          foto_numero_serie: string | null
          fotos: string[] | null
          freios: string | null
          garantia: string | null
          grupo: string | null
          guidao: string | null
          historico_manutencao: string | null
          id: string
          marca: string
          material_quadro: string | null
          medidor_potencia: string | null
          modelo: string
          modelo_grupo: string | null
          numero_serie: string | null
          observacoes_tecnicas: string | null
          parcelas_max: number | null
          parceiro_id: string | null
          pedivela: string | null
          peso: number | null
          pneus: string | null
          quilometragem: number | null
          relacao: string | null
          rodas: string | null
          sku: string | null
          status: Database["public"]["Enums"]["bike_estoque_status"]
          suspensao: string | null
          tamanho: string | null
          updated_at: string
          valor_mercado: number | null
          valor_promocional: number | null
          valor_proposto: number | null
          visivel_ecommerce: boolean
        }
        Insert: {
          acessorios?: string | null
          ano?: number | null
          canote?: string | null
          categoria?: string | null
          condicao?: string | null
          cor?: string | null
          created_at?: string
          created_by?: string | null
          data_entrada?: string
          desconto_pix_pct?: number
          divide_cartao?: boolean
          fornecedor?: string | null
          foto_cambio_frente?: string | null
          foto_cambio_traseiro?: string | null
          foto_completa?: string | null
          foto_freio?: string | null
          foto_numero_serie?: string | null
          fotos?: string[] | null
          freios?: string | null
          garantia?: string | null
          grupo?: string | null
          guidao?: string | null
          historico_manutencao?: string | null
          id?: string
          marca: string
          material_quadro?: string | null
          medidor_potencia?: string | null
          modelo: string
          modelo_grupo?: string | null
          numero_serie?: string | null
          observacoes_tecnicas?: string | null
          parcelas_max?: number | null
          parceiro_id?: string | null
          pedivela?: string | null
          peso?: number | null
          pneus?: string | null
          quilometragem?: number | null
          relacao?: string | null
          rodas?: string | null
          sku?: string | null
          status?: Database["public"]["Enums"]["bike_estoque_status"]
          suspensao?: string | null
          tamanho?: string | null
          updated_at?: string
          valor_mercado?: number | null
          valor_promocional?: number | null
          valor_proposto?: number | null
          visivel_ecommerce?: boolean
        }
        Update: {
          acessorios?: string | null
          ano?: number | null
          canote?: string | null
          categoria?: string | null
          condicao?: string | null
          cor?: string | null
          created_at?: string
          created_by?: string | null
          data_entrada?: string
          desconto_pix_pct?: number
          divide_cartao?: boolean
          fornecedor?: string | null
          foto_cambio_frente?: string | null
          foto_cambio_traseiro?: string | null
          foto_completa?: string | null
          foto_freio?: string | null
          foto_numero_serie?: string | null
          fotos?: string[] | null
          freios?: string | null
          garantia?: string | null
          grupo?: string | null
          guidao?: string | null
          historico_manutencao?: string | null
          id?: string
          marca?: string
          material_quadro?: string | null
          medidor_potencia?: string | null
          modelo?: string
          modelo_grupo?: string | null
          numero_serie?: string | null
          observacoes_tecnicas?: string | null
          parcelas_max?: number | null
          parceiro_id?: string | null
          pedivela?: string | null
          peso?: number | null
          pneus?: string | null
          quilometragem?: number | null
          relacao?: string | null
          rodas?: string | null
          sku?: string | null
          status?: Database["public"]["Enums"]["bike_estoque_status"]
          suspensao?: string | null
          tamanho?: string | null
          updated_at?: string
          valor_mercado?: number | null
          valor_promocional?: number | null
          valor_proposto?: number | null
          visivel_ecommerce?: boolean
        }
        Relationships: []
      }
      cupons: {
        Row: {
          id: string
          codigo: string
          tipo: string
          valor: number
          ativo: boolean
          valido_ate: string | null
          limite_usos: number | null
          parceiro_id: string
          created_at: string
        }
        Insert: {
          id?: string
          codigo: string
          tipo: string
          valor: number
          ativo?: boolean
          valido_ate?: string | null
          limite_usos?: number | null
          parceiro_id: string
          created_at?: string
        }
        Update: {
          id?: string
          codigo?: string
          tipo?: string
          valor?: number
          ativo?: boolean
          valido_ate?: string | null
          limite_usos?: number | null
          parceiro_id?: string
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      loja_bikes: {
        Row: {
          id: string
          marca: string
          modelo: string
          ano: number | null
          tamanho: string | null
          cor: string | null
          categoria: string | null
          condicao: string | null
          valor_mercado: number | null
          valor_proposto: number | null
          foto_completa: string | null
          observacoes_tecnicas: string | null
          valor_promocional: number | null
          divide_cartao: boolean | null
          parcelas_max: number | null
          desconto_pix_pct: number | null
          status: Database["public"]["Enums"]["bike_estoque_status"] | null
        }
        Relationships: []
      }
      loja_produtos: {
        Row: {
          id: string
          nome: string
          marca: string | null
          modelo: string | null
          categoria: string | null
          categoria_slug: string | null
          descricao: string | null
          preco_venda: number | null
          fotos: string[] | null
          observacoes: string | null
          valor_mercado: number | null
          valor_promocional: number | null
          divide_cartao: boolean | null
          parcelas_max: number | null
          desconto_pix_pct: number | null
          estoque_atual: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      indicacoes_do_parceiro: {
        Args: Record<PropertyKey, never>
        Returns: {
          pedido_id: string
          numero: number
          status: string
          desconto: number
          total: number
          codigo_cupom: string | null
          cupom_id: string | null
          created_at: string
          cliente_nome: string
          itens: Json
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "user" | "vendedor" | "tecnico" | "cliente" | "parceiro"
      bike_estoque_status:
        | "em_estoque"
        | "reservada"
        | "vendida"
        | "em_montagem"
        | "em_transito"
        | "consignada"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
