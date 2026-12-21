import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ParceiroBikeForm,
  formBikeVazio,
  payloadDaBike,
} from "@/components/parceiro/ParceiroBikeForm";

export const Route = createFileRoute("/parceiros/nova")({
  component: ParceiroNovaBikePage,
});

/**
 * Cadastro de bike de venda do parceiro.
 * As fotos entram depois, na ficha, porque o arquivo fica na pasta do id da bike.
 */
function ParceiroNovaBikePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState(formBikeVazio);
  const [busy, setBusy] = useState(false);

  /** Grava a bike e abre a ficha para completar fotos. */
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!form.marca.trim() || !form.modelo.trim()) {
      toast.error("Marca e modelo são obrigatórios");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase
      .from("bikes_estoque")
      .insert(payloadDaBike(form))
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      toast.error(error?.message ?? "Não foi possível cadastrar");
      return;
    }
    toast.success("Bike cadastrada");
    qc.invalidateQueries({ queryKey: ["parceiro-bikes"] });
    navigate({ to: "/parceiros/$id", params: { id: data.id } });
  }

  return (
    <form onSubmit={(e) => void salvar(e)} className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold">Nova bike</h2>
        <p className="text-sm text-muted-foreground">Cadastre a bike de venda. As fotos entram na ficha seguinte.</p>
      </div>
      <ParceiroBikeForm form={form} onChange={setForm} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate({ to: "/parceiros" })}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Salvando…" : "Cadastrar bike"}
        </Button>
      </div>
    </form>
  );
}
