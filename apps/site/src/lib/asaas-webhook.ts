import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pagamentoRecebido } from "@/lib/asaas-status";

/**
 * Compara o token do webhook sem vazar o tamanho pelo tempo da resposta.
 */
function tokenConfere(recebido: string | null, esperado: string) {
  const encoder = new TextEncoder();
  const a = encoder.encode(recebido ?? "");
  const b = encoder.encode(esperado);
  const tamanho = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < tamanho; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0 && recebido != null;
}

/** Resposta curta em JSON. */
function json(status: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Recebe o aviso do ASAAS em /api/asaas/webhook.
 * GET só confirma que o endereço existe. POST marca o pedido quando o valor confere.
 */
export async function receberWebhookAsaas(request: Request) {
  if (request.method === "GET") return json(200, { ok: true });
  if (request.method !== "POST") return json(405, { ok: false });

  const esperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim() || "";
  if (!esperado) return json(503, { ok: false, error: "Webhook sem token configurado." });
  const recebido = request.headers.get("asaas-access-token");
  if (!tokenConfere(recebido, esperado)) return json(401, { ok: false });

  let corpo: { event?: string; payment?: Record<string, unknown> };
  try {
    corpo = await request.json();
  } catch {
    return json(400, { ok: false });
  }

  const payment = corpo.payment;
  const paymentId = payment?.id ? String(payment.id) : "";
  if (!paymentId) return json(200, { ok: true });

  const db = supabaseAdmin as any;
  const { data: pedido } = await db
    .from("pedidos")
    .select("id, total, pago_em")
    .eq("asaas_payment_id", paymentId)
    .maybeSingle();
  if (!pedido) return json(200, { ok: true });

  const status = payment.status ? String(payment.status) : "";
  const valor = Number(payment.value);
  if (!Number.isFinite(valor) || Math.abs(valor - Number(pedido.total)) > 0.009) {
    await db.from("pedidos").update({ asaas_status: "valor_divergente" }).eq("id", pedido.id);
    return json(200, { ok: true });
  }

  const pago = pagamentoRecebido(status);
  await db
    .from("pedidos")
    .update({
      asaas_status: status || null,
      pago_em: pago ? pedido.pago_em || new Date().toISOString() : null,
    })
    .eq("id", pedido.id);

  return json(200, { ok: true });
}
