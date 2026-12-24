import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoVitrine, urlShowroomBike, type LojaBike } from "@/lib/loja";

const inputSchema = z.object({
  message: z.string().min(1).max(4000),
  threadId: z.string().optional().nullable(),
});

const OPENAI_BASE = "https://api.openai.com/v1";
const DEFAULT_AGENT_ID = "agent_6b2c1e6f9fc08191809053efda71e8de";
const DEFAULT_VECTOR_STORE_ID = "vs_6b2c1f645398819186b8bf718555a9bd";
const TOOL_CONSULTAR_PRECOS = "consultar_precos";
const TOOL_CONSULTAR_BIKES = "consultar_bikes";
const TOOL_CONSULTAR_SERVICOS = "consultar_servicos";
const MAX_TOOL_ROUNDS = 4;
const LIMITE_BIKES_RESPOSTA = 5;
const LIMITE_TRECHOS_SERVICO = 5;
const POLL_INTERVAL_MS = 800;
const SESSION_TIMEOUT_MS = 55000;

const HEADERS_BASE = (key: string) => ({
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
});

/**
 * Regras operacionais do site. São anexadas às instruções do agente salvo
 * para o SPRINT usar as tools locais de serviços, preços e estoque.
 */
const SPRINT_REGRAS_SITE = `## Integrações do site Bike Time

Você está no chat do site. Use as tools abaixo antes de responder dados comerciais.

- Para explicar o que um serviço inclui, como funciona ou o que contempla, chame consultar_servicos com um termo de busca.
- Use os trechos devolvidos por consultar_servicos. Não invente etapas, itens inclusos ou condições do serviço.
- Para valores de serviço, chame consultar_precos. Use somente os valores devolvidos pela tool.
- A base de serviços descreve o atendimento; o preço oficial vem só de consultar_precos.
- Para bikes à venda, estoque, marca, modelo, tamanho ou preço de bicicleta, chame consultar_bikes.
- A tool consulta a base inteira do showroom. Use o total e o resumo devolvidos.
- Informe somente as bikes devolvidas por consultar_bikes. Não invente estoque, tamanho ou preço de bike.
- Se o cliente pedir uma bike específica, detalhe essa bike: marca, modelo, ano, tamanho, cor, categoria, condição, preço e link.
- Se a pergunta for uma listagem e houver mais de 5 bikes, mostre só 5 de forma resumida (marca, modelo, tamanho e preço).
- Em listagem com mais de uma bike, separe cada bike em um bloco, com uma linha em branco entre um bloco e outro.
- O título de cada bike deve ficar em negrito, por exemplo: **3. Felt VR Advanced 105**.
- Em cada bloco, logo abaixo do preço, coloque o link das fotos daquela bike, no formato [Ver fotos](url), usando o link devolvido por consultar_bikes. Não junte os links depois da lista.
- Não monte tabela de recomendação por perfil e não escolha uma bike vencedora enquanto o cliente não disser o orçamento e a prioridade, como performance, custo ou conforto.
- Depois diga quantas bikes existem no total, que há mais opções e que você pode detalhar alguma se o cliente quiser.
- Se a tool não encontrar a bike pedida, diga isso e ofereça o resumo do estoque, com o link da loja.
- Agendamento e orçamento de oficina devem ser encaminhados ao WhatsApp da oficina/loja 11 96168-0346.
- Compra de bike ou produto deve ser encaminhada ao telefone de vendas 11 98659-3003.
- Não peça senha, dados de cartão ou documentos.
- Respostas curtas, em markdown simples quando ajudar a leitura.`;

const SPRINT_TOOLS = [
  {
    type: "function",
    name: TOOL_CONSULTAR_SERVICOS,
    description:
      "Consulta a base oficial de serviços da Bike Time no vector store. Use quando o cliente perguntar o que é, o que inclui, como funciona ou quais etapas tem um serviço da oficina.",
    parameters: {
      type: "object",
      properties: {
        busca: {
          type: "string",
          description:
            "Termo de busca, por exemplo: revisão premium, bike fit, lavagem, delivery, montagem.",
        },
      },
      required: ["busca"],
      additionalProperties: false,
    },
  },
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

type AgentSession = {
  id?: string;
  status?: string;
  error?: string | { message?: string } | null;
  required_actions?: AgentRequiredAction[];
};

type AgentRequiredAction = {
  type?: string;
  call_id?: string;
  name?: string;
  arguments?: unknown;
  turn_id?: string;
};

type AgentSessionItem = {
  type?: string;
  role?: string;
  phase?: string | null;
  content?: Array<{ type?: string; text?: string }> | string;
};

/**
 * Lê o ID do agente salvo, com fallback para o SprintBot da Bike Time.
 */
function agentId() {
  return process.env.OPENAI_AGENT_ID?.trim() || DEFAULT_AGENT_ID;
}

/**
 * Lê o ID do vector store de serviços, com fallback para BikeTimeServicos.
 */
function vectorStoreId() {
  return process.env.OPENAI_VECTOR_STORE_ID?.trim() || DEFAULT_VECTOR_STORE_ID;
}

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
  if (res.status === 204) return {};
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}

/**
 * Chama a Agents API, que exige o header beta `OpenAI-Beta: agents=v1`.
 */
async function openaiAgents(path: string, key: string, init?: RequestInit) {
  return openai(path, key, {
    ...init,
    headers: {
      "OpenAI-Beta": "agents=v1",
      ...(init?.headers ?? {}),
    },
  });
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
 * Espera um intervalo curto entre consultas de status da sessão.
 */
function esperar(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Converte os argumentos da function call para JSON em texto.
 */
function argumentosTool(raw: unknown): string {
  if (typeof raw === "string") return raw || "{}";
  if (raw && typeof raw === "object") return JSON.stringify(raw);
  return "{}";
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
 * Busca trechos da base de serviços no vector store da OpenAI.
 * A Agents API não aceita file_search nativo; a tool roda no servidor do site.
 */
async function consultarServicos(
  apiKey: string,
  busca: string,
): Promise<{
  encontrados: Array<{ arquivo: string; score: number; trecho: string }>;
  total: number;
  aviso?: string;
}> {
  const q = busca.trim();
  if (!q) {
    return {
      encontrados: [],
      total: 0,
      aviso: "Informe um termo de busca (ex.: revisão premium, lavagem).",
    };
  }

  try {
    const result = await openai(`/vector_stores/${vectorStoreId()}/search`, apiKey, {
      method: "POST",
      body: JSON.stringify({
        query: q,
        max_num_results: LIMITE_TRECHOS_SERVICO,
        rewrite_query: true,
      }),
    });

    const hits = Array.isArray(result.data) ? result.data : [];
    const encontrados = hits
      .map((hit: { filename?: string; score?: number; content?: Array<{ text?: string }> }) => ({
        arquivo: hit.filename || "servicos-bike-time",
        score: Number(hit.score) || 0,
        trecho: (hit.content ?? [])
          .map((parte) => parte.text ?? "")
          .filter(Boolean)
          .join("\n")
          .trim(),
      }))
      .filter((hit: { trecho: string }) => hit.trecho);

    return {
      encontrados,
      total: encontrados.length,
      aviso:
        encontrados.length === 0
          ? "Nenhum trecho encontrado na base de serviços. Oriente o WhatsApp se o cliente precisar de detalhe."
          : undefined,
    };
  } catch (e) {
    console.error("SPRINT consultar_servicos:", e);
    return {
      encontrados: [],
      total: 0,
      aviso: "Não foi possível consultar a base de serviços agora.",
    };
  }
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
 * Consulta a view pública `loja_bikes`, só as bikes em estoque.
 * Bikes vendidas ficam no showroom para encomenda, mas o SPRINT não as oferece como estoque.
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
      "id, marca, modelo, ano, tamanho, cor, categoria, condicao, valor_proposto, valor_promocional, valor_mercado, desconto_pix_pct, divide_cartao, parcelas_max, status",
    )
    .eq("status", "em_estoque")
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
        ? `Há ${lista.length} bikes${temFiltro ? " nesse filtro" : " em estoque"}. Na resposta ao cliente, liste só ${LIMITE_BIKES_RESPOSTA} de forma resumida, diga que há mais e ofereça detalhar alguma. Separe cada bike em um bloco, com linha em branco entre elas, coloque o título em negrito e o link [Ver fotos](url) dentro do bloco daquela bike. Não monte tabela de recomendação enquanto o cliente não disser a prioridade.`
        : "Poucas bikes neste resultado: pode detalhar todas as encontradas. Se listar mais de uma, separe os blocos com linha em branco, coloque o título em negrito e o link [Ver fotos](url) dentro do bloco daquela bike. Não monte tabela de recomendação enquanto o cliente não disser a prioridade.",
    aviso:
      temFiltro && lista.length === 0
        ? "Nenhuma bike em estoque com esses filtros. Segue o estoque completo para o cliente escolher; se não couber, oriente a loja ou o WhatsApp."
        : undefined,
  };
}

/**
 * Executa a tool pedida pelo agente e devolve o output em JSON.
 */
async function executarTool(apiKey: string, name: string, rawArgs: string): Promise<string> {
  let args: ConsultaBikesArgs & { busca?: string } = {};
  try {
    args = JSON.parse(rawArgs || "{}") as ConsultaBikesArgs & { busca?: string };
  } catch {
    args = {};
  }

  if (name === TOOL_CONSULTAR_SERVICOS) {
    const result = await consultarServicos(apiKey, args.busca ?? "");
    return JSON.stringify(result);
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
 * Busca o agente salvo para reaproveitar as instruções oficiais do SprintBot.
 */
async function carregarAgente(apiKey: string): Promise<{ instructions?: string | null }> {
  return openaiAgents(`/agents/${agentId()}`, apiKey, { method: "GET" });
}

/**
 * Monta as tools e as instruções da sessão: agente salvo + regras do site.
 */
async function configSessao(apiKey: string) {
  let instrucoes = SPRINT_REGRAS_SITE;
  try {
    const agente = await carregarAgente(apiKey);
    const base = String(agente.instructions || "").trim();
    if (base) instrucoes = `${base}\n\n${SPRINT_REGRAS_SITE}`;
  } catch (e) {
    console.error("SPRINT carregar agente:", e);
  }

  return {
    instructions: instrucoes,
    tools: SPRINT_TOOLS,
  };
}

/**
 * Cria uma sessão do agente salvo e envia a primeira mensagem do cliente.
 */
async function criarSessao(apiKey: string, message: string): Promise<AgentSession> {
  const agent = await configSessao(apiKey);
  return openaiAgents("/agents/sessions", apiKey, {
    method: "POST",
    body: JSON.stringify({
      agent_id: agentId(),
      agent,
      environment: { type: "none" },
      input: message,
    }),
  }) as Promise<AgentSession>;
}

/**
 * Lê o estado atual da sessão do agente.
 */
async function lerSessao(apiKey: string, sessionId: string): Promise<AgentSession> {
  return openaiAgents(`/agents/sessions/${sessionId}`, apiKey, {
    method: "GET",
  }) as Promise<AgentSession>;
}

/**
 * Envia eventos para a sessão: nova mensagem ou resultado de tool.
 */
async function enviarEventos(apiKey: string, sessionId: string, events: unknown[]) {
  await openaiAgents(`/agents/sessions/${sessionId}/events`, apiKey, {
    method: "POST",
    body: JSON.stringify({ events }),
  });
}

/**
 * Envia a próxima mensagem do cliente para uma sessão já existente.
 */
async function enviarMensagem(apiKey: string, sessionId: string, message: string) {
  await enviarEventos(apiKey, sessionId, [
    {
      type: "agent.session.input.message",
      input: [
        {
          role: "user",
          content: [{ type: "input_text", text: message }],
        },
      ],
    },
  ]);
}

/**
 * Aguarda a sessão sair de `in_progress` ou estourar o tempo limite.
 */
async function aguardarSessao(apiKey: string, sessionId: string): Promise<AgentSession> {
  const inicio = Date.now();
  let sessao = await lerSessao(apiKey, sessionId);

  while (sessao.status === "in_progress" && Date.now() - inicio < SESSION_TIMEOUT_MS) {
    await esperar(POLL_INTERVAL_MS);
    sessao = await lerSessao(apiKey, sessionId);
  }

  return sessao;
}

/**
 * Depois de enviar mensagem ou resultado de tool, espera o turno novo sair de `idle`.
 * Sem isso, a sessão ainda pode devolver a resposta anterior.
 */
async function aguardarInicioTurno(apiKey: string, sessionId: string): Promise<AgentSession> {
  const inicio = Date.now();
  let sessao = await lerSessao(apiKey, sessionId);

  while (sessao.status === "idle" && Date.now() - inicio < 8000) {
    await esperar(POLL_INTERVAL_MS);
    sessao = await lerSessao(apiKey, sessionId);
  }

  return sessao;
}

/**
 * Depois de devolver o resultado da tool, espera a sessão deixar `requires_action`.
 */
async function aguardarSaidaTools(apiKey: string, sessionId: string): Promise<AgentSession> {
  const inicio = Date.now();
  let sessao = await lerSessao(apiKey, sessionId);

  while (sessao.status === "requires_action" && Date.now() - inicio < 8000) {
    await esperar(POLL_INTERVAL_MS);
    sessao = await lerSessao(apiKey, sessionId);
  }

  return sessao;
}

/**
 * Lista as function calls pendentes na sessão.
 */
function listarFunctionCalls(sessao: AgentSession) {
  return (sessao.required_actions ?? []).filter(
    (acao) => acao.type === "function_call" && acao.call_id && acao.name && acao.turn_id,
  );
}

/**
 * Executa as tools pedidas e devolve os resultados para a sessão.
 */
async function resolverTools(apiKey: string, sessionId: string, sessao: AgentSession) {
  const calls = listarFunctionCalls(sessao);
  let bikes: BikeConsulta[] = [];
  const events = await Promise.all(
    calls.map(async (call) => {
      const output = await executarTool(apiKey, call.name ?? "", argumentosTool(call.arguments));
      if (call.name === TOOL_CONSULTAR_BIKES) {
        try {
          const dados = JSON.parse(output) as { encontradas?: BikeConsulta[] };
          if (Array.isArray(dados.encontradas)) bikes = dados.encontradas;
        } catch {
          bikes = [];
        }
      }
      return {
        type: "agent.session.input.tool_result",
        call_id: call.call_id,
        turn_id: call.turn_id,
        success: true,
        output,
      };
    }),
  );
  await enviarEventos(apiKey, sessionId, events);
  return bikes;
}

/**
 * Diz se a linha é o link das fotos de uma bike.
 */
function ehLinkFotosBike(linha: string) {
  const texto = linha
    .trim()
    .replace(/^[-*•]\s+/, "")
    .replace(/^[📸🚲]\s*/, "");
  if (!texto || /wa\.me|whatsapp/i.test(texto)) return false;
  if (/https?:\/\/(?:www\.)?biketime\.com\.br\/loja\//i.test(texto)) return true;
  return /^(?:\[)?ver\s+(?:as\s+)?(?:fotos|bicicleta|bike|detalhes)\b/i.test(texto);
}

/**
 * Diz se a linha parece detalhe de uma bike na listagem do chat.
 */
function ehDetalheBike(linha: string) {
  const texto = linha.trim().replace(/^[-*•]\s+/, "");
  if (!texto) return false;
  return (
    /^(ano|tamanho|tam\.?|cor|categoria|condi[cç][aã]o|cart[aã]o|pix|ver bicicleta)\b/i.test(texto) ||
    /\|/.test(texto) ||
    /r\$\s*\d/i.test(texto) ||
    /^\[?ver /i.test(texto) ||
    /^https?:/i.test(texto) ||
    ehLinkFotosBike(texto)
  );
}

/**
 * Diz se a linha abre o bloco de recomendação por perfil.
 */
function ehInicioRecomendacao(linha: string) {
  return /recomenda[cç][aã]o por perfil|minha recomenda[cç][aã]o|🏆/i.test(linha);
}

/**
 * Diz se a linha faz parte de uma tabela markdown, inclusive quando veio achatada.
 */
function ehLinhaTabela(linha: string) {
  const texto = linha.trim();
  return texto.includes("|") && texto.split("|").length >= 3;
}

/**
 * Coloca o título da bike em negrito, sem duplicar a marcação.
 */
function negritoTituloBike(linha: string) {
  const titulo = linha.trim().replace(/\*\*/g, "");
  return `**${titulo}**`;
}

/**
 * Reconhece o título numerado da bike, com ou sem negrito.
 */
function ehTituloBike(linha: string) {
  return /^\s*(?:\*\*)?\d+\.\s+\S+/.test(linha);
}

/**
 * Tira marcador de lista do detalhe, para o bloco da bike não virar bolinha.
 */
function limparDetalheBike(linha: string) {
  return linha.trim().replace(/^[-*•]\s+/, "");
}

/**
 * Formata um bloco de bike: título em negrito e detalhes em linhas separadas.
 */
function formatarBlocoBike(linhas: string[]) {
  const [titulo, ...resto] = linhas;
  const detalhes = resto.map(limparDetalheBike).filter(Boolean);
  if (!detalhes.length) return negritoTituloBike(titulo);
  return `${negritoTituloBike(titulo)}\n\n${detalhes.join("  \n")}`;
}

/**
 * Tira do rodapé a tabela de recomendação por perfil, que confunde a leitura.
 */
function removerRecomendacaoPerfil(linhas: string[]) {
  const saida: string[] = [];
  let pulando = false;

  for (const linha of linhas) {
    if (ehInicioRecomendacao(linha)) {
      pulando = true;
      continue;
    }
    if (pulando) {
      if (!linha.trim() || ehLinhaTabela(linha) || ehInicioRecomendacao(linha)) continue;
      pulando = false;
    }
    if (ehLinhaTabela(linha) && /objetivo|indica[cç][aã]o|perfil/i.test(linha)) continue;
    saida.push(linha);
  }

  return saida;
}

/**
 * Recoloca no bloco de cada bike o comentário e o link das fotos,
 * quando o modelo jogou esses links para depois da lista.
 */
function recolherLinksNosBlocos(blocos: string[][], rodape: string[]) {
  const grupos: { comentario: string[]; link: string }[] = [];
  const resto: string[] = [];
  let comentario: string[] = [];
  let lendoRodapeFinal = false;

  for (const linha of rodape) {
    if (lendoRodapeFinal) {
      resto.push(linha);
      continue;
    }

    if (ehLinkFotosBike(linha)) {
      grupos.push({ comentario, link: limparDetalheBike(linha) });
      comentario = [];
      continue;
    }

    if (!linha.trim()) continue;

    if (grupos.length >= blocos.length) {
      lendoRodapeFinal = true;
      resto.push(linha);
      continue;
    }

    comentario.push(linha);
  }

  if (comentario.length) resto.unshift(...comentario);

  if (grupos.length !== blocos.length) {
    return { blocos, rodape };
  }

  const blocosComLink = blocos.map((bloco, i) => {
    const jaTemLink = bloco.some((linha) => ehLinkFotosBike(linha));
    const extra = [
      ...grupos[i].comentario,
      ...(jaTemLink ? [] : [grupos[i].link]),
    ];
    return extra.length ? [...bloco, ...extra] : bloco;
  });

  return { blocos: blocosComLink, rodape: resto };
}

/**
 * Pontua o quanto o título do bloco combina com a bike consultada.
 */
function pontuarBikeNoTitulo(titulo: string, bike: BikeConsulta) {
  const texto = normalizar(titulo);
  const marca = normalizar(bike.marca);
  const modelo = normalizar(bike.modelo);
  let pontos = 0;
  if (marca && texto.includes(marca)) pontos += 2;
  if (modelo && texto.includes(modelo)) pontos += 5;
  else {
    for (const parte of modelo.split(/\s+/).filter((item) => item.length > 2)) {
      if (texto.includes(parte)) pontos += 1;
    }
  }
  if (bike.ano && texto.includes(String(bike.ano))) pontos += 1;
  return pontos;
}

/**
 * Garante o link real das fotos dentro do bloco da bike correspondente.
 */
function garantirLinksNosBlocos(blocos: string[][], bikes: BikeConsulta[]) {
  if (!bikes.length) return blocos;
  const usadas = new Set<string>();

  return blocos.map((bloco) => {
    const candidatas = bikes
      .filter((bike) => !usadas.has(bike.id))
      .map((bike) => ({ bike, pontos: pontuarBikeNoTitulo(bloco[0] ?? "", bike) }))
      .sort((a, b) => b.pontos - a.pontos);
    const escolhida = candidatas[0];
    if (!escolhida || escolhida.pontos < 2) return bloco;
    usadas.add(escolhida.bike.id);

    const semLinkSolto = bloco.filter((linha, indice) => {
      if (indice === 0) return true;
      const texto = limparDetalheBike(linha);
      const temUrl = /https?:\/\//i.test(texto);
      return !(ehLinkFotosBike(texto) && !temUrl);
    });
    const jaTemUrl = semLinkSolto.some((linha) =>
      /https?:\/\/(?:www\.)?biketime\.com\.br\/loja\//i.test(linha),
    );
    if (jaTemUrl) return semLinkSolto;
    return [...semLinkSolto, `[Ver fotos](${escolhida.bike.link})`];
  });
}

/**
 * Tira do rodapé links de fotos que já foram colocados nos blocos.
 */
function limparLinksSoltos(linhas: string[]) {
  return linhas.filter((linha) => !ehLinkFotosBike(linha));
}

/**
 * Quando o SPRINT lista mais de uma bike, separa os blocos e destaca o título.
 * Isso evita a listagem colada, difícil de ler no chat.
 */
function formatarListaBikesChat(texto: string, bikes: BikeConsulta[] = []) {
  const linhas = texto.split(/\r?\n/);
  const titulos = linhas.filter((linha) => ehTituloBike(linha));
  const pareceListaBike =
    titulos.length >= 2 && /cart[aã]o|pix|ver bicicleta|r\$\s*\d/i.test(texto);
  if (!pareceListaBike) return texto;

  const intro: string[] = [];
  const blocos: string[][] = [];
  const rodape: string[] = [];
  let atual: string[] = [];
  let viuItem = false;
  let fechouLista = false;

  for (const linha of linhas) {
    if (ehTituloBike(linha)) {
      if (atual.length) blocos.push(atual);
      atual = [linha];
      viuItem = true;
      fechouLista = false;
      continue;
    }

    if (!viuItem) {
      intro.push(linha);
      continue;
    }

    if (fechouLista) {
      rodape.push(linha);
      continue;
    }

    if (!linha.trim()) {
      if (atual.length > 1) fechouLista = true;
      continue;
    }

    if (ehDetalheBike(linha) || atual.length === 1) {
      atual.push(linha);
      continue;
    }

    fechouLista = true;
    rodape.push(linha);
  }

  if (atual.length) blocos.push(atual);
  if (blocos.length < 2) return texto;

  const recolhido = recolherLinksNosBlocos(blocos, rodape);
  const blocosComLink = garantirLinksNosBlocos(recolhido.blocos, bikes);
  const rodapeLimpo = removerRecomendacaoPerfil(limparLinksSoltos(recolhido.rodape));

  return [
    intro.join("\n").trim(),
    blocosComLink.map(formatarBlocoBike).join("\n\n"),
    rodapeLimpo.join("\n").trim(),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Extrai o texto da última resposta final do agente.
 */
async function extrairResposta(apiKey: string, sessionId: string): Promise<string> {
  const items = await openaiAgents(
    `/agents/sessions/${sessionId}/items?order=desc&limit=20`,
    apiKey,
    { method: "GET" },
  );
  const lista = (items.data ?? []) as AgentSessionItem[];
  const mensagem = lista.find(
    (item) =>
      item.type === "message" &&
      item.role === "assistant" &&
      (item.phase === "final_answer" || item.phase == null),
  );

  if (!mensagem) return "...";
  if (typeof mensagem.content === "string") return mensagem.content.trim() || "...";

  const texto = (mensagem.content ?? [])
    .filter((parte) => parte.type === "output_text" || parte.text)
    .map((parte) => parte.text ?? "")
    .filter(Boolean)
    .join("\n\n")
    .trim();

  return texto || "...";
}

/**
 * Conduz a sessão até a resposta: espera o turno, resolve tools e lê o texto.
 */
async function completarSessao(
  apiKey: string,
  sessionId: string,
): Promise<{ sessao: AgentSession; bikes: BikeConsulta[] }> {
  let sessao = await aguardarSessao(apiKey, sessionId);
  let bikes: BikeConsulta[] = [];

  for (let rodada = 0; rodada < MAX_TOOL_ROUNDS; rodada += 1) {
    if (sessao.status !== "requires_action") return { sessao, bikes };
    if (!listarFunctionCalls(sessao).length) return { sessao, bikes };
    const bikesRodada = await resolverTools(apiKey, sessionId, sessao);
    if (bikesRodada.length) bikes = bikesRodada;
    sessao = await aguardarSaidaTools(apiKey, sessionId);
    sessao = await aguardarSessao(apiKey, sessionId);
  }

  return { sessao, bikes };
}

/**
 * Server function do chat SPRINT.
 * Chama o agente salvo SprintBot, consulta serviços no vector store e mantém
 * as tools locais de preço e estoque. `threadId` guarda o ID da sessão (`sess_...`).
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
      let sessionId = recebido.startsWith("sess_") ? recebido : "";
      let sessao: AgentSession | null = null;

      if (sessionId) {
        try {
          sessao = await lerSessao(apiKey, sessionId);
          if (sessao.status === "in_progress") {
            sessao = await aguardarSessao(apiKey, sessionId);
          }
          await enviarMensagem(apiKey, sessionId, data.message);
          await aguardarInicioTurno(apiKey, sessionId);
        } catch (e) {
          console.error("SPRINT sessão anterior indisponível:", e);
          sessionId = "";
        }
      }

      if (!sessionId) {
        sessao = await criarSessao(apiKey, data.message);
        sessionId = String(sessao.id || "");
      }

      if (!sessionId) {
        return { error: "SPRINT não conseguiu iniciar a conversa agora. Tenta de novo?" };
      }

      const { sessao: final, bikes } = await completarSessao(apiKey, sessionId);

      if (final.status === "in_progress") {
        return {
          threadId: sessionId,
          error: "SPRINT ainda está pensando. Tenta de novo em instantes?",
        };
      }

      if (final.status && final.status !== "idle") {
        return {
          threadId: sessionId,
          error: `SPRINT não conseguiu responder agora (${final.status}). Tenta de novo?`,
        };
      }

      if (listarFunctionCalls(final).length) {
        return {
          threadId: sessionId,
          error: "SPRINT não conseguiu concluir a consulta agora. Tenta de novo?",
        };
      }

      return {
        threadId: sessionId,
        reply: formatarListaBikesChat(await extrairResposta(apiKey, sessionId), bikes),
      };
    } catch (e) {
      console.error("SPRINT error:", e);
      return {
        error: "Tive um probleminha técnico. Pode tentar de novo?",
      };
    }
  });
