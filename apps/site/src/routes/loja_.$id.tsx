import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bike, MessageCircle, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { chaveBike, useCarrinho } from "@/lib/carrinho";
import { supabase } from "@/integrations/supabase/client";
import { PrecoShowroom } from "@/components/preco-showroom";
import { SeloShowroom } from "@/components/selo-showroom";
import { CompartilharShowroom } from "@/components/compartilhar-showroom";
import {
  whatsappInteresse,
  whatsappEncomendaBike,
  bikeDisponivel,
  rotuloIndisponivelBike,
  precoVitrine,
  etiquetaCondicao,
  tituloCompartilharBike,
  descricaoCompartilharBike,
  textoCompartilharBike,
  urlShowroomBike,
  metaTagsShowroom,
  type LojaBike,
} from "@/lib/loja";

export const Route = createFileRoute("/loja_/$id")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("loja_bikes")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();
    if (error) throw error;
    return { bike: (data as LojaBike | null) ?? null };
  },
  head: ({ loaderData, params }) => {
    const bike = loaderData?.bike;
    if (!bike) {
      return {
        meta: [
          { title: "Bike · Showroom BikeTime" },
          { property: "og:url", content: urlShowroomBike(params.id) },
        ],
      };
    }
    return {
      meta: metaTagsShowroom({
        title: tituloCompartilharBike(bike),
        description: descricaoCompartilharBike(bike),
        url: urlShowroomBike(bike.id),
        image: bike.foto_completa,
      }),
      links: [{ rel: "canonical", href: urlShowroomBike(bike.id) }],
    };
  },
  component: LojaDetalhePage,
});

/**
 * Detalhe de uma bike do showroom + CTA WhatsApp de vendas e compartilhar.
 * Bike vendida não entra no carrinho: o cliente solicita encomenda.
 */
function LojaDetalhePage() {
  const { bike } = Route.useLoaderData();
  const navigate = useNavigate();
  const { adicionar } = useCarrinho();

  if (!bike) {
    return (
      <div className="container-px mx-auto max-w-7xl py-20">
        <Link
          to="/loja"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={14} /> Voltar ao showroom
        </Link>
        <p className="mt-8 text-muted-foreground">Bike não encontrada no showroom.</p>
      </div>
    );
  }

  const nome = tituloCompartilharBike(bike);
  const disponivel = bikeDisponivel(bike);
  const wa = disponivel ? whatsappInteresse(bike) : whatsappEncomendaBike(bike);
  const etiqueta = etiquetaCondicao(bike.condicao);

  return (
    <div className="container-px mx-auto max-w-7xl py-12 md:py-20">
      <Link
        to="/loja"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} /> Showroom
      </Link>

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:items-start">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface/60">
          <div className="relative aspect-[4/3] bg-secondary/40">
            {etiqueta && (
              <span className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground shadow-sm">
                {etiqueta}
              </span>
            )}
            {!disponivel && (
              <SeloShowroom className="absolute left-3 top-3 z-10 uppercase">
                {rotuloIndisponivelBike(bike)}
              </SeloShowroom>
            )}
            {bike.foto_completa ? (
              <img
                src={bike.foto_completa}
                alt={nome}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Bike className="h-16 w-16 opacity-40" />
              </div>
            )}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-primary">
            / Showroom
          </span>
          <h1 className="mt-3 font-display text-4xl font-bold md:text-5xl">{nome}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {[
              bike.ano && String(bike.ano),
              bike.tamanho && `Tamanho ${bike.tamanho}`,
              bike.cor,
              bike.categoria,
              bike.condicao,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>

          <div className="mt-8">
            <PrecoShowroom
              normal={bike.valor_proposto}
              promocional={bike.valor_promocional}
              valorMercado={bike.valor_mercado}
              descontoPixPct={bike.desconto_pix_pct}
              divideCartao={bike.divide_cartao}
              parcelasMax={bike.parcelas_max}
              size="detalhe"
            />
          </div>

          {bike.observacoes_tecnicas && (
            <div className="mt-8 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {bike.observacoes_tecnicas}
            </div>
          )}

          <div className="mt-10 flex flex-wrap items-center gap-3">
            {disponivel ? (
              <button
                type="button"
                onClick={() => {
                  adicionar({
                    chave: chaveBike(bike.id),
                    tipo: "bike",
                    bikeEstoqueId: bike.id,
                    nome,
                    tamanho: bike.tamanho,
                    quantidade: 1,
                    preco: precoVitrine({
                      normal: bike.valor_proposto,
                      promocional: bike.valor_promocional,
                      valorMercado: bike.valor_mercado,
                    }).cartao,
                    foto: bike.foto_completa,
                  });
                  toast.success("Bike adicionada ao carrinho");
                  navigate({ to: "/loja/carrinho" });
                }}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <ShoppingBag size={18} />
                Adicionar ao carrinho
              </button>
            ) : (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <MessageCircle size={18} />
                Solicitar encomenda
              </a>
            )}
            {disponivel && (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-semibold transition hover:bg-secondary"
              >
                <MessageCircle size={18} />
                WhatsApp vendas
              </a>
            )}
            <CompartilharShowroom
              title={`${nome} · Showroom BikeTime`}
              text={textoCompartilharBike(bike)}
              url={urlShowroomBike(bike.id)}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {disponivel
              ? "O pagamento é somente no Pix. A loja confirma a disponibilidade e a retirada."
              : "Esta bike não está disponível para compra imediata. Solicite a encomenda para a loja negociar com você."}
          </p>
        </div>
      </div>
    </div>
  );
}
