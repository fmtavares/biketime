/**
 * Cobrança de produção no ASAAS.
 * A chave fica em ASAAS_API_KEY, só no servidor, sem prefixo VITE_.
 */

const ASAAS_URL = "https://api.asaas.com/v3";

type ClienteAsaas = {
  id: string;
  nome: string;
  email: string | null;
  cpf: string | null;
  whatsapp: string | null;
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  apto: string | null;
  bairro: string | null;
  asaas_customer_id: string | null;
};

type CobrancaAsaas = {
  id: string;
  invoiceUrl: string | null;
  status: string | null;
  pixPayload: string;
  pixImagem: string;
  pixExpira: string | null;
};

/** Chave de produção. Vazia significa que o checkout ainda não pode cobrar. */
function chaveAsaas() {
  return process.env.ASAAS_API_KEY?.trim() || "";
}

/** Só os dígitos, para CPF e telefone. */
function digitos(valor: string | null | undefined) {
  return String(valor ?? "").replace(/\D/g, "");
}

/** Mensagem legível do erro devolvido pelo ASAAS. */
function mensagemAsaas(payload: unknown, status: number) {
  const corpo = payload as { errors?: { description?: string }[]; message?: string } | null;
  const descricao = corpo?.errors?.find((item) => item.description)?.description;
  return descricao || corpo?.message || `ASAAS recusou a cobrança (${status}).`;
}

/**
 * Chama a API de produção.
 * body ausente faz GET. A chave nunca entra no corpo.
 */
async function asaas(caminho: string, body?: unknown) {
  const chave = chaveAsaas();
  if (!chave) throw new Error("Pagamento indisponível: falta a chave do ASAAS no servidor.");
  const resposta = await fetch(`${ASAAS_URL}${caminho}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      access_token: chave,
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(mensagemAsaas(payload, resposta.status));
  return payload as Record<string, unknown>;
}

/**
 * Acha o cliente no ASAAS pelo CPF ou cria um novo.
 * O id fica na ficha para a próxima compra não duplicar o cadastro.
 */
export async function garantirClienteAsaas(cliente: ClienteAsaas) {
  if (cliente.asaas_customer_id) return cliente.asaas_customer_id;
  const cpf = digitos(cliente.cpf);
  const busca = await asaas(`/customers?cpfCnpj=${cpf}`);
  const lista = Array.isArray(busca.data) ? busca.data : [];
  const existente = lista[0] as { id?: string } | undefined;
  if (existente?.id) return existente.id;

  const criado = await asaas("/customers", {
    name: cliente.nome,
    cpfCnpj: cpf,
    email: cliente.email || undefined,
    mobilePhone: digitos(cliente.whatsapp) || undefined,
    postalCode: digitos(cliente.cep) || undefined,
    address: cliente.endereco || undefined,
    addressNumber: cliente.numero || undefined,
    complement: cliente.apto || undefined,
    province: cliente.bairro || undefined,
    externalReference: cliente.id,
    notificationDisabled: false,
  });
  const id = String(criado.id ?? "");
  if (!id) throw new Error("O ASAAS não devolveu o cliente.");
  return id;
}

/**
 * Lê o QR Code e o copia e cola de uma cobrança Pix.
 * O ASAAS às vezes demora um instante para gerar a imagem.
 */
async function lerQrCodePix(paymentId: string) {
  let ultimo = "O ASAAS não devolveu o QR Code do Pix.";
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const dados = await asaas(`/payments/${encodeURIComponent(paymentId)}/pixQrCode`);
      const payload = dados.payload ? String(dados.payload) : "";
      const imagem = dados.encodedImage ? String(dados.encodedImage) : "";
      if (payload && imagem) {
        return {
          payload,
          imagem,
          expira: dados.expirationDate ? String(dados.expirationDate) : null,
        };
      }
    } catch (falha) {
      ultimo = falha instanceof Error ? falha.message : ultimo;
    }
    await new Promise((resolver) => setTimeout(resolver, 700));
  }
  throw new Error(ultimo);
}

/**
 * Abre a cobrança no valor do pedido, somente no Pix.
 * Devolve o QR Code e o copia e cola para mostrar na página da Bike Time.
 */
export async function criarCobrancaAsaas(entrada: {
  customerId: string;
  pedidoId: string;
  numero: number;
  total: number;
}) {
  const criada = await asaas("/payments", {
    customer: entrada.customerId,
    billingType: "PIX",
    value: entrada.total,
    dueDate: new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
    description: `Pedido Bike Time #${entrada.numero}`,
    externalReference: entrada.pedidoId,
  });
  const id = String(criada.id ?? "");
  if (!id) throw new Error("O ASAAS não devolveu a cobrança.");
  const pix = await lerQrCodePix(id);
  const cobranca: CobrancaAsaas = {
    id,
    invoiceUrl: criada.invoiceUrl ? String(criada.invoiceUrl) : null,
    status: criada.status ? String(criada.status) : null,
    pixPayload: pix.payload,
    pixImagem: pix.imagem,
    pixExpira: pix.expira,
  };
  return cobranca;
}
