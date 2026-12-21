import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BlocoRecolhivel } from "@/components/parceiro/BlocoRecolhivel";
import { fmtPreco } from "@/lib/loja";
import {
  cincoUltimas,
  filtroIndicacaoVazio,
  passaFiltroIndicacao,
  somarIndicacoes,
  textoDescontoCupom,
  textoValidadeCupom,
  usosDoCupom,
  type FiltroIndicacao,
  type IndicacaoParceiro,
  type ItemIndicacao,
} from "@/lib/parceiro-indicacoes";

export const Route = createFileRoute("/parceiros/cupons")({
  component: ParceiroCuponsPage,
});

const statusLabel: Record<string, string> = {
  aguardando_loja: "Aguardando a loja",
  confirmado: "Confirmado",
  cancelado: "Cancelado",
};

/**
 * Lê os itens que a função devolve. Aceita o array já parseado ou o JSON em texto.
 */
function itensDaVenda(valor: unknown): ItemIndicacao[] {
  const lista = typeof valor === "string" ? JSON.parse(valor) : valor;
  if (!Array.isArray(lista)) return [];
  return lista.map((item) => ({
    id: String(item.id),
    nome: String(item.nome ?? ""),
    tamanho: item.tamanho == null ? null : String(item.tamanho),
    quantidade: Number(item.quantidade) || 0,
  }));
}

/**
 * Cupons do parceiro e as vendas de cada um.
 * O filtro de cupom e de período só recorta a lista; o uso do cupom é o total.
 */
function ParceiroCuponsPage() {
  const [filtro, setFiltro] = useState<FiltroIndicacao>(filtroIndicacaoVazio);
  const [cuponsAbertos, setCuponsAbertos] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const { data: cupons = [], isLoading: carregandoCupons } = useQuery({
    queryKey: ["parceiro-cupons"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cupons").select("*").order("codigo");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: vendas = [], isLoading: carregandoVendas } = useQuery({
    queryKey: ["parceiro-indicacoes"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("indicacoes_do_parceiro");
      if (error) throw error;
      return (data ?? []).map((row) => ({
        ...row,
        desconto: Number(row.desconto) || 0,
        total: Number(row.total) || 0,
        itens: itensDaVenda(row.itens),
      })) satisfies IndicacaoParceiro[];
    },
  });

  const visiveis = useMemo(
    () => vendas.filter((venda) => passaFiltroIndicacao(venda, filtro)),
    [vendas, filtro],
  );
  const lista = useMemo(() => cincoUltimas(visiveis), [visiveis]);
  const soma = useMemo(() => somarIndicacoes(visiveis), [visiveis]);
  const periodoInvalido = Boolean(filtro.de && filtro.ate && filtro.de > filtro.ate);
  const filtroAtivo = Boolean(filtro.cupomId || filtro.de || filtro.ate);

  /** Zera cupom e o intervalo de datas. */
  function limpar() {
    setFiltro(filtroIndicacaoVazio());
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="mb-1 inline-flex rounded-lg border border-primary/50 bg-primary/15 px-3 py-1 font-display text-xl font-bold text-white">
          Meus cupons
        </h2>
        <p className="text-sm text-muted-foreground">
          Cupons cadastrados pela loja e as vendas de cada um. Pedido cancelado aparece na lista e fica fora da soma.
        </p>
      </header>

      <BlocoRecolhivel
        titulo="Cupons"
        aberto={cuponsAbertos}
        onToggle={() => setCuponsAbertos((aberto) => !aberto)}
      >
      {carregandoCupons ? (
        <p className="text-sm text-muted-foreground">Carregando cupons…</p>
      ) : cupons.length === 0 ? (
        <p className="rounded-xl border py-8 text-center text-sm text-muted-foreground">
          Nenhum cupom cadastrado ainda.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {cupons.map((cupom) => {
            const usos = usosDoCupom(vendas, cupom.id);
            return (
              <article
                key={cupom.id}
                className={`rounded-lg border border-border bg-surface/70 px-3 py-2 ${cupom.ativo ? "" : "opacity-60"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold">{cupom.codigo}</p>
                  <p className="shrink-0 text-sm font-semibold text-primary">
                    {textoDescontoCupom(cupom.tipo, Number(cupom.valor))}
                  </p>
                </div>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  {cupom.ativo ? "Ativo" : "Inativo"}
                  {" · "}
                  {textoValidadeCupom(cupom.valido_ate)}
                  {" · "}
                  {cupom.limite_usos == null ? "Sem limite" : `Limite ${cupom.limite_usos}`}
                  {" · "}
                  {usos === 1 ? "1 uso" : `${usos} usos`}
                </p>
              </article>
            );
          })}
        </div>
      )}
      </BlocoRecolhivel>

      <BlocoRecolhivel
        titulo="Filtros"
        aberto={filtrosAbertos}
        onToggle={() => setFiltrosAbertos((aberto) => !aberto)}
      >
      <div className="grid gap-3 rounded-xl border border-border bg-surface/40 p-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-xs text-muted-foreground">
          Cupom
          <select
            value={filtro.cupomId}
            onChange={(e) => setFiltro({ ...filtro, cupomId: e.target.value })}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm text-foreground"
          >
            <option value="">Todos</option>
            {cupons.map((cupom) => (
              <option key={cupom.id} value={cupom.id}>
                {cupom.codigo}
                {cupom.ativo ? "" : " (inativo)"}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          De
          <input
            type="date"
            value={filtro.de}
            onChange={(e) => setFiltro({ ...filtro, de: e.target.value })}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Até
          <input
            type="date"
            value={filtro.ate}
            onChange={(e) => setFiltro({ ...filtro, ate: e.target.value })}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm text-foreground"
          />
        </label>
        {filtroAtivo && (
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <button type="button" onClick={limpar} className="h-9 rounded-md border px-3 text-sm">
              Limpar filtros
            </button>
          </div>
        )}
      </div>
      {periodoInvalido && (
        <p className="text-sm text-muted-foreground">A data inicial está depois da data final.</p>
      )}
      </BlocoRecolhivel>

      <div className="grid grid-cols-3 gap-2 rounded-xl border border-primary/50 bg-primary/15 px-3 py-3 sm:px-4">
        <Resumo rotulo="Pedidos" valor={String(soma.quantidade)} />
        <Resumo rotulo="Total vendido" valor={fmtPreco(soma.total)} />
        <Resumo rotulo="Desconto" valor={fmtPreco(soma.desconto)} />
      </div>
      {soma.cancelados > 0 && (
        <p className="text-xs text-muted-foreground">
          {soma.cancelados === 1
            ? "1 pedido cancelado fora da soma."
            : `${soma.cancelados} pedidos cancelados fora da soma.`}
        </p>
      )}

      {carregandoVendas ? (
        <p className="text-sm text-muted-foreground">Carregando vendas…</p>
      ) : visiveis.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma venda neste filtro.</p>
      ) : (
        <div className="grid gap-3">
          {visiveis.length > lista.length && (
            <p className="text-xs text-muted-foreground">
              Mostrando as {lista.length} vendas mais recentes de {visiveis.length}.
            </p>
          )}
          {lista.map((venda) => (
            <article
              key={venda.pedido_id}
              className={`rounded-xl border border-border bg-background p-3 ${venda.status === "cancelado" ? "opacity-60" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    #{venda.numero} · {venda.cliente_nome || "Cliente"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(venda.created_at).toLocaleString("pt-BR")}
                    {venda.codigo_cupom ? ` · Cupom ${venda.codigo_cupom}` : " · Sem cupom"}
                    {` · ${statusLabel[venda.status] ?? venda.status}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{fmtPreco(venda.total)}</p>
                  {venda.desconto > 0 && (
                    <p className="text-xs text-muted-foreground">Desconto {fmtPreco(venda.desconto)}</p>
                  )}
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                {venda.itens.map((item) => (
                  <li key={item.id}>
                    {item.nome}
                    {item.tamanho ? ` · ${item.tamanho}` : ""} × {item.quantidade}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/** Um número da faixa de pedidos, total vendido e desconto. */
function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wider text-primary">{rotulo}</p>
      <p className="mt-0.5 truncate text-base font-bold sm:text-lg">{valor}</p>
    </div>
  );
}
