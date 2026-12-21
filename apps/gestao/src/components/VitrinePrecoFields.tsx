import { CurrencyInput } from "@/components/CurrencyInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PARCELAS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export type VitrinePreco = {
  valorPromocional: number | null;
  divideCartao: boolean;
  parcelasMax: number | null;
  descontoPixPct: number;
};

/**
 * Bloco de vitrine: preço promocional, parcelamento no cartão e desconto do Pix.
 * O preço normal continua no campo de venda da ficha.
 */
export function VitrinePrecoFields({
  valor,
  onChange,
  disabled,
}: {
  valor: VitrinePreco;
  onChange: (next: VitrinePreco) => void;
  disabled?: boolean;
}) {
  const set = (parcial: Partial<VitrinePreco>) => onChange({ ...valor, ...parcial });

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1.5">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Valor promocional</Label>
        <CurrencyInput
          disabled={disabled}
          value={valor.valorPromocional ?? ""}
          onChange={(v) => set({ valorPromocional: v === "" ? null : Number(v) })}
        />
        <p className="text-[11px] text-muted-foreground">
          Se for menor que o valor normal, a vitrine risca o normal e mostra o desconto.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Desconto no Pix %</Label>
        <Input
          type="number"
          min={0}
          max={100}
          step="0.01"
          disabled={disabled}
          value={valor.descontoPixPct}
          onChange={(e) => set({ descontoPixPct: e.target.value === "" ? 0 : Number(e.target.value) })}
        />
        <p className="text-[11px] text-muted-foreground">Padrão 3%. Zero esconde o valor no Pix.</p>
      </div>
      <div className="flex items-center gap-3 md:col-span-2">
        <input
          id="divide-cartao"
          type="checkbox"
          disabled={disabled}
          checked={valor.divideCartao}
          onChange={(e) =>
            set({
              divideCartao: e.target.checked,
              parcelasMax: e.target.checked ? valor.parcelasMax ?? 12 : null,
            })
          }
          className="size-4 rounded border-input accent-primary"
        />
        <Label htmlFor="divide-cartao" className="text-sm">
          Divide no cartão
        </Label>
      </div>
      {valor.divideCartao && (
        <div className="space-y-1.5">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Máximo de parcelas</Label>
          <select
            disabled={disabled}
            value={valor.parcelasMax ?? 12}
            onChange={(e) => set({ parcelasMax: Number(e.target.value) })}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          >
            {PARCELAS.map((n) => (
              <option key={n} value={n}>
                {n}x
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
