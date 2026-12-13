import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  Flame,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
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
  { to: "/leads", label: "Leads", icon: Users },
  { to: "/customer-success", label: "Customer Success", icon: HeartHandshake },
  { to: "/reunioes", label: "Histórico de Reuniões", icon: CalendarClock },
  { to: "/biblioteca", label: "Biblioteca", icon: BookOpen },
  { to: "/planos", label: "Planos e Preços", icon: Tag },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function Shell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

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
          <p className="text-xs text-muted-foreground">{me?.isAdmin ? "Administrador" : "Consultor"}</p>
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
