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
 * Link da cobrança ou o aviso de que o pagamento já entrou.
 * Pedido sem valor não abre cobrança.
 */
function Pagamento({ pedido }: { pedido: PedidoView }) {
  const pago = pagamentoRecebido(pedido.asaas_status) || Boolean(pedido.pago_em);
  const texto = textoPagamentoAsaas(pedido.asaas_status, Boolean(pedido.asaas_invoice_url));
  if (pago) {
    return <p className="mt-3 text-sm text-muted-foreground">Pagamento recebido. A loja confirma a retirada.</p>;
  }
  if (pedido.asaas_invoice_url) {
    return (
      <div className="mt-4">
        <a
          href={pedido.asaas_invoice_url}
          className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          Pagar {fmtPreco(Number(pedido.total))}
        </a>
        <p className="mt-3 text-sm text-muted-foreground">
          {texto}. O pagamento abre na página do ASAAS. A vitrine não muda até a loja confirmar.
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
