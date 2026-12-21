import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/parceiros")({
  head: () => ({
    meta: [
      { title: "Parceiros — BikeTime" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ParceirosLayout,
});

/**
 * Área do parceiro, fora do menu da loja.
 * Sem sessão, mostra o login. Com sessão de parceiro, mostra as bikes dele.
 */
function ParceirosLayout() {
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [estado, setEstado] = useState<"carregando" | "login" | "ok" | "negado">("carregando");
  const [nome, setNome] = useState("");

  useEffect(() => {
    let ativo = true;

    /** Confere se a sessão é de um parceiro ativo. */
    async function conferir() {
      const { data: sess } = await supabase.auth.getSession();
      const uid = sess.session?.user.id;
      if (!uid) {
        if (ativo) setEstado("login");
        return;
      }
      const { data: papeis } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      const ehParceiro = (papeis ?? []).some((r) => r.role === "parceiro");
      if (!ehParceiro) {
        await supabase.auth.signOut();
        if (ativo) setEstado("negado");
        return;
      }
      const { data: parceiro } = await supabase
        .from("parceiros")
        .select("nome, ativo")
        .eq("user_id", uid)
        .maybeSingle();
      if (!parceiro?.ativo) {
        await supabase.auth.signOut();
        if (ativo) setEstado("negado");
        return;
      }
      if (ativo) {
        setNome(parceiro.nome);
        setEstado("ok");
      }
    }

    void conferir();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void conferir();
    });
    return () => {
      ativo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  /** Encerra a sessão do parceiro e volta ao login desta página. */
  async function sair() {
    await supabase.auth.signOut();
    setEstado("login");
    navigate({ to: "/parceiros" });
  }

  if (estado === "carregando") {
    return <p className="p-8 text-center text-muted-foreground">Carregando…</p>;
  }

  if (estado === "login" || estado === "negado") {
    return <LoginParceiro negado={estado === "negado"} onEntrou={() => setEstado("carregando")} />;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Bike Time</p>
            <h1 className="font-display text-lg font-bold">Área do parceiro</h1>
            <p className="text-sm text-muted-foreground">{nome}</p>
          </div>
          <div className="flex items-center gap-2">
            {path !== "/parceiros" && path !== "/parceiros/" && (
              <Button asChild variant="outline" size="sm">
                <Link to="/parceiros" activeOptions={{ exact: true }}>
                  Minhas bikes
                </Link>
              </Button>
            )}
            {path !== "/parceiros/cupons" && (
              <Button asChild variant="outline" size="sm">
                <Link to="/parceiros/cupons">Meus cupons</Link>
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => void sair()}>
              Sair
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Login exclusivo do parceiro. Conta de cliente ou da equipe não permanece nesta página.
 */
function LoginParceiro({ negado, onEntrou }: { negado: boolean; onEntrou: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState(
    negado ? "Este acesso não é de um parceiro ativo. Fale com a Bike Time." : "",
  );

  /** Entra e só segue se o papel for parceiro. */
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setAviso("");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        setAviso("E-mail ou senha inválidos");
        return;
      }
      const { data: papeis } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", data.user.id);
      if (!(papeis ?? []).some((r) => r.role === "parceiro")) {
        await supabase.auth.signOut();
        setAviso("Este login não é de parceiro.");
        return;
      }
      onEntrou();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <form onSubmit={(e) => void entrar(e)} className="w-full max-w-sm space-y-4 rounded-xl border p-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Bike Time</p>
          <h1 className="font-display text-2xl font-bold">Parceiros</h1>
          <p className="mt-1 text-sm text-muted-foreground">Entre para cadastrar e atualizar suas bikes de venda.</p>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm" htmlFor="parceiro-email">
            E-mail
          </label>
          <input
            id="parceiro-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm" htmlFor="parceiro-senha">
            Senha
          </label>
          <input
            id="parceiro-senha"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          />
        </div>
        {aviso && <p className="text-sm text-destructive">{aviso}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </div>
  );
}
