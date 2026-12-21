import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ParceiroBikeForm,
  formDaBike,
  payloadDaBike,
  type BikeParceiroForm,
} from "@/components/parceiro/ParceiroBikeForm";
import { FOTOS_BIKE, type FotoBikeCampo } from "@/lib/parceiro-bike";

export const Route = createFileRoute("/parceiros/$id")({
  component: ParceiroBikePage,
});

/**
 * Ficha da bike do parceiro: edição, fotos e exclusão.
 * Se o id não for dele, a consulta volta vazia por causa do RLS.
 */
function ParceiroBikePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<BikeParceiroForm | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: bike, isLoading } = useQuery({
    queryKey: ["parceiro-bike", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("bikes_estoque").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (bike) setForm(formDaBike(bike));
  }, [bike]);

  /** Salva os dados da ficha, sem mexer nas fotos. */
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.marca.trim() || !form.modelo.trim()) {
      toast.error("Marca e modelo são obrigatórios");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("bikes_estoque").update(payloadDaBike(form)).eq("id", id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Bike atualizada");
    qc.invalidateQueries({ queryKey: ["parceiro-bike", id] });
    qc.invalidateQueries({ queryKey: ["parceiro-bikes"] });
  }

  /** Envia a foto para a pasta da bike e grava a URL pública na ficha. */
  async function enviarFoto(field: FotoBikeCampo, file: File) {
    const path = `${id}/${field}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("bikes-estoque-photos")
      .upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
    if (upErr) {
      toast.error(upErr.message);
      return;
    }
    const { data: pub } = supabase.storage.from("bikes-estoque-photos").getPublicUrl(path);
    const patch =
      field === "foto_completa"
        ? { foto_completa: pub.publicUrl }
        : field === "foto_cambio_frente"
          ? { foto_cambio_frente: pub.publicUrl }
          : field === "foto_cambio_traseiro"
            ? { foto_cambio_traseiro: pub.publicUrl }
            : field === "foto_freio"
              ? { foto_freio: pub.publicUrl }
              : { foto_numero_serie: pub.publicUrl };
    const { error } = await supabase.from("bikes_estoque").update(patch).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Foto enviada");
    qc.invalidateQueries({ queryKey: ["parceiro-bike", id] });
  }

  /** Tira a foto da ficha. O arquivo antigo pode permanecer no armazenamento. */
  async function removerFoto(field: FotoBikeCampo) {
    const patch =
      field === "foto_completa"
        ? { foto_completa: null }
        : field === "foto_cambio_frente"
          ? { foto_cambio_frente: null }
          : field === "foto_cambio_traseiro"
            ? { foto_cambio_traseiro: null }
            : field === "foto_freio"
              ? { foto_freio: null }
              : { foto_numero_serie: null };
    const { error } = await supabase.from("bikes_estoque").update(patch).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["parceiro-bike", id] });
  }

  /** Exclui a bike do parceiro. O espelho em produtos sai junto. */
  async function excluir() {
    if (!confirm("Excluir esta bike?")) return;
    const { error } = await supabase.from("bikes_estoque").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Bike excluída");
    qc.invalidateQueries({ queryKey: ["parceiro-bikes"] });
    navigate({ to: "/parceiros" });
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando…</p>;
  }
  if (!bike || !form) {
    return <p className="text-sm text-muted-foreground">Bike não encontrada.</p>;
  }

  return (
    <form onSubmit={(e) => void salvar(e)} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">
            {bike.marca} {bike.modelo}
          </h2>
          <p className="text-sm text-muted-foreground">Atualize a ficha, as fotos e a publicação no showroom.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void excluir()}>
          Excluir
        </Button>
      </div>

      <ParceiroBikeForm form={form} onChange={setForm} />

      <div className="grid gap-3 sm:grid-cols-2">
        {FOTOS_BIKE.map((foto) => {
          const url = bike[foto.field];
          return (
            <div key={foto.field} className="space-y-2 rounded-xl border p-3">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{foto.label}</p>
              <div className="aspect-[4/3] overflow-hidden rounded-md bg-secondary">
                {url ? <img src={url} alt={foto.label} className="h-full w-full object-cover" /> : null}
              </div>
              <div className="flex gap-2">
                <label className="flex-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void enviarFoto(foto.field, file);
                      e.target.value = "";
                    }}
                  />
                  <span className="inline-flex h-8 w-full cursor-pointer items-center justify-center rounded-md border text-xs">
                    {url ? "Trocar" : "Enviar"}
                  </span>
                </label>
                {url && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => void removerFoto(foto.field)}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Salvando…" : "Salvar alterações"}
        </Button>
      </div>
    </form>
  );
}
