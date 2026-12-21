import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bike } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fmtPrecoParceiro, rotuloStatusBike } from "@/lib/parceiro-bike";

export const Route = createFileRoute("/parceiros/")({
  component: ParceiroBikesPage,
});

/**
 * Lista só as bikes de venda do parceiro logado. O banco já filtra pelo parceiro_id.
 */
function ParceiroBikesPage() {
  const { data: bikes = [], isLoading } = useQuery({
    queryKey: ["parceiro-bikes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bikes_estoque")
        .select("id, marca, modelo, status, valor_proposto, visivel_ecommerce, foto_completa, tamanho, ano")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Minhas bikes</h2>
          <p className="text-sm text-muted-foreground">{bikes.length} bikes de venda</p>
        </div>
        <Button asChild>
          <Link to="/parceiros/nova">Nova bike</Link>
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : bikes.length === 0 ? (
        <div className="rounded-xl border py-12 text-center text-muted-foreground">
          Nenhuma bike cadastrada ainda.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {bikes.map((b) => (
            <Link
              key={b.id}
              to="/parceiros/$id"
              params={{ id: b.id }}
              className="flex gap-3 rounded-xl border p-3 hover:bg-secondary/40"
            >
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary">
                {b.foto_completa ? (
                  <img src={b.foto_completa} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Bike className="size-6 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-semibold">
                  {b.marca} {b.modelo}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[b.ano, b.tamanho, rotuloStatusBike(b.status)].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-sm">{fmtPrecoParceiro(b.valor_proposto)}</p>
                <p className="text-xs text-muted-foreground">
                  {b.visivel_ecommerce ? "No showroom" : "Fora do showroom"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
