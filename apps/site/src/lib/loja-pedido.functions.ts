import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { criarCobrancaAsaas, garantirClienteAsaas } from "@/lib/asaas";
import { cpfValido } from "@/lib/utils";
import { precoVitrine } from "@/lib/loja";

const itemSchema = z.object({
  tipo: z.enum(["bike", "produto"]),
  bikeEstoqueId: z.string().uuid().optional(),
  produtoId: z.string().uuid().optional(),
  varianteId: z.string().uuid().nullable().optional(),
  quantidade: z.number().int().min(1).max(99),
});

const fichaSchema = z.object({
  whatsapp: z.string().trim().min(8, "Informe o WhatsApp"),
  telefone_secundario: z.string().trim().max(20).optional().or(z.literal("")),
  data_nascimento: z.string().trim().optional().or(z.literal("")),
  cep: z.string().trim().refine((v) => v.replace(/\D/g, "").length === 8, "Informe o CEP"),
  endereco: z.string().trim().min(1, "Informe o endereço"),
  numero: z.string().trim().min(1, "Informe o número"),
  apto: z.string().trim().max(40).optional().or(z.literal("")),
  bairro: z.string().trim().min(1, "Informe o bairro"),
  cidade: z.string().trim().min(1, "Informe a cidade"),
  estado: z.string().trim().length(2, "Informe o estado"),
  instagram: z.string().trim().max(40).optional().or(z.literal("")),
  cpf: z.string().trim().refine((v) => cpfValido(v), "Informe um CPF válido"),
});

const cadastroSchema = fichaSchema.extend({
  nome: z.string().trim().min(2, "Informe o nome"),
  email: z.string().trim().email("E-mail inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
});

type FichaCadastro = z.infer<typeof fichaSchema>;

/** Texto vazio vira nulo para coluna opcional. */
function textoOuNulo(v?: string | null) {
  const t = v?.trim();
  return t ? t : null;
}

/**
 * Campos de contato e endereço gravados na ficha.
 * CEP fica só com dígitos. Estado em duas letras.
 */
function gravarFicha(data: FichaCadastro) {
  return {
    whatsapp: data.whatsapp.trim(),
    telefone_secundario: textoOuNulo(data.telefone_secundario),
    data_nascimento: textoOuNulo(data.data_nascimento),
    cep: data.cep.replace(/\D/g, ""),
    endereco: data.endereco.trim(),
    numero: data.numero.trim(),
    apto: textoOuNulo(data.apto),
    bairro: data.bairro.trim(),
    cidade: data.cidade.trim(),
    estado: data.estado.trim().toUpperCase(),
    instagram: textoOuNulo(data.instagram),
    cpf: data.cpf.replace(/\D/g, ""),
  };
}

/**
 * WhatsApp, endereço e CPF válidos. Sem isso o pedido não fecha.
 */
function fichaCompleta(c: {
  whatsapp?: string | null;
  cep?: string | null;
  endereco?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cpf?: string | null;
}) {
  const ok = (v?: string | null) => Boolean(v && String(v).trim());
  return (
    ok(c.whatsapp) &&
    String(c.cep ?? "").replace(/\D/g, "").length === 8 &&
    ok(c.endereco) &&
    ok(c.numero) &&
    ok(c.bairro) &&
    ok(c.cidade) &&
    ok(c.estado) &&
    cpfValido(String(c.cpf ?? ""))
  );
}

type ItemEntrada = z.infer<typeof itemSchema>;

type ItemCotado = {
  tipo: "bike" | "produto";
  bike_estoque_id: string | null;
  produto_id: string | null;
  produto_variante_id: string | null;
  nome: string;
  tamanho: string | null;
  quantidade: number;
  preco_unitario: number;
};

/** Arredonda dinheiro para centavos. */
function dinheiro(n: number) {
  return Math.round(n * 100) / 100;
}

/** Data de hoje em São Paulo, no formato do banco (YYYY-MM-DD). */
function hojeSp() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/**
 * Recalcula preços na vitrine e o desconto do cupom.
 * Valor zero mantém o cupom no pedido e deixa o desconto em zero.
 * O navegador não define o total. Não altera estoque.
 */
async function cotar(itens: ItemEntrada[], codigo?: string) {
  const db = supabaseAdmin as any;
  if (!itens.length) return { ok: false as const, error: "O carrinho está vazio." };

  const precificados: ItemCotado[] = [];
  for (const item of itens) {
    if (item.tipo === "bike") {
      if (!item.bikeEstoqueId) return { ok: false as const, error: "Bike inválida no carrinho." };
      const { data } = await db
        .from("loja_bikes")
        .select("id, marca, modelo, valor_proposto, valor_promocional, tamanho, status")
        .eq("id", item.bikeEstoqueId)
        .maybeSingle();
      if (!data) return { ok: false as const, error: "Uma bike do carrinho saiu do showroom." };
      if (data.status && data.status !== "em_estoque") {
        return { ok: false as const, error: "Uma bike do carrinho não está mais disponível. Solicite a encomenda pelo showroom." };
      }
      precificados.push({
        tipo: "bike",
        bike_estoque_id: data.id,
        produto_id: null,
        produto_variante_id: null,
        nome: `${data.marca} ${data.modelo}`.trim(),
        tamanho: data.tamanho ?? null,
        quantidade: 1,
        preco_unitario: precoVitrine({
          normal: data.valor_proposto,
          promocional: data.valor_promocional,
        }).cartao,
      });
      continue;
    }

    if (!item.produtoId) return { ok: false as const, error: "Produto inválido no carrinho." };
    const { data } = await db
      .from("loja_produtos")
      .select("id, nome, preco_venda, valor_promocional, estoque_atual")
      .eq("id", item.produtoId)
      .maybeSingle();
    if (!data) return { ok: false as const, error: "Um produto do carrinho saiu do showroom." };
    if ((Number(data.estoque_atual) || 0) <= 0) {
      return { ok: false as const, error: "Um produto do carrinho está sem estoque. Solicite a encomenda pelo showroom." };
    }

    let tamanho: string | null = null;
    let varianteId: string | null = null;
    if (item.varianteId) {
      const { data: variante } = await db
        .from("produto_variantes")
        .select("id, tamanho, produto_id, ativo, estoque")
        .eq("id", item.varianteId)
        .maybeSingle();
      if (!variante || variante.produto_id !== data.id || !variante.ativo) {
        return { ok: false as const, error: "Escolha um tamanho válido." };
      }
      if ((Number(variante.estoque) || 0) < item.quantidade) {
        return { ok: false as const, error: "Um tamanho do carrinho está sem estoque. Solicite a encomenda pelo showroom." };
      }
      tamanho = variante.tamanho;
      varianteId = variante.id;
    } else {
      const { count } = await db
        .from("produto_variantes")
        .select("id", { count: "exact", head: true })
        .eq("produto_id", data.id)
        .eq("ativo", true);
      if ((count ?? 0) > 0) return { ok: false as const, error: "Escolha o tamanho do produto." };
    }

    precificados.push({
      tipo: "produto",
      bike_estoque_id: null,
      produto_id: data.id,
      produto_variante_id: varianteId,
      nome: data.nome,
      tamanho,
      quantidade: item.quantidade,
      preco_unitario: precoVitrine({
        normal: data.preco_venda,
        promocional: data.valor_promocional,
      }).cartao,
    });
  }

  const subtotal = dinheiro(
    precificados.reduce((s, i) => s + i.preco_unitario * i.quantidade, 0),
  );

  let desconto = 0;
  let cupom: {
    id: string;
    codigo: string;
    parceiro_id: string;
  } | null = null;

  const codigoLimpo = codigo?.trim();
  if (codigoLimpo) {
    const { data: row } = await db
      .from("cupons")
      .select("id, codigo, tipo, valor, ativo, valido_ate, limite_usos, parceiro_id")
      .ilike("codigo", codigoLimpo)
      .maybeSingle();
    if (!row || !row.ativo) return { ok: false as const, error: "Cupom inválido." };
    if (row.valido_ate && String(row.valido_ate) < hojeSp()) {
      return { ok: false as const, error: "Cupom vencido." };
    }
    if (row.limite_usos) {
      const { count } = await db
        .from("pedidos")
        .select("id", { count: "exact", head: true })
        .eq("cupom_id", row.id)
        .neq("status", "cancelado");
      if ((count ?? 0) >= row.limite_usos) {
        return { ok: false as const, error: "Este cupom já atingiu o limite de usos." };
      }
    }
    const valor = Number(row.valor) || 0;
    desconto =
      row.tipo === "percentual"
        ? dinheiro((subtotal * valor) / 100)
        : dinheiro(Math.min(valor, subtotal));
    cupom = { id: row.id, codigo: row.codigo, parceiro_id: row.parceiro_id };
  }

  return {
    ok: true as const,
    itens: precificados,
    subtotal,
    desconto,
    total: dinheiro(Math.max(0, subtotal - desconto)),
    cupom,
  };
}

/**
 * Cria a conta do showroom: usuário Auth e linha em clientes.
 * Se o e-mail já for um cliente da loja sem acesso, só vincula.
 */
export const cadastrarClienteShowroom = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => cadastroSchema.parse(data))
  .handler(async ({ data }) => {
    const db = supabaseAdmin as any;
    const email = data.email.trim().toLowerCase();
    const nome = data.nome.trim();

    const { data: existente } = await db
      .from("clientes")
      .select("id, user_id")
      .ilike("email", email)
      .limit(1)
      .maybeSingle();

    if (existente?.user_id) {
      return {
        ok: false as const,
        error: "Já existe uma conta com este e-mail. Entre para continuar.",
      };
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: nome, tipo: "cliente" },
    });
    if (createErr || !created.user) {
      const msg = createErr?.message ?? "";
      if (/already|registered|exists/i.test(msg)) {
        return {
          ok: false as const,
          error: "Já existe uma conta com este e-mail. Entre para continuar.",
        };
      }
      return { ok: false as const, error: msg || "Não foi possível criar a conta." };
    }

    const userId = created.user.id;
    const ficha = { ...gravarFicha(data), nome, email };
    if (existente?.id) {
      const { error } = await db
        .from("clientes")
        .update({ ...ficha, user_id: userId })
        .eq("id", existente.id);
      if (error) {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        return { ok: false as const, error: error.message };
      }
    } else {
      const { error } = await db.from("clientes").insert({
        ...ficha,
        user_id: userId,
      });
      if (error) {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        return { ok: false as const, error: error.message };
      }
    }

    return { ok: true as const };
  });

/**
 * Grava a ficha de quem já está logado e ainda não tem cadastro de cliente.
 * Se o e-mail já existe sem acesso ao site, só vincula. Não cria outra conta.
 */
export const completarFichaLogada = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    fichaSchema
      .extend({ nome: z.string().trim().min(2, "Informe o nome").optional().or(z.literal("")) })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const db = supabaseAdmin as any;
    const { data: usuario, error: usuarioErr } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = usuario?.user?.email?.trim().toLowerCase();
    if (usuarioErr || !email) {
      return { ok: false as const, error: "Não foi possível ler a conta logada." };
    }

    const nome =
      data.nome?.trim() ||
      String(usuario.user?.user_metadata?.full_name ?? "").trim() ||
      email.split("@")[0];
    const ficha = { ...gravarFicha(data), nome, email };

    const { data: porUsuario } = await db
      .from("clientes")
      .select("id")
      .eq("user_id", context.userId)
      .limit(1)
      .maybeSingle();
    if (porUsuario?.id) {
      const { error } = await db.from("clientes").update(gravarFicha(data)).eq("id", porUsuario.id);
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, clienteId: porUsuario.id as string };
    }

    const { data: porEmail } = await db
      .from("clientes")
      .select("id, user_id")
      .ilike("email", email)
      .limit(1)
      .maybeSingle();
    if (porEmail?.user_id && porEmail.user_id !== context.userId) {
      return { ok: false as const, error: "Este e-mail já está vinculado a outra conta." };
    }
    if (porEmail?.id) {
      const { error } = await db
        .from("clientes")
        .update({ ...ficha, user_id: context.userId })
        .eq("id", porEmail.id);
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, clienteId: porEmail.id as string };
    }

    const { data: criado, error } = await db
      .from("clientes")
      .insert({ ...ficha, user_id: context.userId })
      .select("id")
      .single();
    if (error || !criado) {
      return { ok: false as const, error: error?.message || "Não foi possível criar o cadastro." };
    }
    return { ok: true as const, clienteId: criado.id as string };
  });

/**
 * Valida o cupom e devolve subtotal, desconto e total.
 * O parceiro fica no cadastro do cupom; a compra só manda o código.
 */
export const aplicarCupom = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        itens: z.array(itemSchema).min(1),
        codigo: z.string().trim().min(1),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const cotacao = await cotar(data.itens, data.codigo);
    if (!cotacao.ok) return cotacao;
    if (!cotacao.cupom) return { ok: false as const, error: "Cupom inválido." };
    return {
      ok: true as const,
      codigo: cotacao.cupom.codigo,
      subtotal: cotacao.subtotal,
      desconto: cotacao.desconto,
      total: cotacao.total,
    };
  });

/**
 * Grava o pedido e abre a cobrança no Pix pelo total calculado no servidor.
 * Total zero não gera cobrança. Não mexe em estoque nem no status da bike.
 */
export const confirmarPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        itens: z.array(itemSchema).min(1),
        codigo: z.string().trim().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const db = supabaseAdmin as any;
    const cotacao = await cotar(data.itens, data.codigo);
    if (!cotacao.ok) return cotacao;

    const { data: cliente } = await db
      .from("clientes")
      .select("id, nome, email, cpf, whatsapp, cep, endereco, numero, apto, bairro, cidade, estado, asaas_customer_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!cliente) {
      return { ok: false as const, error: "Cadastre-se para fechar o pedido." };
    }
    if (!fichaCompleta(cliente)) {
      return { ok: false as const, error: "Complete o CPF, o WhatsApp e o endereço para fechar o pedido." };
    }
    if (cotacao.total > 0 && !process.env.ASAAS_API_KEY?.trim()) {
      return { ok: false as const, error: "Pagamento indisponível no momento. Fale com a loja." };
    }

    const { data: pedido, error } = await db
      .from("pedidos")
      .insert({
        cliente_id: cliente.id,
        status: "aguardando_loja",
        subtotal: cotacao.subtotal,
        desconto: cotacao.desconto,
        total: cotacao.total,
        cupom_id: cotacao.cupom?.id ?? null,
        parceiro_id: cotacao.cupom?.parceiro_id ?? null,
        codigo_cupom: cotacao.cupom?.codigo ?? null,
      })
      .select("id, numero, subtotal, desconto, total, codigo_cupom")
      .single();
    if (error || !pedido) {
      return { ok: false as const, error: error?.message || "Não foi possível gravar o pedido." };
    }

    const { error: itensErr } = await db.from("pedido_itens").insert(
      cotacao.itens.map((i) => ({ ...i, pedido_id: pedido.id })),
    );
    if (itensErr) {
      await db.from("pedidos").delete().eq("id", pedido.id);
      return { ok: false as const, error: itensErr.message };
    }

    if (cotacao.total <= 0) {
      return { ok: true as const, pedido: { ...pedido, asaas_invoice_url: null, asaas_status: null } };
    }

    try {
      const customerId = await garantirClienteAsaas(cliente);
      if (customerId !== cliente.asaas_customer_id) {
        await db.from("clientes").update({ asaas_customer_id: customerId }).eq("id", cliente.id);
      }
      const cobranca = await criarCobrancaAsaas({
        customerId,
        pedidoId: pedido.id,
        numero: pedido.numero,
        total: cotacao.total,
      });
      const { error: cobrancaErr } = await db
        .from("pedidos")
        .update({
          asaas_payment_id: cobranca.id,
          asaas_invoice_url: cobranca.invoiceUrl,
          asaas_status: cobranca.status,
          asaas_pix_payload: cobranca.pixPayload,
          asaas_pix_imagem: cobranca.pixImagem,
          asaas_pix_expira: cobranca.pixExpira,
        })
        .eq("id", pedido.id);
      if (cobrancaErr) throw new Error(cobrancaErr.message);
      return {
        ok: true as const,
        pedido: { ...pedido, asaas_invoice_url: cobranca.invoiceUrl, asaas_status: cobranca.status },
      };
    } catch (falha) {
      await db.from("pedidos").delete().eq("id", pedido.id);
      const mensagem = falha instanceof Error ? falha.message : "Não foi possível abrir o pagamento.";
      return { ok: false as const, error: mensagem };
    }
  });

/**
 * Lê um pedido do cliente logado para a tela de confirmação.
 */
export const lerPedido = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const db = supabaseAdmin as any;
    const { data: cliente } = await db
      .from("clientes")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!cliente) return { ok: false as const, error: "Pedido não encontrado." };

    const { data: pedido } = await db
      .from("pedidos")
      .select("id, numero, status, subtotal, desconto, total, codigo_cupom, created_at, asaas_invoice_url, asaas_status, pago_em, asaas_pix_payload, asaas_pix_imagem, asaas_pix_expira")
      .eq("id", data.id)
      .eq("cliente_id", cliente.id)
      .maybeSingle();
    if (!pedido) return { ok: false as const, error: "Pedido não encontrado." };

    const { data: itens } = await db
      .from("pedido_itens")
      .select("id, nome, tamanho, quantidade, preco_unitario, tipo")
      .eq("pedido_id", pedido.id);
    return { ok: true as const, pedido, itens: itens ?? [] };
  });
