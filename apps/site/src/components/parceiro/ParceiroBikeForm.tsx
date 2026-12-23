import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STATUS_BIKE, type BikeParceiro } from "@/lib/parceiro-bike";

const COMPONENTES = [
  "grupo",
  "modelo_grupo",
  "relacao",
  "freios",
  "rodas",
  "suspensao",
  "guidao",
  "canote",
  "pedivela",
  "pneus",
  "medidor_potencia",
  "acessorios",
] as const;

/** Rótulos dos componentes, no mesmo padrão da ficha do gestão. */
const ROTULO_COMPONENTE: Record<(typeof COMPONENTES)[number], string> = {
  grupo: "Grupo",
  modelo_grupo: "Modelo do grupo",
  relacao: "Relação",
  freios: "Freios",
  rodas: "Rodas",
  suspensao: "Suspensão",
  guidao: "Guidão",
  canote: "Canote",
  pedivela: "Pedivela",
  pneus: "Pneus",
  medidor_potencia: "Medidor de potência",
  acessorios: "Acessórios",
};

export type BikeParceiroForm = {
  sku: string;
  numero_serie: string;
  status: BikeParceiro["status"];
  data_entrada: string;
  fornecedor: string;
  marca: string;
  modelo: string;
  ano: string;
  categoria: string;
  tamanho: string;
  material_quadro: string;
  peso: string;
  cor: string;
  condicao: string;
  grupo: string;
  modelo_grupo: string;
  relacao: string;
  freios: string;
  rodas: string;
  suspensao: string;
  guidao: string;
  canote: string;
  pedivela: string;
  pneus: string;
  medidor_potencia: string;
  acessorios: string;
  valor_mercado: string;
  valor_proposto: string;
  valor_promocional: string;
  divide_cartao: boolean;
  parcelas_max: string;
  desconto_pix_pct: string;
  observacoes_tecnicas: string;
  visivel_ecommerce: boolean;
};

/** Formulário vazio de uma bike nova do parceiro. */
export function formBikeVazio(): BikeParceiroForm {
  return {
    sku: "",
    numero_serie: "",
    status: "em_estoque",
    data_entrada: new Date().toISOString().slice(0, 10),
    fornecedor: "",
    marca: "",
    modelo: "",
    ano: "",
    categoria: "",
    tamanho: "",
    material_quadro: "",
    peso: "",
    cor: "",
    condicao: "",
    grupo: "",
    modelo_grupo: "",
    relacao: "",
    freios: "",
    rodas: "",
    suspensao: "",
    guidao: "",
    canote: "",
    pedivela: "",
    pneus: "",
    medidor_potencia: "",
    acessorios: "",
    valor_mercado: "",
    valor_proposto: "",
    valor_promocional: "",
    divide_cartao: false,
    parcelas_max: "12",
    desconto_pix_pct: "3",
    observacoes_tecnicas: "",
    visivel_ecommerce: false,
  };
}

/** Preenche o formulário com a ficha já gravada. */
export function formDaBike(bike: BikeParceiro): BikeParceiroForm {
  const base = formBikeVazio();
  return {
    ...base,
    sku: bike.sku ?? "",
    numero_serie: bike.numero_serie ?? "",
    status: bike.status,
    data_entrada: bike.data_entrada,
    fornecedor: bike.fornecedor ?? "",
    marca: bike.marca ?? "",
    modelo: bike.modelo ?? "",
    ano: bike.ano != null ? String(bike.ano) : "",
    categoria: bike.categoria ?? "",
    tamanho: bike.tamanho ?? "",
    material_quadro: bike.material_quadro ?? "",
    peso: bike.peso != null ? String(bike.peso) : "",
    cor: bike.cor ?? "",
    condicao: bike.condicao ?? "",
    grupo: bike.grupo ?? "",
    modelo_grupo: bike.modelo_grupo ?? "",
    relacao: bike.relacao ?? "",
    freios: bike.freios ?? "",
    rodas: bike.rodas ?? "",
    suspensao: bike.suspensao ?? "",
    guidao: bike.guidao ?? "",
    canote: bike.canote ?? "",
    pedivela: bike.pedivela ?? "",
    pneus: bike.pneus ?? "",
    medidor_potencia: bike.medidor_potencia ?? "",
    acessorios: bike.acessorios ?? "",
    valor_mercado: bike.valor_mercado != null ? String(bike.valor_mercado) : "",
    valor_proposto: bike.valor_proposto != null ? String(bike.valor_proposto) : "",
    valor_promocional: bike.valor_promocional != null ? String(bike.valor_promocional) : "",
    divide_cartao: !!bike.divide_cartao,
    parcelas_max: bike.parcelas_max != null ? String(bike.parcelas_max) : "12",
    desconto_pix_pct: bike.desconto_pix_pct != null ? String(bike.desconto_pix_pct) : "3",
    observacoes_tecnicas: bike.observacoes_tecnicas ?? "",
    visivel_ecommerce: !!bike.visivel_ecommerce,
  };
}

/**
 * Monta o payload da ficha. Custos da loja não entram: o banco zera esses campos para o parceiro.
 */
export function payloadDaBike(form: BikeParceiroForm) {
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  return {
    sku: form.sku.trim() || null,
    numero_serie: form.numero_serie.trim() || null,
    status: form.status,
    data_entrada: form.data_entrada,
    fornecedor: form.fornecedor.trim() || null,
    marca: form.marca.trim(),
    modelo: form.modelo.trim(),
    ano: num(form.ano),
    categoria: form.categoria.trim() || null,
    tamanho: form.tamanho.trim() || null,
    material_quadro: form.material_quadro.trim() || null,
    peso: num(form.peso),
    cor: form.cor.trim() || null,
    condicao: form.condicao.trim() || null,
    grupo: form.grupo.trim() || null,
    modelo_grupo: form.modelo_grupo.trim() || null,
    relacao: form.relacao.trim() || null,
    freios: form.freios.trim() || null,
    rodas: form.rodas.trim() || null,
    suspensao: form.suspensao.trim() || null,
    guidao: form.guidao.trim() || null,
    canote: form.canote.trim() || null,
    pedivela: form.pedivela.trim() || null,
    pneus: form.pneus.trim() || null,
    medidor_potencia: form.medidor_potencia.trim() || null,
    acessorios: form.acessorios.trim() || null,
    valor_mercado: num(form.valor_mercado),
    valor_proposto: num(form.valor_proposto),
    valor_promocional: num(form.valor_promocional),
    divide_cartao: form.divide_cartao,
    parcelas_max: form.divide_cartao ? Number(form.parcelas_max) || 12 : null,
    desconto_pix_pct: form.desconto_pix_pct.trim() === "" ? 3 : Number(form.desconto_pix_pct),
    observacoes_tecnicas: form.observacoes_tecnicas.trim() || null,
    visivel_ecommerce: form.visivel_ecommerce,
  };
}

/**
 * Campos técnicos e de venda da bike, no mesmo agrupamento da ficha do gestão.
 */
export function ParceiroBikeForm({
  form,
  onChange,
}: {
  form: BikeParceiroForm;
  onChange: (next: BikeParceiroForm) => void;
}) {
  const set = (k: keyof BikeParceiroForm, v: string | boolean) => onChange({ ...form, [k]: v });

  const { data: marcas = [] } = useQuery({
    queryKey: ["parceiro-marcas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("marcas_bikes").select("nome").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ["parceiro-categorias"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bike_categorias")
        .select("nome")
        .eq("ativo", true)
        .order("ordem");
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identificação</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Campo label="SKU">
            <Input value={form.sku} onChange={(e) => set("sku", e.target.value)} />
          </Campo>
          <Campo label="Nº de série">
            <Input value={form.numero_serie} onChange={(e) => set("numero_serie", e.target.value)} />
          </Campo>
          <Campo label="Status">
            <select
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            >
              {STATUS_BIKE.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Data de entrada">
            <Input type="date" value={form.data_entrada} onChange={(e) => set("data_entrada", e.target.value)} />
          </Campo>
          <Campo label="Fornecedor">
            <Input value={form.fornecedor} onChange={(e) => set("fornecedor", e.target.value)} />
          </Campo>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Técnico</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Campo label="Marca *">
            <Input required list="parceiro-marcas" value={form.marca} onChange={(e) => set("marca", e.target.value)} />
            <datalist id="parceiro-marcas">
              {marcas.map((m) => (
                <option key={m.nome} value={m.nome} />
              ))}
            </datalist>
          </Campo>
          <Campo label="Modelo *">
            <Input required value={form.modelo} onChange={(e) => set("modelo", e.target.value)} />
          </Campo>
          <Campo label="Ano">
            <Input type="number" value={form.ano} onChange={(e) => set("ano", e.target.value)} />
          </Campo>
          <Campo label="Categoria">
            <select
              value={form.categoria}
              onChange={(e) => set("categoria", e.target.value)}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="">—</option>
              {categorias.map((c) => (
                <option key={c.nome} value={c.nome}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Tamanho">
            <TamanhoParceiro
              categoria={form.categoria}
              value={form.tamanho}
              onChange={(v) => set("tamanho", v)}
            />
          </Campo>
          <Campo label="Material do quadro">
            <Input value={form.material_quadro} onChange={(e) => set("material_quadro", e.target.value)} />
          </Campo>
          <Campo label="Peso (kg)">
            <Input type="number" step="0.01" value={form.peso} onChange={(e) => set("peso", e.target.value)} />
          </Campo>
          <Campo label="Cor">
            <Input value={form.cor} onChange={(e) => set("cor", e.target.value)} />
          </Campo>
          <Campo label="Condição">
            <select
              value={form.condicao}
              onChange={(e) => set("condicao", e.target.value)}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="">—</option>
              <option value="nova">Nova</option>
              <option value="seminova">Seminova</option>
              <option value="usada">Usada</option>
            </select>
          </Campo>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Componentes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {COMPONENTES.map((k) => (
            <Campo key={k} label={ROTULO_COMPONENTE[k]}>
              <Input value={form[k]} onChange={(e) => set(k, e.target.value)} />
            </Campo>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Preço</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Campo label="Valor de mercado">
            <Input
              type="number"
              step="0.01"
              value={form.valor_mercado}
              onChange={(e) => set("valor_mercado", e.target.value)}
            />
          </Campo>
          <Campo label="Valor normal">
            <Input
              type="number"
              step="0.01"
              value={form.valor_proposto}
              onChange={(e) => set("valor_proposto", e.target.value)}
            />
          </Campo>
          <Campo label="Valor promocional">
            <Input
              type="number"
              step="0.01"
              value={form.valor_promocional}
              onChange={(e) => set("valor_promocional", e.target.value)}
            />
          </Campo>
          <Campo label="Desconto no Pix %">
            <Input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={form.desconto_pix_pct}
              onChange={(e) => set("desconto_pix_pct", e.target.value)}
            />
          </Campo>
          <div className="flex items-center gap-3 md:col-span-2">
            <input
              id="divide_cartao"
              type="checkbox"
              checked={form.divide_cartao}
              onChange={(e) => set("divide_cartao", e.target.checked)}
              className="size-4 rounded border-input"
            />
            <Label htmlFor="divide_cartao">Divide no cartão</Label>
          </div>
          {form.divide_cartao && (
            <Campo label="Máximo de parcelas">
              <select
                value={form.parcelas_max || "12"}
                onChange={(e) => set("parcelas_max", e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              >
                {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <option key={n} value={n}>
                    {n}x
                  </option>
                ))}
              </select>
            </Campo>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Texto do anúncio</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={5}
            value={form.observacoes_tecnicas}
            onChange={(e) => set("observacoes_tecnicas", e.target.value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center gap-3 pt-6">
          <input
            id="visivel_ecommerce"
            type="checkbox"
            checked={form.visivel_ecommerce}
            onChange={(e) => set("visivel_ecommerce", e.target.checked)}
            className="size-4 rounded border-input"
          />
          <Label htmlFor="visivel_ecommerce">Mostrar no showroom</Label>
        </CardContent>
      </Card>
    </div>
  );
}

/** Campo com rótulo curto, no padrão da ficha de estoque. */
function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

/** Tamanhos de quadro 46 a 63 para Road, Speed, Gravel e Triathlon. */
const TAMANHOS_ROAD_CM = Array.from({ length: 18 }, (_, i) => {
  const valor = String(46 + i);
  return { valor, ordem: (i + 1) * 10 };
});

/** Tamanhos de MTB em polegadas. */
const TAMANHOS_MTB_POLEGADA = ["15", "17", "19", "21", "23"].map((valor, i) => ({
  valor,
  ordem: (i + 1) * 10,
}));

/**
 * Indica se a categoria usa a grade de quadro 46–63.
 */
function usaGradeRoadCm(categoria?: string | null) {
  const n = String(categoria || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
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
 * Indica se a categoria usa a grade em polegadas.
 */
function usaGradeMtbPolegada(categoria?: string | null) {
  const n = String(categoria || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
  return n === "mtb" || n.includes("mtb");
}

/**
 * Indica se o valor salvo é um tamanho de MTB em polegadas.
 */
function ehTamanhoPolegada(valor: string) {
  return TAMANHOS_MTB_POLEGADA.some((item) => item.valor === valor);
}

/**
 * Escolhe a grade padrão conforme a categoria.
 */
function gradePadrao(categoria?: string | null): "bike_cm" | "bike_road_cm" | "bike_polegada" {
  if (usaGradeMtbPolegada(categoria)) return "bike_polegada";
  if (usaGradeRoadCm(categoria)) return "bike_road_cm";
  return "bike_cm";
}

/**
 * Tamanho da bike: grade em cm, polegadas, letra ou texto livre.
 * Road, Speed, Gravel e Triathlon usam quadro de 46 a 63.
 * MTB usa polegadas 15, 17, 19, 21 e 23.
 */
function TamanhoParceiro({
  value,
  onChange,
  categoria,
}: {
  value: string;
  onChange: (v: string) => void;
  categoria?: string | null;
}) {
  const gradeCm = usaGradeRoadCm(categoria) ? "bike_road_cm" : "bike_cm";
  const [modo, setModo] = useState<"bike_cm" | "bike_road_cm" | "bike_polegada" | "bike_letra" | "livre">(
    gradePadrao(categoria),
  );

  const { data: itens = [] } = useQuery({
    queryKey: [
      "parceiro-tamanhos",
      modo === "bike_cm" || modo === "bike_road_cm" ? gradeCm : modo,
    ],
    enabled: modo !== "livre",
    queryFn: async () => {
      const slug = modo === "bike_cm" || modo === "bike_road_cm" ? gradeCm : modo;
      const { data, error } = await supabase
        .from("tamanho_grades")
        .select("id, tamanho_grade_itens(valor, ordem)")
        .eq("slug", slug)
        .eq("ativo", true)
        .maybeSingle();
      if (error) throw error;
      const lista = [...(data?.tamanho_grade_itens ?? [])].sort((a, b) => a.ordem - b.ordem);
      if (lista.length > 0) return lista;
      if (slug === "bike_road_cm") return TAMANHOS_ROAD_CM;
      if (slug === "bike_polegada") return TAMANHOS_MTB_POLEGADA;
      return lista;
    },
  });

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
    const v = value.trim().toUpperCase();
    if (!v) return;
    if (["P", "M", "G"].includes(v)) setModo("bike_letra");
    else if (ehTamanhoPolegada(v)) setModo("bike_polegada");
    else if (/^\d{2}$/.test(v)) setModo(gradeCm);
    else setModo("livre");
  }, [value, gradeCm]);

  return (
    <div className="flex flex-wrap gap-2">
      <select
        value={modo === "bike_road_cm" || modo === "bike_cm" ? "bike_cm" : modo}
        onChange={(e) => {
          const next = e.target.value as "bike_cm" | "bike_polegada" | "bike_letra" | "livre";
          const modoEfetivo = next === "bike_cm" ? gradeCm : next;
          setModo(modoEfetivo);
          if (modoEfetivo !== "livre") onChange("");
        }}
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Tipo de tamanho"
      >
        <option value="bike_cm">Quadro (cm)</option>
        <option value="bike_polegada">Polegadas</option>
        <option value="bike_letra">Letra (P/M/G)</option>
        <option value="livre">Livre</option>
      </select>
      {modo === "livre" ? (
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="min-w-[8rem] flex-1" />
      ) : (
        <select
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
          {value && !itens.some((i) => i.valor === value) && <option value={value}>{value}</option>}
        </select>
      )}
    </div>
  );
}
