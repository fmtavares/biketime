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

/** Contagem da lista: "1 bike" ou "N bikes". */
export function rotuloQuantidadeBikes(n: number) {
  return `${n} ${n === 1 ? "bike" : "bikes"}`;
}

/** Rótulo do status da bike de venda. */
export function rotuloStatusBike(status: string | null | undefined) {
  return STATUS_BIKE.find((s) => s.value === status)?.label ?? status ?? "—";
}

/** Preço em reais para a lista do parceiro. */
export function fmtPrecoParceiro(n: number | null | undefined) {
  return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export type FiltroListaParceiro = {
  marca: string;
  tamanho: string;
  categoria: string;
  /** Valor escolhido no grupo ou na relação. */
  grupoRelacao: string;
};

/** Filtros zerados: a lista mostra todas as bikes. */
export function filtroListaVazio(): FiltroListaParceiro {
  return { marca: "", tamanho: "", categoria: "", grupoRelacao: "" };
}

export type ClassificacaoParceiro = "recentes" | "marca" | "tamanho" | "categoria" | "grupo";

type BikeFiltravel = {
  marca: string | null;
  modelo: string | null;
  tamanho: string | null;
  categoria: string | null;
  grupo: string | null;
  relacao: string | null;
};

/** Valores distintos e ordenados de um campo, sem vazios. */
export function opcoesDistintas(valores: (string | null | undefined)[]) {
  return [...new Set(valores.map((v) => (v ?? "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" }),
  );
}

/** Opções do filtro que junta grupo e relação. */
export function opcoesGrupoRelacao(bikes: Pick<BikeFiltravel, "grupo" | "relacao">[]) {
  return opcoesDistintas(bikes.flatMap((b) => [b.grupo, b.relacao]));
}

/**
 * A bike entra na lista se cada filtro preenchido bater.
 * Grupo ou relação aceita o valor em qualquer um dos dois campos.
 */
export function passaFiltroParceiro(bike: BikeFiltravel, filtro: FiltroListaParceiro) {
  if (filtro.marca && (bike.marca ?? "").trim() !== filtro.marca) return false;
  if (filtro.tamanho && (bike.tamanho ?? "").trim() !== filtro.tamanho) return false;
  if (filtro.categoria && (bike.categoria ?? "").trim() !== filtro.categoria) return false;
  if (filtro.grupoRelacao) {
    const grupo = (bike.grupo ?? "").trim();
    const relacao = (bike.relacao ?? "").trim();
    if (grupo !== filtro.grupoRelacao && relacao !== filtro.grupoRelacao) return false;
  }
  return true;
}

/**
 * Reordena uma cópia da lista. "recentes" mantém a ordem que veio do banco.
 */
export function classificarBikes<T extends BikeFiltravel>(bikes: T[], ordem: ClassificacaoParceiro): T[] {
  if (ordem === "recentes") return bikes;
  const chave = (b: T) => {
    if (ordem === "marca") return `${b.marca ?? ""} ${b.modelo ?? ""}`;
    if (ordem === "tamanho") return b.tamanho ?? "";
    if (ordem === "categoria") return b.categoria ?? "";
    return `${b.grupo ?? ""} ${b.relacao ?? ""}`;
  };
  return [...bikes].sort((a, b) => {
    const ca = chave(a).trim();
    const cb = chave(b).trim();
    if (!ca && cb) return 1;
    if (ca && !cb) return -1;
    return ca.localeCompare(cb, "pt-BR", { numeric: true, sensitivity: "base" });
  });
}
