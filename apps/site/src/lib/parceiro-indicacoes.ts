export type ItemIndicacao = {
  id: string;
  nome: string;
  tamanho: string | null;
  quantidade: number;
};

export type IndicacaoParceiro = {
  pedido_id: string;
  numero: number;
  status: string;
  desconto: number;
  total: number;
  codigo_cupom: string | null;
  cupom_id: string | null;
  created_at: string;
  cliente_nome: string;
  itens: ItemIndicacao[];
};

export type FiltroIndicacao = {
  cupomId: string;
  de: string;
  ate: string;
};

/** Filtro vazio: todas as vendas do parceiro. */
export function filtroIndicacaoVazio(): FiltroIndicacao {
  return { cupomId: "", de: "", ate: "" };
}

/**
 * Converte o dia escolhido no filtro para o instante em São Paulo.
 * O fim do dia usa o último milissegundo.
 */
export function limiteDiaSp(data: string, fim: boolean) {
  const hora = fim ? "23:59:59.999" : "00:00:00.000";
  return new Date(`${data}T${hora}-03:00`).toISOString();
}

/**
 * A venda entra no recorte quando o cupom e o período batem.
 * Datas vazias não restringem.
 */
export function passaFiltroIndicacao(pedido: IndicacaoParceiro, filtro: FiltroIndicacao) {
  if (filtro.cupomId && pedido.cupom_id !== filtro.cupomId) return false;
  if (filtro.de && pedido.created_at < limiteDiaSp(filtro.de, false)) return false;
  if (filtro.ate && pedido.created_at > limiteDiaSp(filtro.ate, true)) return false;
  return true;
}

/**
 * Soma só os pedidos que não foram cancelados.
 * A lista continua mostrando os cancelados; a soma não.
 */
export function somarIndicacoes(pedidos: IndicacaoParceiro[]) {
  const validos = pedidos.filter((p) => p.status !== "cancelado");
  return {
    quantidade: validos.length,
    total: validos.reduce((s, p) => s + (Number(p.total) || 0), 0),
    desconto: validos.reduce((s, p) => s + (Number(p.desconto) || 0), 0),
    cancelados: pedidos.length - validos.length,
  };
}

/**
 * As vendas mais recentes da listagem principal.
 * A soma continua usando a lista inteira do filtro.
 */
export function cincoUltimas(pedidos: IndicacaoParceiro[], limite = 5) {
  return [...pedidos]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limite);
}

/** Quantos pedidos não cancelados já usaram o cupom. */
export function usosDoCupom(pedidos: IndicacaoParceiro[], cupomId: string) {
  return pedidos.filter((p) => p.cupom_id === cupomId && p.status !== "cancelado").length;
}

/** Texto curto do desconto. Zero significa cupom só de registro. */
export function textoDescontoCupom(tipo: string, valor: number) {
  const n = Number(valor) || 0;
  if (n === 0) return "Sem desconto";
  if (tipo === "percentual") return `${n}%`;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Data do banco (YYYY-MM-DD) em pt-BR. Vazio significa sem prazo. */
export function textoValidadeCupom(valor: string | null) {
  if (!valor) return "Sem prazo";
  const [ano, mes, dia] = valor.slice(0, 10).split("-");
  if (!ano || !mes || !dia) return valor;
  return `${dia}/${mes}/${ano}`;
}
