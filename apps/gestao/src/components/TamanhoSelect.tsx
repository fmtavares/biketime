import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GradeSlug = "bike_cm" | "bike_road_cm" | "bike_polegada" | "bike_letra" | "livre";

type GradeRow = {
  id: string;
  slug: string;
  nome: string;
  tamanho_grade_itens: { valor: string; ordem: number }[];
};

/** Tamanhos de quadro 46 a 63, usados quando a grade do banco ainda não carregou. */
const TAMANHOS_ROAD_CM = Array.from({ length: 18 }, (_, i) => {
  const valor = String(46 + i);
  return { valor, ordem: (i + 1) * 10 };
});

/** Tamanhos de MTB em polegadas, usados quando a grade do banco ainda não carregou. */
const TAMANHOS_MTB_POLEGADA = ["15", "17", "19", "21", "23"].map((valor, i) => ({
  valor,
  ordem: (i + 1) * 10,
}));

/**
 * Normaliza categoria ou tipo para comparar Road, Speed, Gravel, MTB e Triathlon/Triatlo.
 */
function normalizarCategoria(categoria?: string | null) {
  return String(categoria || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Indica se a bike usa a grade de quadro 46–63.
 * Cobre Road, Speed, Speed/Road, Gravel, Triathlon e Triatlo.
 */
export function usaGradeRoadCm(categoria?: string | null) {
  const n = normalizarCategoria(categoria);
  if (!n) return false;
  return (
    n.includes("road") ||
    n.includes("speed") ||
    n.includes("gravel") ||
    n.includes("triatlo") ||
    n.includes("triathlon")
  );
}

/**
 * Indica se a bike usa a grade em polegadas.
 * Cobre MTB.
 */
export function usaGradeMtbPolegada(categoria?: string | null) {
  const n = normalizarCategoria(categoria);
  return n === "mtb" || n.includes("mtb");
}

/**
 * Indica se o valor salvo é um tamanho de MTB em polegadas.
 */
function ehTamanhoPolegada(valor: string) {
  return TAMANHOS_MTB_POLEGADA.some((item) => item.valor === valor);
}

/**
 * Escolhe a grade padrão em centímetros ou polegadas conforme a categoria.
 */
function gradePadrao(categoria?: string | null): GradeSlug {
  if (usaGradeMtbPolegada(categoria)) return "bike_polegada";
  if (usaGradeRoadCm(categoria)) return "bike_road_cm";
  return "bike_cm";
}

/**
 * Inferência simples do tipo de grade a partir do valor já salvo.
 */
function inferModo(valor: string | null | undefined, categoria?: string | null): GradeSlug {
  const v = (valor ?? "").trim().toUpperCase();
  if (!v) return gradePadrao(categoria);
  if (["P", "M", "G"].includes(v)) return "bike_letra";
  if (ehTamanhoPolegada(v)) return "bike_polegada";
  if (/^\d{2}$/.test(v)) return usaGradeRoadCm(categoria) ? "bike_road_cm" : "bike_cm";
  return "livre";
}

/**
 * Select de tamanho para bikes: cm, polegadas, letra ou texto livre.
 * Road, Speed, Gravel e Triathlon usam quadro de 46 a 63.
 * MTB usa polegadas 15, 17, 19, 21 e 23.
 */
export function TamanhoSelect({
  value,
  onChange,
  disabled,
  id,
  categoria,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  id?: string;
  categoria?: string | null;
}) {
  const [modo, setModo] = useState<GradeSlug>(() => inferModo(value, categoria));
  const gradeCm = usaGradeRoadCm(categoria) ? "bike_road_cm" : "bike_cm";

  const { data: grades = [] } = useQuery({
    queryKey: ["tamanho-grades-bike"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tamanho_grades")
        .select("id, slug, nome, tamanho_grade_itens(valor, ordem)")
        .in("slug", ["bike_cm", "bike_road_cm", "bike_polegada", "bike_letra"])
        .eq("ativo", true)
        .order("ordem");
      if (error) throw error;
      return (data ?? []) as GradeRow[];
    },
  });

  const itens = useMemo(() => {
    const slug = modo === "bike_cm" || modo === "bike_road_cm" ? gradeCm : modo;
    const g = grades.find((x) => x.slug === slug);
    const lista = [...(g?.tamanho_grade_itens ?? [])].sort((a, b) => a.ordem - b.ordem);
    if (lista.length > 0) return lista;
    if (slug === "bike_road_cm") return TAMANHOS_ROAD_CM;
    if (slug === "bike_polegada") return TAMANHOS_MTB_POLEGADA;
    return lista;
  }, [grades, modo, gradeCm]);

  useEffect(() => {
    setModo((atual) => {
      if (atual === "livre" || atual === "bike_letra") return atual;
      if (atual === "bike_polegada" && !usaGradeMtbPolegada(categoria) && value && !ehTamanhoPolegada(value)) {
        return gradeCm;
      }
      if ((atual === "bike_cm" || atual === "bike_road_cm") && usaGradeMtbPolegada(categoria) && !value) {
        return "bike_polegada";
      }
      if (atual === "bike_polegada") return atual;
      return gradeCm;
    });
  }, [gradeCm, categoria, value]);

  useEffect(() => {
    // Se o valor atual não bate com o modo (ex.: usuário trocou tipo), limpa seleção
    if (modo === "livre") return;
    if (!value) return;
    if (itens.length === 0) return;
    const ok = itens.some((i) => i.valor === value);
    if (!ok && inferModo(value, categoria) !== modo) {
      // mantém valor legado até o usuário escolher
    }
  }, [modo, itens, value, categoria]);

  const modoSelect =
    modo === "bike_road_cm" || modo === "bike_cm" ? "bike_cm" : modo;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        <select
          disabled={disabled}
          value={modoSelect}
          onChange={(e) => {
            const next = e.target.value as GradeSlug;
            const modoEfetivo = next === "bike_cm" ? gradeCm : next;
            setModo(modoEfetivo);
            if (modoEfetivo === "livre") return;
            onChange("");
          }}
          className="h-9 rounded-md border bg-background px-2 text-sm"
          aria-label="Tipo de grade de tamanho"
        >
          <option value="bike_cm">Quadro (cm)</option>
          <option value="bike_polegada">Polegadas</option>
          <option value="bike_letra">Letra (P/M/G)</option>
          <option value="livre">Livre</option>
        </select>
        {modo === "livre" ? (
          <Input
            id={id}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Ex.: 51, XL…"
            className="min-w-[8rem] flex-1"
          />
        ) : (
          <select
            id={id}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 min-w-[8rem] flex-1 rounded-md border bg-background px-3 text-sm"
          >
            <option value="">Selecione…</option>
            {itens.map((i) => (
              <option key={i.valor} value={i.valor}>
                {i.valor}
              </option>
            ))}
            {value && !itens.some((i) => i.valor === value) && (
              <option value={value}>{value} (atual)</option>
            )}
          </select>
        )}
      </div>
      <Label className="sr-only">Tamanho</Label>
    </div>
  );
}
