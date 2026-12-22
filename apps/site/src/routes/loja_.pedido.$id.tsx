import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fmtPreco } from "@/lib/loja";
import { pagamentoRecebido, textoPagamentoAsaas } from "@/lib/asaas-status";
import { lerPedido } from "@/lib/loja-pedido.functions";

export const Route = createFileRoute("/loja_/pedido/$id")({
  head: () => ({ meta: [{ title: "Pedido — Showroom BikeTime" }] }),
  component: PedidoPage,
});

type PedidoView = {
  numero: number;
  subtotal: number;
  desconto: number;
  total: number;
  codigo_cupom: string | null;
  asaas_invoice_url: string | null;
  asaas_status: string | null;
  pago_em: string | null;
  asaas_pix_payload: string | null;
  asaas_pix_imagem: string | null;
  asaas_pix_expira: string | null;
};

type ItemView = {
  id: string;
  nome: string;
  tamanho: string | null;
  quantidade: number;
  preco_unitario: number;
};

/**
 * Mostra o pedido e o link de pagamento.
 * Enquanto não chega o aviso do ASAAS, a página consulta de novo.
 */
function PedidoPage() {
  const { id } = Route.useParams();
  const [pedido, setPedido] = useState<PedidoView | null>(null);
  const [itens, setItens] = useState<ItemView[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    /** Busca o pedido do cliente logado. */
    async function carregar() {
      const res = await lerPedido({ data: { id } });
      if (!ativo) return;
      if (!res.ok) {
        setErro(res.error);
        return;
      }
      setPedido(res.pedido);
      setItens(res.itens);
    }
    void carregar();
    const timer = window.setInterval(() => void carregar(), 5000);
    return () => {
      ativo = false;
      window.clearInterval(timer);
    };
  }, [id]);

  if (erro) {
    return <p className="container-px mx-auto max-w-xl py-16 text-muted-foreground">{erro}</p>;
  }
  if (!pedido) {
    return <p className="container-px mx-auto max-w-xl py-16 text-muted-foreground">Carregando…</p>;
  }

  return (
    <div className="container-px mx-auto max-w-xl py-12">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Pedido recebido</p>
      <h1 className="mt-2 font-display text-3xl font-bold">Número {pedido.numero}</h1>
      <Pagamento pedido={pedido} />
      <ul className="mt-8 space-y-2 text-sm">
        {itens.map((i) => (
          <li key={i.id} className="flex justify-between gap-3">
            <span>
              {i.nome}
              {i.tamanho ? ` · ${i.tamanho}` : ""} × {Number(i.quantidade)}
            </span>
            <span>{fmtPreco(Number(i.preco_unitario) * Number(i.quantidade))}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{fmtPreco(Number(pedido.subtotal))}</span>
        </div>
        {Number(pedido.desconto) > 0 && (
          <div className="flex justify-between">
            <span>Desconto{pedido.codigo_cupom ? ` (${pedido.codigo_cupom})` : ""}</span>
            <span>- {fmtPreco(Number(pedido.desconto))}</span>
          </div>
        )}
        <div className="flex justify-between font-bold">
          <span>Total</span>
          <span>{fmtPreco(Number(pedido.total))}</span>
        </div>
      </div>
      <Link to="/minha-conta" className="mt-8 inline-block text-sm font-semibold text-primary">
        Ir para minha conta
      </Link>
    </div>
  );
}

/**
 * QR Code e copia e cola do Pix dentro da página do pedido.
 * Sem esses dados, mantém o link antigo da cobrança.
 */
function Pagamento({ pedido }: { pedido: PedidoView }) {
  const pago = pagamentoRecebido(pedido.asaas_status) || Boolean(pedido.pago_em);
  const texto = textoPagamentoAsaas(pedido.asaas_status, Boolean(pedido.asaas_pix_payload || pedido.asaas_invoice_url));
  if (pago) {
    return <p className="mt-3 text-sm text-muted-foreground">Pagamento recebido. A loja confirma a retirada.</p>;
  }
  if (pedido.asaas_pix_payload && pedido.asaas_pix_imagem) {
    return <PixNaPagina pedido={pedido} texto={texto} />;
  }
  if (pedido.asaas_invoice_url) {
    return (
      <div className="mt-4">
        <a
          href={pedido.asaas_invoice_url}
          className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          Pagar no Pix {fmtPreco(Number(pedido.total))}
        </a>
        <p className="mt-3 text-sm text-muted-foreground">
          {texto}. O pagamento é somente no Pix. A vitrine não muda até a loja confirmar.
        </p>
      </div>
    );
  }
  return (
    <p className="mt-3 text-sm text-muted-foreground">
      A Bike Time confirma a disponibilidade. Este pedido não gerou cobrança.
    </p>
  );
}

/**
 * Mostra o QR Code e o código para copiar, no visual da Bike Time.
 */
function PixNaPagina({ pedido, texto }: { pedido: PedidoView; texto: string | null }) {
  const [copiado, setCopiado] = useState(false);
  const imagem = pedido.asaas_pix_imagem ?? "";
  const src = imagem.startsWith("data:") ? imagem : `data:image/png;base64,${imagem}`;

  /** Copia o código Pix para a área de transferência. */
  async function copiar() {
    await navigator.clipboard.writeText(pedido.asaas_pix_payload ?? "");
    setCopiado(true);
  }

  return (
    <section className="mt-6 rounded-xl border border-border bg-surface/40 p-4">
      <p className="text-sm font-semibold">Pague {fmtPreco(Number(pedido.total))} no Pix</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {texto ?? "Aguardando pagamento"}. Aponte a câmera ou copie o código.
      </p>
      <img src={src} alt="QR Code do Pix" className="mx-auto mt-4 h-56 w-56 rounded-lg bg-white p-3" />
      <label className="mt-4 block text-xs uppercase tracking-wider text-muted-foreground">
        Copia e cola
        <textarea
          readOnly
          value={pedido.asaas_pix_payload ?? ""}
          className="mt-1 h-24 w-full resize-none rounded-md border bg-background p-2 font-mono text-xs normal-case tracking-normal text-foreground"
        />
      </label>
      <button
        type="button"
        onClick={() => void copiar()}
        className="mt-3 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
      >
        {copiado ? "Código copiado" : "Copiar código Pix"}
      </button>
      {pedido.asaas_pix_expira && (
        <p className="mt-2 text-xs text-muted-foreground">Válido até {pedido.asaas_pix_expira}</p>
      )}
    </section>
  );
}
