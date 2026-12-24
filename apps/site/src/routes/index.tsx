import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import heroBike from "@/assets/hero-bike.jpg";
import { PrecoShowroom } from "@/components/preco-showroom";
import { SeloShowroom } from "@/components/selo-showroom";
import { supabase } from "@/integrations/supabase/client";
import {
  etiquetaCondicao,
  precoVitrine,
  bikeDisponivel,
  rotuloIndisponivelBike,
  type LojaBike,
} from "@/lib/loja";
import { urlWhatsappOficina } from "@/lib/contato";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BikeTime · Bikes à venda e oficina em São Paulo" },
      {
        name: "description",
        content:
          "Bikes novas, seminovas e usadas revisadas pela oficina BikeTime. Marketplace e manutenção de alta performance na zona oeste de São Paulo.",
      },
      { property: "og:title", content: "BikeTime · Bikes à venda e oficina em São Paulo" },
      {
        property: "og:description",
        content:
          "Vitrine de bikes revisadas e oficina premium na zona oeste de SP. Filtre por categoria, fale no WhatsApp ou agende um serviço.",
      },
      { property: "og:url", content: "https://biketime.com.br/" },
    ],
    links: [{ rel: "canonical", href: "https://biketime.com.br/" }],
  }),
  component: HomePage,
});

/** Quantidade máxima de bikes na página inicial. */
const LIMITE_VITRINE = 6;

type OrdemVitrine = "recentes" | "menor" | "maior";

/**
 * Abre o chat SPRINT quando a home recebe `?sprint=1`.
 */
function abrirSprintSePedido() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("sprint") !== "1") return;
  (window as unknown as { openSprint?: () => void }).openSprint?.();
}

/**
 * Texto sem acento, para busca e comparação.
 */
function normalizar(valor: string | null | undefined) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Lista valores únicos, em ordem alfabética, ignorando vazios.
 */
function opcoesUnicas(valores: Array<string | null | undefined>) {
  return [...new Set(valores.map((v) => String(v || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" }),
  );
}

/**
 * Rótulo da condição para o filtro e para o card.
 */
function rotuloCondicao(condicao: string | null | undefined) {
  const selo = etiquetaCondicao(condicao);
  if (selo) return selo;
  const c = String(condicao || "").trim();
  if (!c) return "";
  return c.charAt(0).toUpperCase() + c.slice(1);
}

/**
 * Preço de cartão usado na ordenação da vitrine.
 */
function precoCartao(bike: LojaBike) {
  return precoVitrine({
    normal: bike.valor_proposto,
    promocional: bike.valor_promocional,
    valorMercado: bike.valor_mercado,
    descontoPixPct: bike.desconto_pix_pct,
    divideCartao: bike.divide_cartao,
    parcelasMax: bike.parcelas_max,
  }).cartao;
}

/**
 * Página inicial: vitrine de bikes e o bloco principal da oficina.
 */
function HomePage() {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [marca, setMarca] = useState("");
  const [tamanho, setTamanho] = useState("");
  const [condicao, setCondicao] = useState("");
  const [ordem, setOrdem] = useState<OrdemVitrine>("recentes");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const { data: bikes = [], isLoading, isError } = useQuery({
    queryKey: ["loja-bikes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loja_bikes")
        .select("*")
        .order("marca")
        .order("modelo");
      if (error) throw error;
      return (data ?? []) as LojaBike[];
    },
  });

  useEffect(() => {
    abrirSprintSePedido();
    const timer = window.setTimeout(abrirSprintSePedido, 80);
    return () => window.clearTimeout(timer);
  }, []);

  const categorias = useMemo(() => opcoesUnicas(bikes.map((b) => b.categoria)), [bikes]);
  const marcas = useMemo(() => opcoesUnicas(bikes.map((b) => b.marca)), [bikes]);
  const tamanhos = useMemo(() => opcoesUnicas(bikes.map((b) => b.tamanho)), [bikes]);
  const condicoes = useMemo(() => opcoesUnicas(bikes.map((b) => b.condicao)), [bikes]);

  const filtrosExtras = [marca, tamanho, condicao].filter(Boolean).length;

  /**
   * Diz se a bike passa pelos filtros atuais.
   */
  function passaFiltro(bike: LojaBike) {
    const termo = normalizar(busca);
    if (termo) {
      const texto = normalizar(`${bike.marca} ${bike.modelo}`);
      if (!texto.includes(termo)) return false;
    }
    if (categoria && bike.categoria !== categoria) return false;
    if (marca && bike.marca !== marca) return false;
    if (tamanho && bike.tamanho !== tamanho) return false;
    if (condicao && bike.condicao !== condicao) return false;
    return true;
  }

  const filtradas = useMemo(() => {
    const lista = bikes.filter(passaFiltro);
    if (ordem === "menor") {
      lista.sort((a, b) => precoCartao(a) - precoCartao(b));
    } else if (ordem === "maior") {
      lista.sort((a, b) => precoCartao(b) - precoCartao(a));
    } else {
      lista.sort((a, b) => (Number(b.ano) || 0) - (Number(a.ano) || 0));
    }
    return lista;
  }, [bikes, busca, categoria, marca, tamanho, condicao, ordem]);

  const visiveis = filtradas.slice(0, LIMITE_VITRINE);

  /**
   * Zera busca e filtros, e volta a ordenação para mais recentes.
   */
  function limparFiltros() {
    setBusca("");
    setCategoria("");
    setMarca("");
    setTamanho("");
    setCondicao("");
    setOrdem("recentes");
  }

  const filtrosAtivos = [
    busca ? { chave: "busca" as const, texto: `Busca: ${busca}` } : null,
    categoria ? { chave: "categoria" as const, texto: categoria } : null,
    marca ? { chave: "marca" as const, texto: marca } : null,
    tamanho ? { chave: "tamanho" as const, texto: `Tam ${tamanho}` } : null,
    condicao ? { chave: "condicao" as const, texto: rotuloCondicao(condicao) } : null,
  ].filter(Boolean) as Array<{
    chave: "busca" | "categoria" | "marca" | "tamanho" | "condicao";
    texto: string;
  }>;

  /**
   * Remove um filtro ativo da vitrine.
   */
  function removerFiltro(chave: (typeof filtrosAtivos)[number]["chave"]) {
    if (chave === "busca") setBusca("");
    if (chave === "categoria") setCategoria("");
    if (chave === "marca") setMarca("");
    if (chave === "tamanho") setTamanho("");
    if (chave === "condicao") setCondicao("");
  }

  return (
    <div>
      <div className="container-px mx-auto max-w-7xl">
        <section className="pt-6 md:pt-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Marketplace BikeTime
          </span>
          <h1 className="mt-2.5 font-display text-[clamp(28px,4vw,40px)] font-bold leading-none">
            Bikes à venda, <span className="text-primary">prontas para pedalar.</span>
          </h1>
          <p className="mt-2 max-w-xl text-[15px] text-muted-foreground">
            Novas, seminovas e usadas, revisadas pela oficina.
          </p>
          <div className="mt-4 max-w-xl">
            <label className="sr-only" htmlFor="busca-home">
              Buscar bike
            </label>
            <input
              id="busca-home"
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar marca ou modelo"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </section>

        <div className="sticky top-16 z-20 mt-4 flex flex-wrap items-center gap-3 border-b border-border bg-background/95 py-2 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 gap-4 overflow-x-auto">
            <button
              type="button"
              onClick={() => setCategoria("")}
              className={`shrink-0 border-b-2 pb-2 text-[13px] font-semibold ${
                categoria === ""
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              Todas
            </button>
            {categorias.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategoria(item)}
                className={`shrink-0 border-b-2 pb-2 text-[13px] font-semibold ${
                  categoria === item
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
            <button
              type="button"
              aria-expanded={filtrosAbertos}
              onClick={() => setFiltrosAbertos((aberto) => !aberto)}
              className={`inline-flex h-[34px] items-center rounded-full border px-3 text-[13px] font-semibold ${
                filtrosAbertos || filtrosExtras
                  ? "border-primary/45 text-primary"
                  : "border-border text-foreground"
              }`}
            >
              Filtros
              {filtrosExtras > 0 && (
                <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground">
                  {filtrosExtras}
                </span>
              )}
            </button>
            <label className="sr-only" htmlFor="ordem-home">
              Ordenar
            </label>
            <select
              id="ordem-home"
              value={ordem}
              onChange={(e) => setOrdem(e.target.value as OrdemVitrine)}
              className="h-[34px] rounded-full border border-border bg-surface px-3 text-[13px] text-muted-foreground"
            >
              <option value="recentes">Mais recentes</option>
              <option value="menor">Menor preço</option>
              <option value="maior">Maior preço</option>
            </select>
          </div>
        </div>

        {filtrosAbertos && (
          <section className="grid grid-cols-1 gap-2.5 py-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end">
            <div>
              <label htmlFor="marca-home" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Marca
              </label>
              <select
                id="marca-home"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className="h-[38px] w-full rounded-xl border border-border bg-surface px-3 text-[13px]"
              >
                <option value="">Todas</option>
                {marcas.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tamanho-home" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Tamanho
              </label>
              <select
                id="tamanho-home"
                value={tamanho}
                onChange={(e) => setTamanho(e.target.value)}
                className="h-[38px] w-full rounded-xl border border-border bg-surface px-3 text-[13px]"
              >
                <option value="">Todos</option>
                {tamanhos.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="condicao-home" className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Condição
              </label>
              <select
                id="condicao-home"
                value={condicao}
                onChange={(e) => setCondicao(e.target.value)}
                className="h-[38px] w-full rounded-xl border border-border bg-surface px-3 text-[13px]"
              >
                <option value="">Todas</option>
                {condicoes.map((item) => (
                  <option key={item} value={item}>
                    {rotuloCondicao(item)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={limparFiltros}
              className="h-[38px] rounded-full border border-border px-4 text-[13px] font-semibold"
            >
              Limpar
            </button>
          </section>
        )}

        {filtrosAtivos.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {filtrosAtivos.map((item) => (
              <button
                key={item.chave}
                type="button"
                onClick={() => removerFiltro(item.chave)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {item.texto} ×
              </button>
            ))}
            <button
              type="button"
              onClick={limparFiltros}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Limpar tudo
            </button>
          </div>
        )}

        <p className="my-3 text-[13px] text-muted-foreground">
          {isLoading
            ? "Carregando bikes…"
            : isError
              ? "Vitrine indisponível"
              : filtradas.length > LIMITE_VITRINE
                ? (
                    <>
                      <strong className="text-foreground">{visiveis.length}</strong> de{" "}
                      <strong className="text-foreground">{filtradas.length}</strong> bikes
                    </>
                  )
                : (
                    <>
                      <strong className="text-foreground">{filtradas.length}</strong> de{" "}
                      <strong className="text-foreground">{bikes.length}</strong> bikes
                    </>
                  )}
        </p>

        <section className="grid grid-cols-1 gap-4 pb-5 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
          {isLoading && (
            <div className="col-span-full rounded-2xl border border-border bg-surface p-7 text-center text-muted-foreground">
              Carregando a vitrine…
            </div>
          )}
          {isError && (
            <div className="col-span-full rounded-2xl border border-red-400/35 bg-surface p-7 text-center text-[#f0c9c9]">
              Não foi possível carregar a vitrine agora. Tente de novo em instantes.
            </div>
          )}
          {!isLoading && !isError && bikes.length === 0 && (
            <div className="col-span-full rounded-2xl border border-border bg-surface p-7 text-center text-muted-foreground">
              Nenhuma bike publicada na vitrine agora.
            </div>
          )}
          {!isLoading && !isError && bikes.length > 0 && filtradas.length === 0 && (
            <div className="col-span-full rounded-2xl border border-border bg-surface p-7 text-center text-muted-foreground">
              Nenhuma bike com esses filtros.
            </div>
          )}
          {visiveis.map((bike) => (
            <BikeHomeCard key={bike.id} bike={bike} />
          ))}
        </section>

        {filtradas.length > LIMITE_VITRINE && (
          <div className="flex justify-center pb-10">
            <Link
              to="/loja"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary/45 px-5 text-sm font-semibold text-primary"
            >
              Ver todas no showroom
            </Link>
          </div>
        )}
      </div>

      <section className="relative isolate mt-2 flex min-h-[72vh] items-center overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <img
            src={heroBike}
            alt="Bicicleta de alta performance"
            className="h-full w-full object-cover opacity-60"
            width={1920}
            height={1080}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/70 to-background" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/20 to-transparent" />
        </div>
        <div className="container-px mx-auto w-full max-w-7xl py-16 md:py-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Oficina premium · Tecnologia esportiva
          </span>
          <h2 className="mt-6 max-w-[14ch] font-display text-5xl font-bold leading-[0.95] md:text-7xl lg:text-8xl">
            Alta performance <br />
            para sua <span className="text-gradient-yellow">bicicleta.</span>
          </h2>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground md:text-xl">
            Oficina especializada, tecnologia e atendimento profissional para quem leva o
            ciclismo a sério.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href={urlWhatsappOficina()}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-all hover:scale-[1.03] hover:shadow-[var(--shadow-glow)]"
            >
              Falar no WhatsApp
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
            </a>
            <button
              type="button"
              onClick={() => (window as unknown as { openSprint?: () => void }).openSprint?.()}
              className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white transition-all hover:scale-[1.03] hover:shadow-[var(--shadow-neon)]"
              style={{ background: "var(--gradient-neon)" }}
            >
              Conversar com SPRINT 🤖
            </button>
            <Link
              to="/servicos"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/40 px-7 py-3.5 text-sm font-semibold text-foreground backdrop-blur-md transition-colors hover:bg-surface"
            >
              Conhecer serviços
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * Card da vitrine da home. O clique abre a bike no showroom.
 */
function BikeHomeCard({ bike }: { bike: LojaBike }) {
  const nome = `${bike.marca || ""} ${bike.modelo || ""}`.trim();
  const selo = etiquetaCondicao(bike.condicao);
  const disponivel = bikeDisponivel(bike);
  const meta = [
    bike.ano,
    bike.tamanho && `Tam ${bike.tamanho}`,
    rotuloCondicao(bike.condicao),
    bike.categoria,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      to="/loja/$id"
      params={{ id: bike.id }}
      className="overflow-hidden rounded-[18px] border border-border bg-surface/70 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-primary/35"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary/40">
        {bike.foto_completa ? (
          <img src={bike.foto_completa} alt={nome} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-[13px] text-muted-foreground">Sem foto</div>
        )}
        {selo && (
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
            {selo}
          </span>
        )}
        {!disponivel && (
          <SeloShowroom className="absolute left-3 top-3 uppercase">
            {rotuloIndisponivelBike(bike)}
          </SeloShowroom>
        )}
      </div>
      <div className="px-4 pb-4 pt-4">
        <h2 className="font-display text-xl font-semibold leading-tight">{nome}</h2>
        <p className="mt-1.5 text-xs text-muted-foreground">{meta}</p>
        <div className="mt-3.5">
          <PrecoShowroom
            normal={bike.valor_proposto}
            promocional={bike.valor_promocional}
            valorMercado={bike.valor_mercado}
            descontoPixPct={bike.desconto_pix_pct}
            divideCartao={bike.divide_cartao}
            parcelasMax={bike.parcelas_max}
          />
        </div>
        {!disponivel && (
          <p className="mt-3 text-xs font-semibold text-primary">Solicitar encomenda</p>
        )}
      </div>
    </Link>
  );
}
