import { useState } from "react";
import { MessageCircle, Copy, Sparkles, TrendingDown, Check, ExternalLink, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { Card, btn } from "@/components/kit";
import { computeSalesIntel } from "@/lib/sales-intel";
import type { Lead, Meeting } from "@/lib/queries";

export function SalesIntelCard({ lead, proposal }: { lead: Lead; proposal: Meeting | null | undefined }) {
  const intel = computeSalesIntel(lead, proposal);
  const [activeTab, setActiveTab] = useState<"cold" | "followup" | "closing">("cold");
  const [copied, setCopied] = useState(false);

  const activeScript = intel.scripts.find((s) => s.id === activeTab) || intel.scripts[0]!;

  const handleCopy = () => {
    if (!activeScript) return;
    navigator.clipboard.writeText(activeScript.text);
    setCopied(true);
    toast.success("Mensagem copiada para a área de transferência!");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="border-primary/20 bg-card/60 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="font-semibold text-sm">Sales Intelligence</h2>
        </div>
        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${intel.badgeColor}`}>
          {intel.angleLabel}
        </span>
      </div>

      {/* Ângulo e Destaque Financeiro */}
      <div className="space-y-3 mb-4">
        <p className="text-xs text-muted-foreground leading-relaxed">{intel.hook}</p>

        {intel.annualCommissionsLeak && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-destructive shrink-0" />
              <span className="text-xs font-medium">Comissões entregues a terceiros:</span>
            </div>
            <span className="text-xs font-bold text-destructive">
              ~{intel.annualCommissionsLeak.toLocaleString("pt-PT")} € / ano
            </span>
          </div>
        )}
      </div>

      {/* Guiões de WhatsApp */}
      <div className="space-y-3 pt-2 border-t border-border">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold flex items-center gap-1.5">
            <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
            Scripts WhatsApp (1-Clique)
          </label>
        </div>

        {/* Separadores dos Guiões */}
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {intel.scripts.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.id)}
              className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                activeTab === s.id ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s.label.split(". ")[1] || s.label}
            </button>
          ))}
        </div>

        {/* Caixa de Texto do Script */}
        <div className="relative rounded-lg bg-muted/60 border border-border p-3 text-xs leading-relaxed text-foreground">
          {activeScript.text}
        </div>

        {/* Ações: Disparar WhatsApp e Copiar */}
        <div className="flex items-center gap-2">
          {activeScript.waUrl ? (
            <a
              href={activeScript.waUrl}
              target="_blank"
              rel="noreferrer"
              className={`${btn.primary} flex-1 text-xs py-2 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Enviar no WhatsApp
            </a>
          ) : (
            <button
              type="button"
              disabled
              className={`${btn.ghost} flex-1 text-xs py-2 opacity-50 cursor-not-allowed`}
              title="A lead não tem número de telefone válido"
            >
              Sem Telefone Válido
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className={`${btn.ghost} px-3 text-xs py-2 border border-border inline-flex items-center gap-1`}
            title="Copiar texto"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Dicas Rápidas para o Comercial */}
      <div className="mt-4 pt-3 border-t border-border">
        <details className="text-xs text-muted-foreground group">
          <summary className="cursor-pointer font-medium text-[11px] text-foreground hover:text-primary flex items-center gap-1">
            <Lightbulb className="h-3 w-3 text-amber-400" />
            Ver Objeções Frequentes & Respostas
          </summary>
          <div className="mt-2 space-y-2 pl-4 border-l-2 border-primary/30">
            {intel.objections.map((obj, i) => (
              <div key={i} className="text-[11px] leading-snug">
                <p className="font-semibold text-foreground">{obj.claim}</p>
                <p className="text-muted-foreground">{obj.response}</p>
              </div>
            ))}
          </div>
        </details>
      </div>
    </Card>
  );
}
