import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Bike,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileText,
  Fingerprint,
  Loader2,
  Pencil,
  ShoppingBag,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  listarPasskeys,
  msgErroPasskey,
  registrarPasskey,
  removerPasskey,
  type PasskeyItem,
} from "@/lib/passkey";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { textoPagamentoAsaas } from "@/lib/asaas-status";
import { cn, cpfValido, formatCpf, formatPhoneBr } from "@/lib/utils";

const STATUS_PEDIDO: Record<string, string> = {
  aguardando_loja: "Aguardando a loja",
  confirmado: "Confirmado",
  cancelado: "Cancelado",
};

/**
 * Cor da etiqueta de status em Minhas compras.
 * Aguardando fica amarelo, confirmado verde e cancelado vermelho.
 */
function corStatusPedido(status: string) {
  if (status === "cancelado") return "bg-red-500/20 text-red-400";
  if (status === "confirmado") return "bg-emerald-500/20 text-emerald-400";
  if (status === "aguardando_loja") return "bg-yellow-500/20 text-yellow-300";
  return "bg-secondary text-muted-foreground";
}

const STATUS_OS: Record<string, string> = {
  fila: "Fila de entrada",
  avaliacao: "Avaliação",
  aguardando_aprovacao: "Aguardando aprovação",
  em_execucao: "Em execução",
  com_problemas: "Com problemas",
  finalizada: "Finalizada",
  entregue: "Entregue",
  pago: "Pago",
};

export const Route = createFileRoute("/minha-conta")({
  head: () => ({
    meta: [
      { title: "Minha conta — BikeTime" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: MinhaContaPage,
});

type ClienteCadastro = {
  id: string;
  nome: string;
  email: string | null;
  whatsapp: string | null;
  telefone_secundario: string | null;
  cpf: string | null;
  data_nascimento: string | null;
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  apto: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  instagram: string | null;
};

/** Campos que o cliente pode editar no portal. E-mail nunca. CPF só se ainda estiver vazio. */
type FormEditavel = {
  nome: string;
  whatsapp: string;
  telefone_secundario: string;
  cpf: string;
  data_nascimento: string;
  cep: string;
  endereco: string;
  numero: string;
  apto: string;
  bairro: string;
  cidade: string;
  estado: string;
  instagram: string;
};

type PainelAtivo = "dados" | "bikes" | "os" | "compras";

type ItemPedidoCompra = {
  id: string;
  nome: string;
  tamanho: string | null;
  quantidade: number;
  preco_unitario: number;
};

/** Pedido do showroom visível para o próprio cliente. */
type PedidoCompra = {
  id: string;
  numero: number;
  status: string;
  subtotal: number;
  desconto: number;
  total: number;
  codigo_cupom: string | null;
  created_at: string;
  asaas_invoice_url: string | null;
  asaas_status: string | null;
  pedido_itens: ItemPedidoCompra[] | null;
};

type BikeCliente = {
  id: string;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  cor: string | null;
  tamanho: string | null;
  tipo: string | null;
  grupo: string | null;
  rodas: string | null;
  numero_serie: string | null;
  data_compra: string | null;
  onde_comprou: string | null;
  bike_atual: boolean | null;
  status: string | null;
};

type OsCliente = {
  id: string;
  numero: string;
  status: string;
  data_entrada: string | null;
  data_prevista: string | null;
  data_aprovacao: string | null;
  data_conclusao: string | null;
  data_entrega: string | null;
  data_pagamento: string | null;
  proxima_revisao: string | null;
  problema_relatado: string | null;
  servicos_executados: string | null;
  pecas_utilizadas: string | null;
  observacao_conclusao: string | null;
  aprovado: boolean | null;
  forma_pagamento: string | null;
  valor_mao_obra: number | null;
  valor_pecas: number | null;
  valor_aprovado: number | null;
  /** Status da NFS-e na Focus (ex.: autorizado). */
  nfse_status: string | null;
  nfse_numero: string | null;
  /** URL do PDF da nota para o cliente abrir/baixar. */
  nfse_url_pdf: string | null;
  created_at: string;
  bike_id: string | null;
  bikes: { marca: string | null; modelo: string | null } | null;
};

const ESTADOS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

/**
 * Formata data ISO/YYYY-MM-DD para exibição em pt-BR.
 */
function fmtData(v: string | null | undefined) {
  if (!v) return null;
  const d = v.includes("T") ? new Date(v) : new Date(v + "T12:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR");
}

/**
 * Formata valor em reais.
 */
function fmtMoeda(v: number | null | undefined) {
  if (v == null || Number.isNaN(Number(v))) return null;
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Garante URL absoluta do PDF da NFS-e (Focus às vezes devolve caminho relativo).
 */
function urlPdfNfse(path: string | null | undefined) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `https://focusnfe.com.br${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * Indica se a OS tem NFS-e autorizada com PDF disponível para o cliente.
 */
function temNotaDisponivel(os: Pick<OsCliente, "nfse_status" | "nfse_url_pdf">) {
  return os.nfse_status === "autorizado" && !!urlPdfNfse(os.nfse_url_pdf);
}

/**
 * Monta o formulário editável a partir do cadastro carregado.
 */
function formFromCliente(c: ClienteCadastro): FormEditavel {
  return {
    nome: c.nome ?? "",
    whatsapp: formatPhoneBr(c.whatsapp ?? ""),
    telefone_secundario: formatPhoneBr(c.telefone_secundario ?? ""),
    cpf: formatCpf(c.cpf ?? ""),
    data_nascimento: c.data_nascimento ?? "",
    cep: c.cep ?? "",
    endereco: c.endereco ?? "",
    numero: c.numero ?? "",
    apto: c.apto ?? "",
    bairro: c.bairro ?? "",
    cidade: c.cidade ?? "",
    estado: c.estado ?? "",
    instagram: c.instagram ?? "",
  };
}

/**
 * Lê as compras do showroom deste cliente, da mais recente para a mais antiga.
 * A política do banco só devolve pedido de quem está logado.
 */
async function listarPedidosDoCliente(clienteId: string): Promise<PedidoCompra[]> {
  const { data, error } = await (supabase as any)
    .from("pedidos")
    .select(
      "id, numero, status, subtotal, desconto, total, codigo_cupom, created_at, asaas_invoice_url, asaas_status, pedido_itens(id, nome, tamanho, quantidade, preco_unitario)",
    )
    .eq("cliente_id", clienteId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as PedidoCompra[];
}

/**
 * Área logada do cliente — mesma diagramação de espaço das demais páginas do site.
 */
function MinhaContaPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [cliente, setCliente] = useState<ClienteCadastro | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [painel, setPainel] = useState<PainelAtivo>("dados");
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<FormEditavel | null>(null);
  const [saving, setSaving] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [bikes, setBikes] = useState<BikeCliente[]>([]);
  const [ordens, setOrdens] = useState<OsCliente[]>([]);
  const [pedidos, setPedidos] = useState<PedidoCompra[]>([]);
  const [erroPedidos, setErroPedidos] = useState<string | null>(null);
  const [loadingListas, setLoadingListas] = useState(false);
  const [osDetalhe, setOsDetalhe] = useState<OsCliente | null>(null);
  const [bikeDetalhe, setBikeDetalhe] = useState<BikeCliente | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loadingPasskeys, setLoadingPasskeys] = useState(false);
  const [busyPasskey, setBusyPasskey] = useState(false);

  /** Recarrega a lista de biometrias (passkeys) do usuário logado. */
  async function carregarPasskeys() {
    setLoadingPasskeys(true);
    const { data, error } = await listarPasskeys();
    setLoadingPasskeys(false);
    if (error) {
      // Projeto ainda sem Passkeys no Dashboard — não bloqueia a conta
      setPasskeys([]);
      return;
    }
    setPasskeys(data);
  }

  /** Cadastra Face ID / biometria do dispositivo atual. */
  async function ativarBiometria() {
    setBusyPasskey(true);
    try {
      const { error } = await registrarPasskey();
      if (error) {
        toast.error(msgErroPasskey(error));
        return;
      }
      toast.success("Biometria ativada neste aparelho");
      await carregarPasskeys();
    } catch (err) {
      toast.error(msgErroPasskey(err as { message?: string }));
    } finally {
      setBusyPasskey(false);
    }
  }

  /** Remove uma passkey cadastrada. */
  async function excluirBiometria(id: string) {
    setBusyPasskey(true);
    try {
      const { error } = await removerPasskey(id);
      if (error) {
        toast.error(msgErroPasskey(error));
        return;
      }
      toast.success("Biometria removida");
      await carregarPasskeys();
    } finally {
      setBusyPasskey(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function carregar() {
      setLoading(true);
      setErro(null);
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user?.id;
      if (!uid) {
        if (!cancelled) navigate({ to: "/login" });
        return;
      }

      const { data, error } = await (supabase as any)
        .from("clientes")
        .select(
          "id, nome, email, whatsapp, telefone_secundario, cpf, data_nascimento, cep, endereco, numero, apto, bairro, cidade, estado, instagram",
        )
        .eq("user_id", uid)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        await supabase.auth.signOut();
        setErro("Cadastro não encontrado. Fale com a Bike Time.");
        setCliente(null);
        setLoading(false);
        return;
      }

      const c = data as ClienteCadastro;
      setCliente(c);
      setForm(formFromCliente(c));
      setLoading(false);
      void carregarPasskeys();

      // Bikes, OS e compras do showroom do próprio cliente
      setLoadingListas(true);
      setErroPedidos(null);
      const [bikesRes, osRes, pedidosRes] = await Promise.all([
        (supabase as any)
          .from("bikes")
          .select(
            "id, marca, modelo, ano, cor, tamanho, tipo, grupo, rodas, numero_serie, data_compra, onde_comprou, bike_atual, status",
          )
          .eq("cliente_id", c.id)
          .order("created_at", { ascending: false }),
        (supabase as any)
          .from("ordens_servico")
          .select(
            "id, numero, status, data_entrada, data_prevista, data_aprovacao, data_conclusao, data_entrega, data_pagamento, proxima_revisao, problema_relatado, servicos_executados, pecas_utilizadas, observacao_conclusao, aprovado, forma_pagamento, valor_mao_obra, valor_pecas, valor_aprovado, nfse_status, nfse_numero, nfse_url_pdf, created_at, bike_id, bikes(marca, modelo)",
          )
          .eq("cliente_id", c.id)
          .order("created_at", { ascending: false }),
        listarPedidosDoCliente(c.id).then(
          (lista) => ({ data: lista, error: null as string | null }),
          (err: { message?: string }) => ({
            data: [] as PedidoCompra[],
            error: err?.message || "Não foi possível carregar as compras.",
          }),
        ),
      ]);
      if (cancelled) return;
      setBikes((bikesRes.data as BikeCliente[]) ?? []);
      setOrdens((osRes.data as OsCliente[]) ?? []);
      setPedidos(pedidosRes.data);
      setErroPedidos(pedidosRes.error);
      setLoadingListas(false);
    }

    carregar();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const set = (k: keyof FormEditavel, v: string) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  /**
   * Busca endereço pelo CEP (ViaCEP).
   */
  async function buscarCep(raw: string) {
    const cep = (raw || "").replace(/\D/g, "");
    if (cep.length !== 8) return;
    setBuscandoCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data?.erro) {
        toast.error("CEP não encontrado");
        return;
      }
      setForm((f) =>
        f
          ? {
              ...f,
              endereco: data.logradouro ?? f.endereco,
              bairro: data.bairro ?? f.bairro,
              cidade: data.localidade ?? f.cidade,
              estado: data.uf ?? f.estado,
            }
          : f,
      );
    } catch {
      toast.error("Erro ao buscar CEP");
    } finally {
      setBuscandoCep(false);
    }
  }

  /**
   * Salva contato e endereço. E-mail não entra.
   * CPF só é enviado quando o cadastro ainda não tem um, e precisa ser válido.
   */
  async function salvarDados() {
    if (!cliente || !form) return;
    if (!form.nome.trim()) {
      toast.error("Nome é obrigatório");
      return;
    }
    const cpfAindaVazio = !cliente.cpf?.replace(/\D/g, "");
    const cpfDigitado = form.cpf.replace(/\D/g, "");
    if (cpfAindaVazio && cpfDigitado && !cpfValido(form.cpf)) {
      toast.error("Informe um CPF válido.");
      return;
    }
    setSaving(true);
    const payload = {
      nome: form.nome.trim(),
      whatsapp: form.whatsapp.trim() || null,
      telefone_secundario: form.telefone_secundario.trim() || null,
      ...(cpfAindaVazio && cpfDigitado ? { cpf: cpfDigitado } : {}),
      data_nascimento: form.data_nascimento || null,
      cep: form.cep.trim() || null,
      endereco: form.endereco.trim() || null,
      numero: form.numero.trim() || null,
      apto: form.apto.trim() || null,
      bairro: form.bairro.trim() || null,
      cidade: form.cidade.trim() || null,
      estado: form.estado.trim() || null,
      instagram: form.instagram.trim() || null,
    };
    const { data, error } = await (supabase as any)
      .from("clientes")
      .update(payload)
      .eq("id", cliente.id)
      .select(
        "id, nome, email, whatsapp, telefone_secundario, cpf, data_nascimento, cep, endereco, numero, apto, bairro, cidade, estado, instagram",
      )
      .single();
    setSaving(false);
    if (error) {
      toast.error(error.message || "Não foi possível salvar");
      return;
    }
    const atualizado = data as ClienteCadastro;
    setCliente(atualizado);
    setForm(formFromCliente(atualizado));
    setEditando(false);
    toast.success("Dados atualizados");
  }

  const cancelarEdicao = () => {
    if (cliente) setForm(formFromCliente(cliente));
    setEditando(false);
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (erro || !cliente || !form) {
    return (
      <div className="container-px mx-auto max-w-7xl py-20 text-center md:py-28">
        <p className="text-muted-foreground">{erro ?? "Sessão inválida."}</p>
        <Button asChild className="mt-6">
          <Link to="/login">Ir para login</Link>
        </Button>
      </div>
    );
  }

  const primeiroNome = cliente.nome.split(" ")[0];
  const enderecoResumo = [
    cliente.endereco,
    cliente.numero,
    cliente.apto,
    cliente.bairro,
    cliente.cidade && cliente.estado ? `${cliente.cidade}/${cliente.estado}` : cliente.cidade,
    cliente.cep,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="portal-shell">
      <section className="container-px mx-auto max-w-7xl py-20 md:py-28">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-primary">
            / Minha conta
          </span>
          <h1 className="mt-3 font-display text-5xl font-bold md:text-6xl">
            Olá, <span className="text-gradient-yellow">{primeiroNome}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Acompanhe seus dados, bikes, ordens de serviço e compras do showroom.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <CardMenu
            ativo={painel === "dados"}
            onClick={() => setPainel("dados")}
            icon={UserRound}
            titulo="Meus Dados"
            descricao="Cadastro e contato"
            badge="Ativo"
          />
          <CardMenu
            ativo={painel === "bikes"}
            onClick={() => setPainel("bikes")}
            icon={Bike}
            titulo="Minhas Bikes"
            descricao={
              loadingListas
                ? "Carregando…"
                : bikes.length === 1
                  ? "1 bicicleta"
                  : `${bikes.length} bicicletas`
            }
            badge="Ativo"
          />
          <CardMenu
            ativo={painel === "os"}
            onClick={() => setPainel("os")}
            icon={ClipboardList}
            titulo="Minhas OS"
            descricao={
              loadingListas
                ? "Carregando…"
                : ordens.length === 1
                  ? "1 ordem"
                  : `${ordens.length} ordens`
            }
            badge="Ativo"
          />
          <CardMenu
            ativo={painel === "compras"}
            onClick={() => setPainel("compras")}
            icon={ShoppingBag}
            titulo="Minhas compras"
            descricao={
              loadingListas
                ? "Carregando…"
                : erroPedidos
                  ? "Não carregou"
                  : pedidos.length === 1
                    ? "1 pedido"
                    : `${pedidos.length} pedidos`
            }
            badge="Ativo"
          />
        </div>

        <div className="mt-12">
          {painel === "dados" && (
            <div className="portal-panel-miolo rounded-2xl border p-6 md:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-primary">Meus Dados</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {editando
                      ? cliente.cpf?.replace(/\D/g, "")
                        ? "Atualize seus dados de contato e endereço. E-mail e CPF já informado só pela loja."
                        : "Atualize seus dados de contato e endereço. Se o CPF estiver vazio, você pode informá-lo uma vez. O e-mail só pela loja."
                      : "Informações do seu cadastro na Bike Time"}
                  </p>
                </div>
                {!editando ? (
                  <Button
                    variant="outline"
                    className="rounded-full"
                    onClick={() => {
                      setForm(formFromCliente(cliente));
                      setEditando(true);
                    }}
                  >
                    <Pencil className="mr-2 size-4" /> Editar
                  </Button>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="rounded-full"
                      onClick={cancelarEdicao}
                      disabled={saving}
                    >
                      <X className="mr-2 size-4" /> Cancelar
                    </Button>
                    <Button className="rounded-full" onClick={salvarDados} disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" /> Salvando…
                        </>
                      ) : (
                        "Salvar"
                      )}
                    </Button>
                  </div>
                )}
              </div>

              {!editando ? (
                <dl className="mt-8 grid gap-3 sm:grid-cols-2">
                  <Campo label="Nome" value={cliente.nome} destaque />
                  <Campo label="E-mail" value={cliente.email} destaque />
                  <Campo label="WhatsApp" value={cliente.whatsapp} destaque />
                  <Campo label="Telefone" value={cliente.telefone_secundario} destaque />
                  <Campo label="CPF" value={cliente.cpf ? formatCpf(cliente.cpf) : null} destaque />
                  <Campo
                    label="Nascimento"
                    value={
                      cliente.data_nascimento
                        ? new Date(cliente.data_nascimento + "T12:00:00").toLocaleDateString(
                            "pt-BR",
                          )
                        : null
                    }
                    destaque
                  />
                  <Campo label="Instagram" value={cliente.instagram} destaque />
                  <Campo
                    label="Endereço"
                    value={enderecoResumo || null}
                    className="sm:col-span-2"
                    destaque
                  />
                </dl>
              ) : (
                <div className="mt-8 space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nome *">
                      <Input
                        className="portal-field"
                        value={form.nome}
                        onChange={(e) => set("nome", e.target.value)}
                      />
                    </Field>
                    <Field label="E-mail (somente loja)">
                      <Input className="portal-field" value={cliente.email ?? ""} disabled readOnly />
                    </Field>
                    <Field label="WhatsApp">
                      <Input
                        className="portal-field"
                        value={form.whatsapp}
                        onChange={(e) => set("whatsapp", formatPhoneBr(e.target.value))}
                        inputMode="tel"
                        maxLength={15}
                      />
                    </Field>
                    <Field label="Telefone">
                      <Input
                        className="portal-field"
                        value={form.telefone_secundario}
                        onChange={(e) =>
                          set("telefone_secundario", formatPhoneBr(e.target.value))
                        }
                        inputMode="tel"
                        maxLength={15}
                      />
                    </Field>
                    <Field label={cliente.cpf?.replace(/\D/g, "") ? "CPF (somente loja)" : "CPF"}>
                      {cliente.cpf?.replace(/\D/g, "") ? (
                        <Input className="portal-field" value={formatCpf(cliente.cpf)} disabled readOnly />
                      ) : (
                        <Input
                          className="portal-field"
                          value={form.cpf}
                          onChange={(e) => set("cpf", formatCpf(e.target.value))}
                          inputMode="numeric"
                          maxLength={14}
                          placeholder="000.000.000-00"
                        />
                      )}
                    </Field>
                    <Field label="Nascimento">
                      <Input
                        className="portal-field"
                        type="date"
                        value={form.data_nascimento}
                        onChange={(e) => set("data_nascimento", e.target.value)}
                      />
                    </Field>
                    <Field label="Instagram">
                      <Input
                        className="portal-field"
                        value={form.instagram}
                        onChange={(e) => set("instagram", e.target.value)}
                        placeholder="@seuuser"
                      />
                    </Field>
                    <Field label={buscandoCep ? "CEP (buscando…)" : "CEP"}>
                      <Input
                        className="portal-field"
                        value={form.cep}
                        onChange={(e) => {
                          const v = e.target.value;
                          set("cep", v);
                          if (v.replace(/\D/g, "").length === 8) buscarCep(v);
                        }}
                        onBlur={(e) => buscarCep(e.target.value)}
                        placeholder="00000-000"
                      />
                    </Field>
                    <Field label="Endereço" className="sm:col-span-2">
                      <Input
                        className="portal-field"
                        value={form.endereco}
                        onChange={(e) => set("endereco", e.target.value)}
                      />
                    </Field>
                    <Field label="Número">
                      <Input
                        className="portal-field"
                        value={form.numero}
                        onChange={(e) => set("numero", e.target.value)}
                      />
                    </Field>
                    <Field label="Apto / Complemento">
                      <Input
                        className="portal-field"
                        value={form.apto}
                        onChange={(e) => set("apto", e.target.value)}
                      />
                    </Field>
                    <Field label="Bairro">
                      <Input
                        className="portal-field"
                        value={form.bairro}
                        onChange={(e) => set("bairro", e.target.value)}
                      />
                    </Field>
                    <Field label="Cidade">
                      <Input
                        className="portal-field"
                        value={form.cidade}
                        onChange={(e) => set("cidade", e.target.value)}
                      />
                    </Field>
                    <Field label="Estado">
                      <select
                        value={form.estado}
                        onChange={(e) => set("estado", e.target.value)}
                        className="portal-field flex h-10 w-full rounded-md border px-3 py-2 text-sm"
                      >
                        <option value="">Selecione</option>
                        {ESTADOS.map((uf) => (
                          <option key={uf} value={uf}>
                            {uf}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              )}

              <div className="mt-10 border-t border-border/50 pt-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-base font-semibold text-primary">
                      <Fingerprint className="size-4" />
                      Face ID / biometria
                    </h3>
                    <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                      Cadastre a biometria deste aparelho para entrar no site sem digitar senha
                      (Face ID, Touch ID ou Windows Hello).
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    className="rounded-full"
                    onClick={ativarBiometria}
                    disabled={busyPasskey || editando}
                  >
                    {busyPasskey ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" /> Aguarde…
                      </>
                    ) : (
                      <>
                        <Fingerprint className="mr-2 size-4" /> Ativar neste aparelho
                      </>
                    )}
                  </Button>
                </div>

                {loadingPasskeys ? (
                  <p className="mt-4 text-sm text-muted-foreground">Carregando biometrias…</p>
                ) : passkeys.length === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Nenhuma biometria cadastrada ainda.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {passkeys.map((pk) => (
                      <li
                        key={pk.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-4 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {pk.friendly_name || "Biometria do aparelho"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Cadastrada em{" "}
                            {new Date(pk.created_at).toLocaleDateString("pt-BR")}
                            {pk.last_used_at
                              ? ` · último uso ${new Date(pk.last_used_at).toLocaleDateString("pt-BR")}`
                              : ""}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="shrink-0 text-muted-foreground hover:text-destructive"
                          aria-label="Remover biometria"
                          disabled={busyPasskey}
                          onClick={() => excluirBiometria(pk.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {painel === "bikes" && (
            <div className="portal-panel-miolo rounded-2xl border p-6 md:p-8">
              <h2 className="font-display text-lg font-semibold text-primary">Minhas Bikes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Bicicletas cadastradas — toque para ver o cadastro
              </p>
              {loadingListas ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="size-6 animate-spin text-primary" />
                </div>
              ) : bikes.length === 0 ? (
                <p className="mt-10 text-center text-muted-foreground py-8">
                  Nenhuma bike cadastrada ainda.
                </p>
              ) : (
                <ul className="mt-8 space-y-3">
                  {bikes.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => setBikeDetalhe(b)}
                        className="portal-item flex w-full items-start gap-3 rounded-xl border px-5 py-4 text-left transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-display text-lg font-semibold">
                                {[b.marca, b.modelo].filter(Boolean).join(" ") || "Bike"}
                              </p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {[
                                  b.ano ? String(b.ano) : null,
                                  b.cor,
                                  b.tamanho ? `Tam. ${b.tamanho}` : null,
                                  b.tipo,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </p>
                              {b.numero_serie && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Série: {b.numero_serie}
                                </p>
                              )}
                            </div>
                            {b.bike_atual && (
                              <span className="rounded-full bg-primary/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                                Atual
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight
                          className="mt-1 size-5 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {painel === "os" && (
            <div className="portal-panel-miolo rounded-2xl border p-6 md:p-8">
              <h2 className="font-display text-lg font-semibold text-primary">Minhas OS</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Histórico de ordens de serviço — toque para ver os detalhes
              </p>
              {loadingListas ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="size-6 animate-spin text-primary" />
                </div>
              ) : ordens.length === 0 ? (
                <p className="mt-10 text-center text-muted-foreground py-8">
                  Nenhuma ordem de serviço ainda.
                </p>
              ) : (
                <ul className="mt-8 space-y-3">
                  {ordens.map((o) => {
                    const bikeNome = o.bikes
                      ? [o.bikes.marca, o.bikes.modelo].filter(Boolean).join(" ")
                      : null;
                    const total =
                      o.valor_aprovado != null
                        ? Number(o.valor_aprovado)
                        : Number(o.valor_mao_obra ?? 0) + Number(o.valor_pecas ?? 0);
                    return (
                      <li key={o.id}>
                        <button
                          type="button"
                          onClick={() => setOsDetalhe(o)}
                          className="portal-item flex w-full items-start gap-3 rounded-xl border px-5 py-4 text-left transition-colors"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="font-mono text-sm font-semibold text-primary">
                                {o.numero}
                              </p>
                              <p className="mt-1 font-display text-base font-semibold">
                                {bikeNome || "Bike"}
                              </p>
                              {o.problema_relatado && (
                                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                  {o.problema_relatado}
                                </p>
                              )}
                              <p className="mt-2 text-xs text-muted-foreground">
                                {[
                                  fmtData(o.data_entrada ?? o.created_at)
                                    ? `Entrada ${fmtData(o.data_entrada ?? o.created_at)}`
                                    : null,
                                  o.data_prevista
                                    ? `Prevista ${fmtData(o.data_prevista)}`
                                    : null,
                                  o.proxima_revisao
                                    ? `Próx. revisão ${fmtData(o.proxima_revisao)}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <span
                                className={cn(
                                  "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                                  o.status === "aguardando_aprovacao"
                                    ? "bg-primary/20 text-primary"
                                    : "bg-secondary text-foreground",
                                )}
                              >
                                {o.status === "aguardando_aprovacao"
                                  ? "Aguardando sua aprovação"
                                  : (STATUS_OS[o.status] ?? o.status.replace(/_/g, " "))}
                              </span>
                              {total > 0 && (
                                <p className="mt-2 whitespace-nowrap text-sm font-medium">
                                  {fmtMoeda(total)}
                                </p>
                              )}
                            </div>
                          </div>
                          <ChevronRight
                            className="mt-1 size-5 shrink-0 text-muted-foreground"
                            aria-hidden
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {painel === "compras" && (
            <div className="portal-panel-miolo rounded-2xl border p-6 md:p-8">
              <h2 className="font-display text-lg font-semibold text-primary">Minhas compras</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Pedidos do showroom, do mais recente ao mais antigo. A loja confirma a disponibilidade.
              </p>
              {loadingListas ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="size-6 animate-spin text-primary" />
                </div>
              ) : erroPedidos ? (
                <p className="mt-10 py-8 text-center text-muted-foreground">{erroPedidos}</p>
              ) : pedidos.length === 0 ? (
                <div className="mt-10 py-8 text-center text-muted-foreground">
                  <p>Nenhuma compra no showroom ainda.</p>
                  <Link to="/loja" className="mt-4 inline-block text-sm font-semibold text-primary">
                    Ir ao showroom
                  </Link>
                </div>
              ) : (
                <ul className="mt-8 space-y-3">
                  {pedidos.map((pedido) => (
                    <li key={pedido.id}>
                      <Link
                        to="/loja/pedido/$id"
                        params={{ id: pedido.id }}
                        className="portal-item flex w-full items-start gap-3 rounded-xl border px-5 py-4 text-left transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-sm font-semibold text-primary">
                                Pedido {pedido.numero}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {fmtData(pedido.created_at)}
                                {pedido.codigo_cupom ? ` · Cupom ${pedido.codigo_cupom}` : ""}
                                {textoPagamentoAsaas(pedido.asaas_status, Boolean(pedido.asaas_invoice_url))
                                  ? ` · ${textoPagamentoAsaas(pedido.asaas_status, Boolean(pedido.asaas_invoice_url))}`
                                  : ""}
                              </p>
                            </div>
                            <div className="text-right">
                              <span
                                className={cn(
                                  "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                                  corStatusPedido(pedido.status),
                                )}
                              >
                                {STATUS_PEDIDO[pedido.status] ?? pedido.status}
                              </span>
                              <p className="mt-2 whitespace-nowrap text-sm font-medium">
                                {fmtMoeda(Number(pedido.total)) ?? "R$ 0,00"}
                              </p>
                            </div>
                          </div>
                          <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                            {(pedido.pedido_itens ?? []).map((item) => (
                              <li key={item.id}>
                                {item.nome}
                                {item.tamanho ? ` · ${item.tamanho}` : ""} × {Number(item.quantidade)}
                              </li>
                            ))}
                          </ul>
                          {Number(pedido.desconto) > 0 && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              Desconto {fmtMoeda(Number(pedido.desconto))}
                            </p>
                          )}
                        </div>
                        <ChevronRight
                          className="mt-1 size-5 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      <BikeDetalheDialog
        bike={bikeDetalhe}
        ordens={ordens}
        onClose={() => setBikeDetalhe(null)}
        onAbrirOs={(o) => setOsDetalhe(o)}
      />
      <OsDetalheDialog
        os={osDetalhe}
        onClose={() => setOsDetalhe(null)}
        onAtualizada={(atualizada) => {
          setOrdens((lista) =>
            lista.map((o) => (o.id === atualizada.id ? { ...o, ...atualizada } : o)),
          );
          setOsDetalhe((atual) =>
            atual && atual.id === atualizada.id ? { ...atual, ...atualizada } : atual,
          );
        }}
      />
    </div>
  );
}

/**
 * Modal somente leitura com o cadastro da bike e histórico de OS vinculadas.
 */
function BikeDetalheDialog({
  bike,
  ordens,
  onClose,
  onAbrirOs,
}: {
  bike: BikeCliente | null;
  ordens: OsCliente[];
  onClose: () => void;
  onAbrirOs: (o: OsCliente) => void;
}) {
  if (!bike) return null;

  const titulo = [bike.marca, bike.modelo].filter(Boolean).join(" ") || "Bike";
  const statusLabel =
    bike.status === "atual"
      ? "Atual"
      : bike.status === "antiga"
        ? "Antiga"
        : bike.status === "vendida"
          ? "Vendida"
          : bike.status?.replace(/_/g, " ") || null;

  const campos = [
    { label: "Marca", value: bike.marca },
    { label: "Modelo", value: bike.modelo },
    { label: "Tipo", value: bike.tipo },
    { label: "Grupo", value: bike.grupo },
    { label: "Ano", value: bike.ano != null ? String(bike.ano) : null },
    { label: "Cor", value: bike.cor },
    { label: "Tamanho", value: bike.tamanho },
    { label: "Rodas", value: bike.rodas },
    { label: "Número de série", value: bike.numero_serie },
    { label: "Data da compra", value: fmtData(bike.data_compra) },
    { label: "Onde comprou", value: bike.onde_comprou },
    { label: "Status", value: statusLabel },
  ].filter((c) => c.value);

  const historicoOs = ordens.filter((o) => o.bike_id === bike.id);

  return (
    <Dialog open={!!bike} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{titulo}</DialogTitle>
          <DialogDescription>Cadastro da sua bicicleta na Bike Time</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap gap-2">
            {bike.bike_atual && (
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                Bike atual
              </span>
            )}
            {statusLabel && !bike.bike_atual && (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                {statusLabel}
              </span>
            )}
          </div>

          {campos.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {campos.map((c) => (
                <div key={c.label}>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {c.label}
                  </p>
                  <p className="mt-0.5 font-medium break-words">{c.value}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">Sem detalhes cadastrados nesta bike.</p>
          )}

          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Histórico de serviços
            </p>
            {historicoOs.length === 0 ? (
              <p className="mt-3 text-muted-foreground">
                Nenhuma ordem de serviço vinculada a esta bike.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {historicoOs.map((o) => {
                  const total =
                    o.valor_aprovado != null
                      ? Number(o.valor_aprovado)
                      : Number(o.valor_mao_obra ?? 0) + Number(o.valor_pecas ?? 0);
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        onClick={() => onAbrirOs(o)}
                        className="flex w-full items-start gap-2 rounded-xl border border-border bg-secondary/30 px-3 py-3 text-left transition-colors hover:bg-secondary/50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-sm font-semibold text-primary">
                              {o.numero}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                                o.status === "aguardando_aprovacao"
                                  ? "bg-primary/20 text-primary"
                                  : "bg-secondary",
                              )}
                            >
                              {o.status === "aguardando_aprovacao"
                                ? "Aguardando sua aprovação"
                                : (STATUS_OS[o.status] ?? o.status.replace(/_/g, " "))}
                            </span>
                          </div>
                          {o.problema_relatado && (
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {o.problema_relatado}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            {[
                              fmtData(o.data_entrada ?? o.created_at)
                                ? `Entrada ${fmtData(o.data_entrada ?? o.created_at)}`
                                : null,
                              total > 0 ? fmtMoeda(total) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <ChevronRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Modal somente leitura com os detalhes da OS para o cliente.
 * Permite aprovar/recusar orçamento quando status = aguardando_aprovacao.
 */
function OsDetalheDialog({
  os,
  onClose,
  onAtualizada,
}: {
  os: OsCliente | null;
  onClose: () => void;
  onAtualizada: (os: OsCliente) => void;
}) {
  const [busyAcao, setBusyAcao] = useState(false);
  const [motivoRecusa, setMotivoRecusa] = useState("");

  const bikeNome = os?.bikes
    ? [os.bikes.marca, os.bikes.modelo].filter(Boolean).join(" ")
    : "—";
  const total = os
    ? os.valor_aprovado != null
      ? Number(os.valor_aprovado)
      : Number(os.valor_mao_obra ?? 0) + Number(os.valor_pecas ?? 0)
    : 0;

  const datas = os
    ? [
        { label: "Entrada", value: fmtData(os.data_entrada ?? os.created_at) },
        { label: "Prevista", value: fmtData(os.data_prevista) },
        { label: "Aprovação", value: fmtData(os.data_aprovacao) },
        { label: "Conclusão", value: fmtData(os.data_conclusao) },
        { label: "Entrega", value: fmtData(os.data_entrega) },
        { label: "Pagamento", value: fmtData(os.data_pagamento) },
        { label: "Próxima revisão", value: fmtData(os.proxima_revisao) },
      ].filter((d) => d.value)
    : [];

  const aguardando = os?.status === "aguardando_aprovacao";

  /**
   * Chama a RPC de aprovação/recusa do orçamento e atualiza a UI.
   */
  async function decidirOrcamento(aprovar: boolean) {
    if (!os) return;
    const motivo = motivoRecusa.trim();
    if (!aprovar && !motivo) {
      toast.error("Informe o motivo da recusa");
      return;
    }
    const msg = aprovar
      ? `Aprovar o orçamento de ${fmtMoeda(total) ?? "esta OS"} e autorizar a execução?`
      : "Recusar este orçamento? A oficina vai revisar com base no seu motivo.";
    if (!window.confirm(msg)) return;

    setBusyAcao(true);
    try {
      const { data, error } = await (supabase as any).rpc("aprovar_orcamento_os", {
        p_os_id: os.id,
        p_aprovar: aprovar,
        /** Comentário opcional na aprovação; obrigatório na recusa. */
        p_motivo: motivo || null,
      });
      if (error) {
        toast.error(error.message || "Não foi possível registrar a decisão");
        return;
      }
      const atualizada: OsCliente = {
        ...os,
        ...(data as Partial<OsCliente>),
        bikes: os.bikes,
      };
      onAtualizada(atualizada);
      setMotivoRecusa("");
      toast.success(
        aprovar
          ? "Orçamento aprovado. A oficina vai iniciar a execução."
          : "Orçamento recusado. A oficina vai revisar.",
      );
    } finally {
      setBusyAcao(false);
    }
  }

  return (
    <Dialog open={!!os} onOpenChange={(open) => !open && onClose()}>
      {os && (
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">
            OS <span className="font-mono text-primary">{os.numero}</span>
          </DialogTitle>
          <DialogDescription>
            {bikeNome} · {STATUS_OS[os.status] ?? os.status.replace(/_/g, " ")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap gap-2">
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                aguardando ? "bg-primary/20 text-primary" : "bg-secondary",
              )}
            >
              {aguardando
                ? "Aguardando sua aprovação"
                : (STATUS_OS[os.status] ?? os.status.replace(/_/g, " "))}
            </span>
            {os.aprovado === true && (
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                Aprovado
              </span>
            )}
            {os.aprovado === false && (
              <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-destructive">
                Não aprovado
              </span>
            )}
          </div>

          {datas.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {datas.map((d) => (
                <div key={d.label}>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {d.label}
                  </p>
                  <p className="mt-0.5 font-medium">{d.value}</p>
                </div>
              ))}
            </div>
          )}

          {os.problema_relatado && (
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Problema relatado
              </p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">
                {os.problema_relatado}
              </p>
            </div>
          )}

          {os.servicos_executados && (
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Serviços
              </p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">
                {os.servicos_executados}
              </p>
            </div>
          )}

          {os.pecas_utilizadas && (
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Peças
              </p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">
                {os.pecas_utilizadas}
              </p>
            </div>
          )}

          {os.observacao_conclusao && (
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Observação
              </p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">
                {os.observacao_conclusao}
              </p>
            </div>
          )}

          {(Number(os.valor_mao_obra) > 0 ||
            Number(os.valor_pecas) > 0 ||
            Number(os.valor_aprovado) > 0 ||
            aguardando) && (
            <div className="rounded-xl border border-border bg-secondary/40 p-4">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                {aguardando ? "Orçamento" : "Valores"}
              </p>
              <dl className="mt-2 space-y-1.5">
                {Number(os.valor_mao_obra) > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Mão de obra</dt>
                    <dd className="font-medium">{fmtMoeda(os.valor_mao_obra)}</dd>
                  </div>
                )}
                {Number(os.valor_pecas) > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Peças</dt>
                    <dd className="font-medium">{fmtMoeda(os.valor_pecas)}</dd>
                  </div>
                )}
                {total > 0 && (
                  <div className="flex justify-between gap-4 border-t border-border pt-1.5">
                    <dt className="font-semibold">
                      {os.valor_aprovado != null && !aguardando
                        ? "Total aprovado"
                        : "Total"}
                    </dt>
                    <dd className="font-semibold text-primary">{fmtMoeda(total)}</dd>
                  </div>
                )}
              </dl>
              {os.forma_pagamento && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Pagamento: {os.forma_pagamento}
                </p>
              )}
            </div>
          )}

          {temNotaDisponivel(os) && (
            <a
              href={urlPdfNfse(os.nfse_url_pdf)!}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 transition-colors hover:bg-primary/10"
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <FileText className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">
                  Nota fiscal
                  {os.nfse_numero ? ` nº ${os.nfse_numero}` : ""}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Abrir ou baixar PDF
                </span>
              </span>
              <ExternalLink
                className="size-4 shrink-0 text-primary"
                aria-hidden
              />
            </a>
          )}

          {aguardando && (
            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">
                Revise o orçamento e autorize a execução ou peça uma revisão à oficina.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="motivo-recusa" className="text-xs text-muted-foreground">
                  Comentário para a oficina (obrigatório se recusar)
                </Label>
                <Textarea
                  id="motivo-recusa"
                  value={motivoRecusa}
                  onChange={(e) => setMotivoRecusa(e.target.value)}
                  placeholder="Ex.: valor acima do esperado, quero outra opção de peça…"
                  rows={3}
                  className="resize-none"
                  disabled={busyAcao}
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  className="flex-1 rounded-full bg-primary text-primary-foreground hover:bg-emerald-600 hover:text-white"
                  disabled={busyAcao}
                  onClick={() => decidirOrcamento(true)}
                >
                  {busyAcao ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : null}
                  Aprovar orçamento
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 rounded-full border-border text-muted-foreground hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-400"
                  disabled={busyAcao}
                  onClick={() => decidirOrcamento(false)}
                >
                  Recusar
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
      )}
    </Dialog>
  );
}

/**
 * Card de navegação do painel (mesmo estilo dos blocos de Contato/Serviços).
 */
function CardMenu({
  ativo,
  onClick,
  icon: Icon,
  titulo,
  descricao,
  badge,
}: {
  ativo: boolean;
  onClick: () => void;
  icon: typeof UserRound;
  titulo: string;
  descricao: string;
  badge: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "hover-lift group flex w-full items-center gap-5 rounded-2xl border p-6 text-left",
        ativo ? "portal-panel-active" : "portal-panel",
      )}
    >
      <div
        className={cn(
          "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl",
          ativo
            ? "bg-primary text-primary-foreground"
            : "border border-primary/30 bg-primary/10 text-primary",
        )}
      >
        <Icon size={22} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-primary">{titulo}</h3>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
              badge === "Ativo"
                ? "bg-primary/20 text-primary"
                : "bg-secondary text-muted-foreground",
            )}
          >
            {badge}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{descricao}</p>
      </div>
    </button>
  );
}

function Campo({
  label,
  value,
  className,
  destaque,
}: {
  label: string;
  value: string | null | undefined;
  className?: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={cn(
        className,
        destaque && "portal-item rounded-xl border px-4 py-3",
      )}
    >
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{value?.trim() ? value : "—"}</dd>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
