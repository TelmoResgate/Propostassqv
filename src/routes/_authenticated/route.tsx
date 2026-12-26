import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  Clock,
  Flame,
  HeartHandshake,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageSquareQuote,
  Plus,
  Settings,
  Tag,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: Shell,
});

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/estatisticas", label: "Estatísticas & Radar", icon: BarChart3 },
  { to: "/prioridades", label: "Prioridades", icon: Flame },
  { to: "/tarefas", label: "Tarefas", icon: ListTodo },
  { to: "/leads", label: "Leads", icon: Users },
  { to: "/customer-success", label: "Customer Success", icon: HeartHandshake },
  { to: "/reunioes", label: "Histórico de Reuniões", icon: CalendarClock },
  { to: "/objecoes", label: "Objeções", icon: MessageSquareQuote },
  { to: "/biblioteca", label: "Biblioteca", icon: BookOpen },
  { to: "/planos", label: "Planos e Preços", icon: Tag },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function Shell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground animate-pulse">A verificar credenciais…</p>
      </div>
    );
  }

  // Utilizador registado mas sem role atribuída (Pendente)
  if (me && me.isPending) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
        <div className="mx-auto max-w-md space-y-4 rounded-3xl border border-border bg-card p-8 shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Registo Concluído</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            A sua conta <strong className="text-foreground">{me.user.email}</strong> foi criada com sucesso, mas ainda
            se encontra <strong>pendente de aprovação</strong> pelo Administrador.
          </p>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-600 dark:text-amber-400">
            Assim que a sua conta for validada pela equipa SQV, terá acesso imediato à biblioteca comercial e às suas
            apresentações.
          </div>
          <div className="pt-2">
            <Button variant="outline" onClick={signOut} className="w-full gap-2">
              <LogOut className="h-4 w-4" /> Terminar sessão
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <div className="flex h-14 items-center justify-between border-b border-border px-4 md:hidden">
        <Link to="/dashboard" className="font-display font-bold">
          SQV <span className="text-primary">Sales Studio</span>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X /> : <Menu />}
        </Button>
      </div>
      <aside
        className={cn(
          "top-0 h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 md:sticky md:flex",
          menuOpen ? "fixed z-50 flex" : "hidden",
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-2 top-2 md:hidden"
          onClick={() => setMenuOpen(false)}
          aria-label="Fechar navegação"
        >
          <X />
        </Button>
        <Link to="/dashboard" className="px-2 py-3 font-display text-xl font-bold">
          SQV <span className="text-primary">Sales Studio</span>
        </Link>
        <Link
          to="/nova"
          className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold uppercase tracking-wide text-primary-foreground shadow-[var(--shadow-glow)] transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Nova Apresentação
        </Link>
        <nav className="mt-6 space-y-1">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-sidebar-foreground/80 transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-primary font-semibold" }}
            >
              <n.icon className="h-4 w-4" /> {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-xl border border-sidebar-border p-3">
          <p className="truncate text-sm font-semibold">{me?.profile?.full_name ?? "…"}</p>
          <p className="text-xs text-muted-foreground">
            {me?.isAdmin ? "Administrador" : me?.isTeamLeader ? "Team Leader" : "Consultor"}
          </p>
          <button
            onClick={signOut}
            className="mt-3 flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" /> Terminar sessão
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-[image:var(--gradient-stage)] px-4 py-6 md:px-10 md:py-10">
        <Outlet />
      </main>
    </div>
  );
}
