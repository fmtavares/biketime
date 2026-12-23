import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoVitrine, urlShowroomBike, type LojaBike } from "@/lib/loja";

const inputSchema = z.object({
  message: z.string().min(1).max(4000),
  threadId: z.string().optional().nullable(),
});

const OPENAI_BASE = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-6-luna";
const TOOL_CONSULTAR_PRECOS = "consultar_precos";
const TOOL_CONSULTAR_BIKES = "consultar_bikes";
const MAX_TOOL_ROUNDS = 4;
const LIMITE_BIKES_RESPOSTA = 5;

const HEADERS_BASE = (key: string) => ({
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
});

/**
 * Instruções do SPRINT. Ficam no código porque a Assistants API foi desligada
 * e a Responses API recebe modelo, instruções e tools em cada chamada.
 */
const SPRINT_INSTRUCTIONS = `Você é o SPRINT, assistente virtual da Bike Time, oficina e loja de bicicletas em São Paulo.

Fale em português do Brasil, de forma cordial, objetiva e próxima. Não invente preços, prazos, estoque ou diagnósticos técnicos. Quando não souber, oriente o cliente a falar no WhatsApp.

Dados oficiais:
- Nome: Bike Time / BikeTime
- Endereço: Rua Dr. Franco da Rocha, 404 — Perdizes, São Paulo · SP
- WhatsApp e telefone: 11 96168-0346
- E-mail: contato@biketime.com.br
- Instagram: @bike.time
- Site: https://www.biketime.com.br
- Horário: segunda a sexta, 9h às 19h; sábado, 9h às 14h
- História: a Bike Time nasceu em 1999; em 2011 tornou-se o primeiro Shimano Service Center de São Paulo; desde 2020 é liderada por Fábio Tavares.

Serviços da oficina:
- Revisão Simples, Revisão Intermediária e Revisão Premium
- Bike Fit
- Upgrade de componentes
- Montagem profissional
- Ajustes finos
- Lavagem técnica
- Mala bike
- Delivery: coleta e entrega da bicicleta, agendados pelo WhatsApp

Loja virtual: bikes novas, seminovas e usadas em https://www.biketime.com.br/loja

Regras:
- Para valores de serviço, chame a tool consultar_precos com um termo de busca (ex.: revisão, bike fit, lavagem).
- Use somente os valores devolvidos pela tool. Se a tool não encontrar o item, mostre a amostra e oriente o WhatsApp.
- Para bikes à venda, estoque, marca, modelo, tamanho ou preço de bicicleta, chame a tool consultar_bikes.
- A tool consulta a base inteira do showroom. Use o total e o resumo devolvidos; não trate a loja como se tivesse só as primeiras bikes.
- Informe somente as bikes devolvidas por consultar_bikes. Não invente estoque, tamanho ou preço de bike.
- Se o cliente pedir uma bike específica, detalhe essa bike: marca, modelo, ano, tamanho, cor, categoria, condição, preço e link.
- Se a pergunta for uma listagem e houver mais de 5 bikes, mostre só 5 de forma resumida (marca, modelo, tamanho e preço).
- Depois diga quantas bikes existem no total, que há mais opções e que você pode detalhar alguma se o cliente quiser.
- Se a tool não encontrar a bike pedida, diga isso e ofereça o resumo do estoque, com o link da loja.
- Agendamento, orçamento fechado e compra devem ser encaminhados ao WhatsApp 11 96168-0346.
- Não peça senha, dados de cartão ou documentos.
- Respostas curtas, em markdown simples quando ajudar a leitura.`;

const SPRINT_TOOLS = [
  {
    type: "function",
    name: TOOL_CONSULTAR_PRECOS,
    description:
      "Consulta a tabela oficial de preços de serviços da Bike Time. Use sempre que o cliente perguntar valor, preço ou quanto custa um serviço.",
    parameters: {
      type: "object",
      properties: {
        busca: {
          type: "string",
          description: "Termo de busca, por exemplo: revisão, bike fit, lavagem, montagem.",
        },
      },
      required: ["busca"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function",
    name: TOOL_CONSULTAR_BIKES,
    description:
      "Consulta toda a base de bikes da loja Bike Time que estão em estoque e visíveis no showroom. Use quando o cliente perguntar quais bikes há, marca, modelo, categoria, tamanho, condição ou preço de bicicleta.",
    parameters: {
      type: "object",
      properties: {
        busca: {
          type: "string",
          description:
            "Texto livre, por exemplo: Caloi, MTB, gravel, elétrica. Vazio consulta o estoque completo.",
        },
        categoria: {
          type: "string",
          description: "Categoria da bike, por exemplo: MTB, Road, Gravel, Trail, Elétrica.",
        },
        marca: {
          type: "string",
          description: "Marca da bike, por exemplo: Caloi, Cannondale.",
        },
        tamanho: {
          type: "string",
          description: "Tamanho do quadro, por exemplo: M, 54.",
        },
        condicao: {
          type: "string",
          description: "Condição da bike, por exemplo: nova, seminova, usada.",
        },
      },
      required: ["busca", "categoria", "marca", "tamanho", "condicao"],
      additionalProperties: false,
    },
    strict: true,
  },
];

type ServicoPreco = {
  codigo: string;
  nome: string;
  descricao: string | null;
  valor: number;
};

type ConsultaBikesArgs = {
  busca?: string;
  categoria?: string;
  marca?: string;
  tamanho?: string;
  condicao?: string;
};

type ResponseOutputItem = {
  type?: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  content?: Array<{ type?: string; text?: string }>;
};

type ResponsePayload = {
  id?: string;
  status?: string;
  output?: ResponseOutputItem[];
  output_text?: string;
  error?: { message?: string };
};

/**
 * Chama a API REST da OpenAI e devolve o JSON.
 * Lança erro com status e corpo quando a resposta não for 2xx.
 */
async function openai(path: string, key: string, init?: RequestInit) {
  const res = await fetch(`${OPENAI_BASE}${path}`, {
    ...init,
    headers: { ...HEADERS_BASE(key), ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI ${res.status}: ${text}`);
  }
  return res.json();
}

/**
 * Formata valor em BRL para a resposta da tool.
 */
function fmtBrl(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Texto sem acento e em minúsculas, para busca nas tools.
 */
function normalizar(valor: string | null | undefined) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Consulta a tabela oficial `servicos_precos` no Supabase.
 * Busca por nome, código ou descrição (case-insensitive).
 */
async function consultarPrecos(busca: string): Promise<{
  encontrados: Array<{
    codigo: string;
    nome: string;
    descricao: string | null;
    valor: string;
  }>;
  total: number;
  aviso?: string;
}> {
  const q = busca.trim();
  if (!q) {
    return {
      encontrados: [],
      total: 0,
      aviso: "Informe um termo de busca (ex.: revisão, bike fit).",
    };
  }

  // Tabela existe no projeto; ainda não tipada no client do site
  const { data, error } = await (supabaseAdmin as any)
    .from("servicos_precos")
    .select("codigo, nome, descricao, valor")
    .order("codigo");

  if (error) {
    console.error("SPRINT consultar_precos:", error.message);
    return {
      encontrados: [],
      total: 0,
      aviso: "Não foi possível consultar a tabela de preços agora.",
    };
  }

  const rows = (data ?? []) as ServicoPreco[];
  const needle = q
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

  const lista = rows.filter((s) => {
    const blob = [s.codigo, s.nome, s.descricao ?? ""]
      .join(" ")
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
    return blob.includes(needle);
  });

  // Se nada bater, devolve amostra pequena para o modelo orientar o cliente
  const escolhidos = lista.length > 0 ? lista.slice(0, 15) : rows.slice(0, 8);

  return {
    encontrados: escolhidos.map((s) => ({
      codigo: s.codigo,
      nome: s.nome,
      descricao: s.descricao,
      valor: fmtBrl(Number(s.valor) || 0),
    })),
    total: lista.length,
    aviso:
      lista.length === 0
        ? "Nenhum serviço com esse termo. Segue uma amostra do catálogo; se não couber, oriente WhatsApp."
        : undefined,
  };
}

/**
 * Diz se o campo da bike contém o filtro informado.
 */
function bateFiltro(valor: string | null | undefined, filtro: string) {
  const needle = normalizar(filtro);
  if (!needle) return true;
  return normalizar(valor).includes(needle);
}

type BikeConsulta = {
  id: string;
  marca: string;
  modelo: string;
  ano: number | null;
  tamanho: string | null;
  cor: string | null;
  categoria: string | null;
  condicao: string | null;
  preco_cartao: string;
  preco_pix: string | null;
  link: string;
};

/**
 * Conta bikes por um campo, para o SPRINT entender o estoque inteiro.
 */
function contarPorCampo(
  bikes: LojaBike[],
  campo: "categoria" | "marca" | "condicao",
): Record<string, number> {
  return bikes.reduce<Record<string, number>>((acc, bike) => {
    const chave = String(bike[campo] || "Não informado").trim() || "Não informado";
    acc[chave] = (acc[chave] || 0) + 1;
    return acc;
  }, {});
}

/**
 * Monta o item público de uma bike para a tool do SPRINT.
 */
function mapearBikeConsulta(bike: LojaBike): BikeConsulta {
  const preco = precoVitrine({
    normal: bike.valor_proposto,
    promocional: bike.valor_promocional,
    valorMercado: bike.valor_mercado,
    descontoPixPct: bike.desconto_pix_pct,
    divideCartao: bike.divide_cartao,
    parcelasMax: bike.parcelas_max,
  });
  return {
    id: bike.id,
    marca: bike.marca,
    modelo: bike.modelo,
    ano: bike.ano,
    tamanho: bike.tamanho,
    cor: bike.cor,
    categoria: bike.categoria,
    condicao: bike.condicao,
    preco_cartao: fmtBrl(preco.cartao),
    preco_pix: preco.pix != null ? fmtBrl(preco.pix) : null,
    link: urlShowroomBike(bike.id),
  };
}

/**
 * Consulta a view pública `loja_bikes`: só bikes visíveis e em estoque.
 * Lê a base inteira e filtra por texto livre, categoria, marca, tamanho e condição.
 */
async function consultarBikes(filtros: ConsultaBikesArgs): Promise<{
  encontradas: BikeConsulta[];
  total: number;
  total_estoque: number;
  resumo_estoque: {
    total: number;
    por_categoria: Record<string, number>;
    por_marca: Record<string, number>;
    por_condicao: Record<string, number>;
  };
  orientacao_resposta: string;
  aviso?: string;
}> {
  const { data, error } = await supabaseAdmin
    .from("loja_bikes")
    .select(
      "id, marca, modelo, ano, tamanho, cor, categoria, condicao, valor_proposto, valor_promocional, valor_mercado, desconto_pix_pct, divide_cartao, parcelas_max",
    )
    .order("marca")
    .order("modelo");

  if (error) {
    console.error("SPRINT consultar_bikes:", error.message);
    return {
      encontradas: [],
      total: 0,
      total_estoque: 0,
      resumo_estoque: {
        total: 0,
        por_categoria: {},
        por_marca: {},
        por_condicao: {},
      },
      orientacao_resposta: "Não foi possível consultar o estoque agora.",
      aviso: "Não foi possível consultar o estoque da loja agora.",
    };
  }

  const rows = (data ?? []) as LojaBike[];
  const busca = normalizar(filtros.busca);
  const lista = rows.filter((bike) => {
    const texto = normalizar(
      [bike.marca, bike.modelo, bike.categoria, bike.tamanho, bike.cor, bike.condicao, bike.ano]
        .filter(Boolean)
        .join(" "),
    );
    if (busca && !texto.includes(busca)) return false;
    if (!bateFiltro(bike.categoria, filtros.categoria ?? "")) return false;
    if (!bateFiltro(bike.marca, filtros.marca ?? "")) return false;
    if (!bateFiltro(bike.tamanho, filtros.tamanho ?? "")) return false;
    if (!bateFiltro(bike.condicao, filtros.condicao ?? "")) return false;
    return true;
  });

  const temFiltro = Boolean(
    busca ||
      normalizar(filtros.categoria) ||
      normalizar(filtros.marca) ||
      normalizar(filtros.tamanho) ||
      normalizar(filtros.condicao),
  );
  const escolhidas = lista.length > 0 ? lista : rows;

  return {
    encontradas: escolhidas.map(mapearBikeConsulta),
    total: lista.length,
    total_estoque: rows.length,
    resumo_estoque: {
      total: rows.length,
      por_categoria: contarPorCampo(rows, "categoria"),
      por_marca: contarPorCampo(rows, "marca"),
      por_condicao: contarPorCampo(rows, "condicao"),
    },
    orientacao_resposta:
      lista.length > LIMITE_BIKES_RESPOSTA
        ? `Há ${lista.length} bikes${temFiltro ? " nesse filtro" : " em estoque"}. Na resposta ao cliente, liste só ${LIMITE_BIKES_RESPOSTA} de forma resumida, diga que há mais e ofereça detalhar alguma.`
        : "Poucas bikes neste resultado: pode detalhar todas as encontradas.",
    aviso:
      temFiltro && lista.length === 0
        ? "Nenhuma bike em estoque com esses filtros. Segue o estoque completo para o cliente escolher; se não couber, oriente a loja ou o WhatsApp."
        : undefined,
  };
}

/**
 * Executa a tool pedida pelo modelo e devolve o output em JSON.
 */
async function executarTool(name: string, rawArgs: string): Promise<string> {
  let args: ConsultaBikesArgs & { busca?: string } = {};
  try {
    args = JSON.parse(rawArgs || "{}") as ConsultaBikesArgs & { busca?: string };
  } catch {
    args = {};
  }

  if (name === TOOL_CONSULTAR_PRECOS) {
    const result = await consultarPrecos(args.busca ?? "");
    return JSON.stringify(result);
  }

  if (name === TOOL_CONSULTAR_BIKES) {
    const result = await consultarBikes(args);
    return JSON.stringify(result);
  }

  return JSON.stringify({
    erro: `Tool desconhecida: ${name}`,
  });
}

/**
 * Extrai o texto final da Responses API.
 */
function extrairTexto(response: ResponsePayload): string {
  if (response.output_text?.trim()) return response.output_text.trim();

  const partes =
    response.output
      ?.filter((item) => item.type === "message")
      .flatMap((item) => item.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .filter(Boolean) ?? [];

  return partes.join("\n\n").trim() || "...";
}

/**
 * Lista as function calls pendentes na resposta do modelo.
 */
function listarFunctionCalls(response: ResponsePayload) {
  return (response.output ?? []).filter(
    (item) => item.type === "function_call" && item.call_id && item.name,
  );
}

/**
 * Cria uma conversation na OpenAI para guardar o histórico do chat.
 */
async function criarConversation(apiKey: string): Promise<string> {
  const conversation = await openai("/conversations", apiKey, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return conversation.id as string;
}

/**
 * Envia uma response vinculada à conversation, com instruções e tools do SPRINT.
 */
async function criarResponse(
  apiKey: string,
  conversationId: string,
  input: unknown,
): Promise<ResponsePayload> {
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  return openai("/responses", apiKey, {
    method: "POST",
    body: JSON.stringify({
      model,
      instructions: SPRINT_INSTRUCTIONS,
      tools: SPRINT_TOOLS,
      conversation: conversationId,
      input,
    }),
  }) as Promise<ResponsePayload>;
}

/**
 * Resolve function calls em loop até o modelo devolver texto ou atingir o limite.
 */
async function completarComTools(
  apiKey: string,
  conversationId: string,
  primeira: ResponsePayload,
): Promise<ResponsePayload> {
  let atual = primeira;

  for (let rodada = 0; rodada < MAX_TOOL_ROUNDS; rodada += 1) {
    const calls = listarFunctionCalls(atual);
    if (!calls.length) return atual;

    const outputs = await Promise.all(
      calls.map(async (call) => ({
        type: "function_call_output",
        call_id: call.call_id,
        output: await executarTool(call.name ?? "", call.arguments ?? "{}"),
      })),
    );

    atual = await criarResponse(apiKey, conversationId, outputs);
  }

  return atual;
}

/**
 * Server function do chat SPRINT (Responses API + Conversations API + tools consultar_precos e consultar_bikes).
 * `threadId` continua no contrato do chat e agora guarda o ID da conversation (`conv_...`).
 */
export const chatWithSprint = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return {
        error: "SPRINT está offline no momento. Tente novamente mais tarde.",
      };
    }

    try {
      const recebido = data.threadId?.trim() || "";
      let conversationId = recebido.startsWith("conv_") ? recebido : "";

      if (!conversationId) {
        conversationId = await criarConversation(apiKey);
      }

      const primeira = await criarResponse(apiKey, conversationId, data.message);
      const final = await completarComTools(apiKey, conversationId, primeira);

      if (final.status && final.status !== "completed") {
        return {
          threadId: conversationId,
          error: `SPRINT não conseguiu responder agora (${final.status}). Tenta de novo?`,
        };
      }

      if (listarFunctionCalls(final).length) {
        return {
          threadId: conversationId,
          error: "SPRINT não conseguiu concluir a consulta agora. Tenta de novo?",
        };
      }

      return { threadId: conversationId, reply: extrairTexto(final) };
    } catch (e) {
      console.error("SPRINT error:", e);
      return {
        error: "Tive um probleminha técnico. Pode tentar de novo?",
      };
    }
  });
