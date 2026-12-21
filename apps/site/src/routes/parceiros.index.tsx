import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bike } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BlocoRecolhivel } from "@/components/parceiro/BlocoRecolhivel";
import { Button } from "@/components/ui/button";
import { fmtPreco, precoVitrine } from "@/lib/loja";
import {
  classificarBikes,
  filtroListaVazio,
  opcoesDistintas,
  opcoesGrupoRelacao,
  passaFiltroParceiro,
  rotuloQuantidadeBikes,
  rotuloStatusBike,
  type ClassificacaoParceiro,
  type FiltroListaParceiro,
} from "@/lib/parceiro-bike";

export const Route = createFileRoute("/parceiros/")({
  component: ParceiroBikesPage,
});

/**
 * Preço do cartão e, quando houver, o Pix da bike na lista do parceiro.
 */
function PrecoParceiro({
  normal,
  promocional,
  descontoPixPct,
}: {
  normal: number | null;
  promocional: number | null;
  descontoPixPct: number | null;
}) {
  const preco = precoVitrine({ normal, promocional, descontoPixPct });
  return (
    <div className="mt-1 text-sm">
      <p>{fmtPreco(preco.cartao)} no cartão</p>
      {preco.pix != null && <p className="font-semibold text-primary">{fmtPreco(preco.pix)} no Pix</p>}
    </div>
  );
}

/**
 * Lista só as bikes de venda do parceiro logado. O banco já filtra pelo parceiro_id.
 * Marca, tamanho, categoria e grupo ou relação reduzem a lista; a classificação reordena.
 */
function ParceiroBikesPage() {
  const [filtro, setFiltro] = useState<FiltroListaParceiro>(filtroListaVazio);
  const [ordem, setOrdem] = useState<ClassificacaoParceiro>("recentes");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const { data: bikes = [], isLoading } = useQuery({
    queryKey: ["parceiro-bikes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bikes_estoque")
        .select(
          "id, marca, modelo, status, valor_proposto, valor_promocional, desconto_pix_pct, visivel_ecommerce, foto_completa, tamanho, ano, categoria, grupo, relacao",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const marcas = useMemo(() => opcoesDistintas(bikes.map((b) => b.marca)), [bikes]);
  const tamanhos = useMemo(() => opcoesDistintas(bikes.map((b) => b.tamanho)), [bikes]);
  const categorias = useMemo(() => opcoesDistintas(bikes.map((b) => b.categoria)), [bikes]);
  const grupos = useMemo(() => opcoesGrupoRelacao(bikes), [bikes]);
  const filtradas = useMemo(
    () => classificarBikes(bikes.filter((b) => passaFiltroParceiro(b, filtro)), ordem),
    [bikes, filtro, ordem],
  );
  const filtroPreenchido = Object.values(filtro).some((v) => v !== "");
  const filtroAtivo = filtroPreenchido || ordem !== "recentes";

  /** Zera filtros e volta a ordem para as bikes mais recentes. */
  function limpar() {
    setFiltro(filtroListaVazio());
    setOrdem("recentes");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="mb-1 inline-flex rounded-lg border border-primary/50 bg-primary/15 px-3 py-1 font-display text-xl font-bold text-white">
            Minhas bikes
          </h2>
          <p className="text-sm text-muted-foreground">
            {filtroPreenchido
              ? `${filtradas.length} de ${rotuloQuantidadeBikes(bikes.length)}`
              : `${rotuloQuantidadeBikes(bikes.length)} de venda`}
          </p>
        </div>
        <Button asChild>
          <Link to="/parceiros/nova">Nova bike</Link>
        </Button>
      </div>

      {bikes.length > 0 && (
        <BlocoRecolhivel
          titulo="Filtros"
          aberto={filtrosAbertos}
          onToggle={() => setFiltrosAbertos((aberto) => !aberto)}
        >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FiltroSelect
            label="Marca"
            value={filtro.marca}
            opcoes={marcas}
            onChange={(marca) => setFiltro({ ...filtro, marca })}
          />
          <FiltroSelect
            label="Tamanho"
            vazio="Todos"
            value={filtro.tamanho}
            opcoes={tamanhos}
            onChange={(tamanho) => setFiltro({ ...filtro, tamanho })}
          />
          <FiltroSelect
            label="Categoria"
            value={filtro.categoria}
            opcoes={categorias}
            onChange={(categoria) => setFiltro({ ...filtro, categoria })}
          />
          <FiltroSelect
            label="Grupo ou relação"
            vazio="Todos"
            value={filtro.grupoRelacao}
            opcoes={grupos}
            onChange={(grupoRelacao) => setFiltro({ ...filtro, grupoRelacao })}
          />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Classificar</span>
            <select
              value={ordem}
              onChange={(e) => setOrdem(e.target.value as ClassificacaoParceiro)}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="recentes">Mais recentes</option>
              <option value="marca">Marca</option>
              <option value="tamanho">Tamanho</option>
              <option value="categoria">Categoria</option>
              <option value="grupo">Grupo ou relação</option>
            </select>
          </label>
          {filtroAtivo && (
            <div className="flex items-end">
              <Button type="button" variant="outline" onClick={limpar}>
                Limpar
              </Button>
            </div>
          )}
        </div>
        </BlocoRecolhivel>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : bikes.length === 0 ? (
        <div className="rounded-xl border py-12 text-center text-muted-foreground">
          Nenhuma bike cadastrada ainda.
        </div>
      ) : filtradas.length === 0 ? (
        <div className="rounded-xl border py-12 text-center text-muted-foreground">
          Nenhuma bike com esses filtros.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtradas.map((b) => (
            <Link
              key={b.id}
              to="/parceiros/$id"
              params={{ id: b.id }}
              className="flex gap-3 rounded-xl border p-3 hover:bg-secondary/40"
            >
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary">
                {b.foto_completa ? (
                  <img src={b.foto_completa} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Bike className="size-6 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-semibold">
                  {b.marca} {b.modelo}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[b.ano, b.tamanho, b.categoria, b.grupo || b.relacao, rotuloStatusBike(b.status)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <PrecoParceiro
                  normal={b.valor_proposto}
                  promocional={b.valor_promocional}
                  descontoPixPct={b.desconto_pix_pct}
                />
                <p className="text-xs text-muted-foreground">
                  {b.visivel_ecommerce ? "No showroom" : "Fora do showroom"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Select de um filtro da lista. O valor vazio mostra todas as bikes naquele campo.
 */
function FiltroSelect({
  label,
  value,
  opcoes,
  onChange,
  vazio = "Todas",
}: {
  label: string;
  value: string;
  opcoes: string[];
  onChange: (valor: string) => void;
  vazio?: string;
}) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
      >
        <option value="">{vazio}</option>
        {opcoes.map((opcao) => (
          <option key={opcao} value={opcao}>
            {opcao}
          </option>
        ))}
      </select>
    </label>
  );
}
