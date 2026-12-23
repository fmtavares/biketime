import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MessageCircle, Send, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import sprintMascot from "@/assets/sprint-mascot.png";
import { chatWithSprint } from "@/lib/sprint.functions";

type Msg = { role: "user" | "assistant"; content: string };

type ChatSalvo = {
  open: boolean;
  messages: Msg[];
  threadId: string | null;
  /** Página em que a conversa estava aberta, para não cobrir as fotos da bike. */
  pagina: string;
};

const WELCOME: Msg = {
  role: "assistant",
  content:
    "Oi! Sou o **SPRINT** 🤖 — o assistente da Bike Time. Posso te ajudar com dúvidas sobre a loja, nossos serviços, ou só bater um papo sobre ciclismo. O que rola hoje?",
};

const CHAVE_CHAT = "biketime-sprint-chat";

/**
 * Lê o histórico do chat salvo na sessão do navegador.
 */
function lerChatSalvo(): ChatSalvo | null {
  try {
    const cru = sessionStorage.getItem(CHAVE_CHAT);
    if (!cru) return null;
    const dados = JSON.parse(cru) as Partial<ChatSalvo>;
    if (!Array.isArray(dados.messages) || dados.messages.length === 0) return null;
    const messages = dados.messages.filter(
      (msg): msg is Msg =>
        !!msg &&
        (msg.role === "user" || msg.role === "assistant") &&
        typeof msg.content === "string",
    );
    if (!messages.length) return null;
    return {
      open: Boolean(dados.open),
      messages,
      threadId: typeof dados.threadId === "string" ? dados.threadId : null,
      pagina: typeof dados.pagina === "string" ? dados.pagina : "",
    };
  } catch {
    return null;
  }
}

/**
 * Grava mensagens, sessão e se o chat está aberto, para não perder a conversa.
 */
function salvarChat(dados: ChatSalvo) {
  try {
    sessionStorage.setItem(CHAVE_CHAT, JSON.stringify(dados));
  } catch {
    // Sessão indisponível: o chat segue só em memória.
  }
}

/**
 * Chat flutuante do SPRINT. Mantém o histórico na sessão do navegador
 * para a pessoa ver as fotos da bike e voltar às outras opções.
 */
export function SprintChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [hidratado, setHidratado] = useState(false);
  /** ID da sessão do agente OpenAI (`sess_...`), mantido no campo histórico `threadId`. */
  const [threadId, setThreadId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chat = useServerFn(chatWithSprint);

  // Recupera a conversa se a pessoa saiu para ver a bike e voltou.
  useEffect(() => {
    const salvo = lerChatSalvo();
    if (salvo) {
      const mesmaPagina = !salvo.pagina || salvo.pagina === window.location.pathname;
      setOpen(salvo.open && mesmaPagina);
      setMessages(salvo.messages);
      setThreadId(salvo.threadId);
    }
    setHidratado(true);
  }, []);

  // Mantém o histórico atualizado enquanto a conversa acontece.
  useEffect(() => {
    if (!hidratado) return;
    const salvo = lerChatSalvo();
    salvarChat({
      open,
      messages,
      threadId,
      pagina: open ? window.location.pathname : (salvo?.pagina || window.location.pathname),
    });
  }, [hidratado, open, messages, threadId]);

  // Expose global opener for CTA buttons
  useEffect(() => {
    (window as unknown as { openSprint?: () => void }).openSprint = () =>
      setOpen(true);
  }, []);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Autoscroll
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setLoading(true);
    try {
      const res = await chat({ data: { message: text, threadId } });
      if (res.threadId) setThreadId(res.threadId);
      const reply =
        "error" in res && res.error
          ? `⚠️ ${res.error}`
          : (res as { reply?: string }).reply ?? "...";
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: "⚠️ Falha de conexão. Tente novamente." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Conversar com SPRINT"
          className="fixed bottom-6 right-6 z-50 flex h-16 w-16 items-center justify-center rounded-full shadow-[var(--shadow-neon)] transition-transform hover:scale-110 sprint-pulse"
          style={{ background: "var(--gradient-neon)" }}
        >
          <img
            src={sprintMascot}
            alt=""
            className="h-14 w-14 object-contain drop-shadow-lg"
          />
          <span className="absolute inset-0 rounded-full ring-2 ring-[oklch(0.85_0.18_220/0.6)]" />
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div
          role="dialog"
          aria-label="Chat com SPRINT"
          className="fixed inset-x-0 bottom-0 z-50 flex h-[100dvh] w-full flex-col border border-border bg-background shadow-2xl sm:bottom-6 sm:right-6 sm:left-auto sm:h-[600px] sm:w-[400px] sm:rounded-2xl"
        >
          {/* Header */}
          <header
            className="flex items-center gap-3 rounded-t-2xl px-4 py-3 text-white"
            style={{ background: "var(--gradient-neon)" }}
          >
            <img
              src={sprintMascot}
              alt="SPRINT"
              className="h-10 w-10 rounded-full bg-black/20 object-contain p-0.5"
            />
            <div className="flex-1">
              <div className="font-display text-base font-bold leading-tight">
                SPRINT
              </div>
              <div className="flex items-center gap-1.5 text-xs opacity-90">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                Online · IA da Bike Time
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar"
              className="rounded-full p-1.5 hover:bg-white/20"
            >
              <X size={20} />
            </button>
          </header>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-surface/40 px-4 py-4"
          >
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-background text-foreground"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <div className="sprint-md max-w-none text-sm leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_p:has(>strong:first-child)]:mt-3 [&_p:has(>strong:first-child)]:border-t [&_p:has(>strong:first-child)]:border-border/70 [&_p:has(>strong:first-child)]:pt-3 [&_p:first-child]:mt-0 [&_p:first-child]:border-t-0 [&_p:first-child]:pt-0">
                      <ReactMarkdown
                        components={{
                          /** Parágrafo do chat, com espaço entre blocos de texto. */
                          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
                          /** Lista numerada, usada quando o SPRINT enumera bikes. */
                          ol: ({ children }) => (
                            <ol className="my-2 list-decimal space-y-3 pl-4">{children}</ol>
                          ),
                          /** Lista com marcadores. */
                          ul: ({ children }) => (
                            <ul className="my-2 list-disc space-y-2 pl-4">{children}</ul>
                          ),
                          /** Item de lista com leitura mais folgada. */
                          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                          /** Destaque em negrito, inclusive o título da bike. */
                          strong: ({ children }) => (
                            <strong className="font-semibold text-foreground">{children}</strong>
                          ),
                          /** Link da bike ou da loja: abre em nova aba e preserva o chat. */
                          a: ({ href, children }) => (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline underline-offset-2"
                              onClick={() =>
                                salvarChat({
                                  open: true,
                                  messages,
                                  threadId,
                                  pagina: window.location.pathname,
                                })
                              }
                            >
                              {children}
                            </a>
                          ),
                        }}
                      >
                        {m.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    m.content
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="flex gap-1 rounded-2xl border border-border bg-background px-3.5 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex items-center gap-2 border-t border-border bg-background px-3 py-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pergunta algo ao SPRINT..."
              disabled={loading}
              className="flex-1 rounded-full border border-border bg-surface/60 px-4 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: "var(--gradient-neon)" }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
