import { fmtPreco, precoVitrine } from "@/lib/loja";

type PrecoShowroomProps = {
  normal?: number | null;
  promocional?: number | null;
  valorMercado?: number | null;
  descontoPixPct?: number | null;
  divideCartao?: boolean | null;
  parcelasMax?: number | null;
  /** Tamanho visual: card (lista) ou detalhe (página). */
  size?: "card" | "detalhe";
};

/**
 * Preço do showroom: normal riscado quando há oferta, preço no cartão,
 * parcelas (1x quando o cadastro não informa) e o Pix em destaque.
 */
export function PrecoShowroom({
  normal,
  promocional,
  valorMercado,
  descontoPixPct,
  divideCartao,
  parcelasMax,
  size = "card",
}: PrecoShowroomProps) {
  const preco = precoVitrine({
    normal,
    promocional,
    valorMercado,
    descontoPixPct,
    divideCartao,
    parcelasMax,
  });

  const destaqueClass =
    size === "detalhe"
      ? "font-display text-3xl font-bold text-primary"
      : "font-display text-lg font-bold text-primary";
  const cartaoClass =
    size === "detalhe" ? "text-base text-muted-foreground" : "text-sm text-muted-foreground";

  const destaque = preco.pix != null ? preco.pix : preco.cartao;
  const rotuloDestaque = preco.pix != null ? "no Pix" : null;
  const linhaCartao =
    preco.valorParcela == null
      ? null
      : preco.parcelas > 1
        ? `${fmtPreco(preco.cartao)} no cartão · ou ${preco.parcelas}x de ${fmtPreco(preco.valorParcela)}`
        : `1x de ${fmtPreco(preco.valorParcela)} no cartão`;

  return (
    <div className={size === "detalhe" ? "space-y-2" : "space-y-1"}>
      {preco.riscado != null && (
        <div className="flex flex-wrap items-center gap-2">
          <span className={size === "detalhe" ? "text-base text-muted-foreground line-through" : "text-sm text-muted-foreground line-through"}>
            {fmtPreco(preco.riscado)}
          </span>
          {preco.descontoPct != null && (
            <span className="inline-flex items-center rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold tracking-wide text-primary-foreground">
              -{preco.descontoPct}% OFF
            </span>
          )}
        </div>
      )}
      {linhaCartao && <p className={cartaoClass}>{linhaCartao}</p>}
      <div className={destaqueClass}>
        {fmtPreco(destaque)}
        {rotuloDestaque && (
          <span className={size === "detalhe" ? "ml-2 text-lg font-semibold" : "ml-1.5 text-sm font-semibold"}>
            {" "}
            {rotuloDestaque}
          </span>
        )}
      </div>
    </div>
  );
}
