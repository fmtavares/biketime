import type { Tables } from "@/integrations/supabase/types";

export type BikeParceiro = Tables<"bikes_estoque">;

export const STATUS_BIKE: { value: BikeParceiro["status"]; label: string }[] = [
  { value: "em_estoque", label: "Em estoque" },
  { value: "reservada", label: "Reservada" },
  { value: "em_montagem", label: "Em montagem" },
  { value: "em_transito", label: "Em trânsito" },
  { value: "consignada", label: "Consignada" },
  { value: "vendida", label: "Vendida" },
];

export const FOTOS_BIKE = [
  { field: "foto_completa", label: "Foto completa" },
  { field: "foto_cambio_frente", label: "Câmbio dianteiro" },
  { field: "foto_cambio_traseiro", label: "Câmbio traseiro" },
  { field: "foto_freio", label: "Freio" },
  { field: "foto_numero_serie", label: "Número de série" },
] as const;

export type FotoBikeCampo = (typeof FOTOS_BIKE)[number]["field"];

/** Rótulo do status da bike de venda. */
export function rotuloStatusBike(status: string | null | undefined) {
  return STATUS_BIKE.find((s) => s.value === status)?.label ?? status ?? "—";
}

/** Preço em reais para a lista do parceiro. */
export function fmtPrecoParceiro(n: number | null | undefined) {
  return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
