import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * Bloco com botão para esconder ou mostrar o conteúdo.
 * Esconder não apaga o filtro já escolhido.
 */
export function BlocoRecolhivel({
  titulo,
  aberto,
  onToggle,
  children,
}: {
  titulo: string;
  aberto: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={aberto}
          aria-label={aberto ? "Esconder" : "Mostrar"}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border"
        >
          {aberto ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>
      {aberto ? children : null}
    </section>
  );
}
