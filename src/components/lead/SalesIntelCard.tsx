import { useState } from "react";
import { MessageCircle, Copy, Sparkles, TrendingDown, Check, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { Card, btn } from "@/components/kit";
import { computeSalesIntel, type SalesScript } from "@/lib/sales-intel";
import { leadWhatsAppUrl, linkStatus, reactivateProposalLink } from "@/lib/presentation-link";
import type { Lead, Meeting } from "@/lib/queries";
import { normalizeCalc, type Calc } from "@/lib/sqv";

export function SalesIntelCard({ lead, proposal }: { lead: Lead; proposal: Meeting | null | undefined }) {
  const intel = computeSalesIntel(lead, proposal);
  const [reactivated, setReactivated] = useState(false);
  const linkExpired = !reactivated && !!proposal && linkStatus(proposal.token_expires_at).expired;
  const missingProposal = !proposal?.public_token;
  const unconfirmed =
    !!proposal?.selected_plan &&
    !normalizeCalc((proposal?.calc ?? undefined) as Partial<Calc> | undefined).structureConfirmed;

  const linkBlocked = missingProposal || linkExpired || unconfirmed;
  const blockReason = missingProposal
    ? "Ainda não existe proposta ativa para esta lead — prepara a apresentação antes de partilhar o link."
    : linkExpired
      ? "Link da proposta expirado. Os guiões com link estão bloqueados."
      : "Orçamento por confirmar. Os guiões com link estão bloqueados.";
  const [reactivating, setReactivating] = useState(false);
  const [activeTab, setActiveTab] = useState<SalesScript["id"]>("cold");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Mantém os textos editados pelo utilizador enquanto o cartão estiver montado
  const [editedTexts, setEditedTexts] = useState<Record<string, string>>({});

  const activeScript = intel.scripts.find((s) => s.id === activeTab) || intel.scripts[0]!;

  const handleCopyText = (id: string, text: string, includesLink: boolean) => {
    if (linkBlocked && includesLink) {
      toast.error(blockReason);
      return;
    }
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Mensagem copiada para a área de transferência!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleTextChange = (id: string, val: string) => {
    setEditedTexts((prev) => ({ ...prev, [id]: val }));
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

      {linkBlocked ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <span>{blockReason}</span>
          <button
            type="button"
            disabled={reactivating}
            className={linkExpired && proposal ? "rounded border px-2 py-1 disabled:opacity-50" : "hidden"}
            onClick={async () => {
              setReactivating(true);
              try {
                if (!proposal) return;
                await reactivateProposalLink(proposal.id);
                setReactivated(true);
                toast.success("Link reativado por mais 7 dias (mesmo token).");
              } catch {
                toast.error("Não foi possível reativar o link.");
              } finally {
                setReactivating(false);
              }
            }}
          >
            {reactivating ? "A reativar…" : "Reativar link (+7 dias)"}
          </button>
        </div>
      ) : null}
      {/* Ângulo e Destaque Financeiro */}
      <div className="space-y-3 mb-4">
        <p className="text-xs text-muted-foreground leading-relaxed">{intel.hook}</p>

        {intel.annualCommissionsLeak != null && (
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
            Scripts WhatsApp (Editáveis antes de enviar)
          </label>
        </div>

        {/* Separadores dos Guiões */}
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {intel.scripts.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                activeTab === s.id ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Apresentação: Se tiver partes separadas (Pedido 1) ou mensagem única */}
        {activeScript.parts && activeScript.parts.length > 0 ? (
          <div className="space-y-3">
            {activeScript.parts.map((part) => {
              const currentText = editedTexts[part.id] ?? part.text;
              const waUrl = leadWhatsAppUrl(lead.phone, currentText);

              return (
                <div key={part.id} className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-primary">{part.label}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(part.id, currentText, part.includesLink)}
                      className={`${btn.ghost} h-7 px-2 text-[11px] inline-flex items-center gap-1 border border-border`}
                      title="Copiar parte"
                    >
                      {copiedId === part.id ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>Copiar</span>
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={currentText}
                    onChange={(e) => handleTextChange(part.id, e.target.value)}
                    className="w-full resize-y rounded-md border border-input bg-background/80 p-2 text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />

                  {linkBlocked && part.includesLink ? (
                    <button
                      type="button"
                      disabled
                      className={`${btn.ghost} w-full text-xs py-1.5 opacity-60 cursor-not-allowed`}
                    >
                      {missingProposal
                        ? "Sem proposta ativa"
                        : linkExpired
                          ? "Reativa a proposta para enviar"
                          : "Confirma o orçamento para enviar"}
                    </button>
                  ) : waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`${btn.primary} w-full text-xs py-1.5 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Enviar esta mensagem no WhatsApp
                    </a>
                  ) : (
                    <span className="text-[10px] text-muted-foreground block text-center">
                      Sem telefone válido para disparo direto
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={5}
              value={editedTexts[activeScript.id] ?? activeScript.text}
              onChange={(e) => handleTextChange(activeScript.id, e.target.value)}
              className="w-full resize-y rounded-md border border-input bg-background/80 p-2.5 text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />

            <div className="flex items-center gap-2">
              {linkBlocked && activeScript.includesLink ? (
                <button
                  type="button"
                  disabled
                  className={`${btn.ghost} flex-1 text-xs py-2 opacity-60 cursor-not-allowed`}
                >
                  {missingProposal
                    ? "Sem proposta ativa"
                    : linkExpired
                      ? "Reativa a proposta para enviar"
                      : "Confirma o orçamento para enviar"}
                </button>
              ) : leadWhatsAppUrl(lead.phone, editedTexts[activeScript.id] ?? activeScript.text) ? (
                <a
                  href={leadWhatsAppUrl(lead.phone, editedTexts[activeScript.id] ?? activeScript.text)!}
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
                >
                  Sem Telefone Válido
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    activeScript.id,
                    editedTexts[activeScript.id] ?? activeScript.text,
                    activeScript.includesLink,
                  )
                }
                className={`${btn.ghost} px-3 text-xs py-2 border border-border inline-flex items-center gap-1`}
                title="Copiar texto"
              >
                {copiedId === activeScript.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        )}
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
