import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, Flame, MessageSquareQuote, Plus, Send, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, fmtDate, inputCls } from "@/components/kit";
import { leadWhatsAppUrl } from "@/lib/presentation-link";

interface LeadObjectionsProps {
  leadId: string;
  phone?: string | null;
  onObjectionCountChange?: (count: number) => void;
}

export function useLeadObjectionsCount(leadId: string) {
  return useQuery({
    queryKey: ["lead_objections_count", leadId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("lead_objections")
        .select("*", { count: "exact", head: true })
        .eq("lead_id", leadId);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function LeadObjections({ leadId, phone }: LeadObjectionsProps) {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  // Formulário
  const [selectedObjId, setSelectedObjId] = useState<string>("");
  const [profile, setProfile] = useState<string>("Financeira");
  const [realReason, setRealReason] = useState("");
  const [responseSent, setResponseSent] = useState("");
  const [discoveryQuestion, setDiscoveryQuestion] = useState("");
  const [leadResponse, setLeadResponse] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [nextStepDate, setNextStepDate] = useState("");
  const [channel, setChannel] = useState("WhatsApp");
  const [escalateToTelmo, setEscalateToTelmo] = useState(false);

  // 1. Carregar biblioteca de objeções ativas
  const { data: library = [] } = useQuery({
    queryKey: ["objections_active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("objections")
        .select("id, order_num, title, profile, short_response, discovery_question")
        .eq("is_active", true)
        .order("order_num");
      if (error) throw error;
      return data ?? [];
    },
  });

  // 2. Carregar histórico de memória comercial desta lead
  const { data: history = [], isLoading } = useQuery({
    queryKey: ["lead_objections", leadId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_objections")
        .select("*, objections(order_num, title, profile)")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Ao escolher da biblioteca, pré-preenche a resposta e a pergunta
  const handleSelectObjection = (objId: string) => {
    setSelectedObjId(objId);
    const item = library.find((o) => o.id === objId);
    if (item) {
      setProfile(item.profile);
      setResponseSent(item.short_response);
      setDiscoveryQuestion(item.discovery_question);
    }
  };

  // Verificação anti-repetição
  const existingRecord = selectedObjId
    ? history.find((h) => h.objection_id === selectedObjId)
    : null;

  // Gravação
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!responseSent.trim()) {
        throw new Error("Preenche a resposta ou argumento utilizado.");
      }
      const { error } = await supabase.from("lead_objections").insert({
        lead_id: leadId,
        objection_id: selectedObjId || null,
        profile,
        real_reason: realReason.trim(),
        response_sent: responseSent.trim(),
        discovery_question: discoveryQuestion.trim(),
        lead_response: leadResponse.trim(),
        next_step: nextStep.trim(),
        next_step_date: nextStepDate || null,
        channel,
        escalate_to_telmo: escalateToTelmo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead_objections", leadId] });
      qc.invalidateQueries({ queryKey: ["lead_objections_count", leadId] });
      qc.invalidateQueries({ queryKey: ["leads_escalated"] });
      toast.success("Memória comercial registada.");
      setModalOpen(false);
      resetForm();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao registar objeção.");
    },
  });

  const resetForm = () => {
    setSelectedObjId("");
    setProfile("Financeira");
    setRealReason("");
    setResponseSent("");
    setDiscoveryQuestion("");
    setLeadResponse("");
    setNextStep("");
    setNextStepDate("");
    setChannel("WhatsApp");
    setEscalateToTelmo(false);
  };

  const whatsAppUrl = phone ? leadWhatsAppUrl(phone) : null;

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="h-5 w-5 text-primary" />
          <h2 className="font-semibold text-base">Memória Comercial / Objeções</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground font-medium">
            {history.length}
          </span>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)} className="gap-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" />
          Registar Objeção
        </Button>
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground py-2">A carregar histórico...</p>
      ) : history.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Nenhuma objeção ou argumento registado nesta lead.
          <br />
          Usa o botão acima para registar a conversa e evitar repetir respostas.
        </div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {history.map((rec) => {
            const objTitle = rec.objections?.title || "Objeção personalizada";
            return (
              <div
                key={rec.id}
                className={`rounded-lg border p-3 text-xs space-y-2 ${
                  rec.escalate_to_telmo
                    ? "border-amber-500/50 bg-amber-500/5"
                    : "border-border bg-card/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded bg-primary/10 text-primary font-semibold px-1.5 py-0.5 text-[10px]">
                      {rec.profile}
                    </span>
                    <span className="font-medium text-foreground">{objTitle}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span>via {rec.channel}</span>
                    <span>•</span>
                    <span>{fmtDate(rec.created_at)}</span>
                  </div>
                </div>

                {rec.real_reason && (
                  <p className="text-muted-foreground">
                    <strong className="text-foreground font-medium">Dor / Razão real:</strong> {rec.real_reason}
                  </p>
                )}

                <div className="rounded bg-muted/40 p-2 space-y-1">
                  <p className="text-foreground">
                    <span className="font-semibold text-primary">Resposta enviada:</span> {rec.response_sent}
                  </p>
                  {rec.discovery_question && (
                    <p className="text-muted-foreground italic">
                      Pergunta de fecho: {rec.discovery_question}
                    </p>
                  )}
                </div>

                {rec.lead_response && (
                  <p className="text-muted-foreground">
                    <strong className="text-foreground font-medium">Reação da lead:</strong> {rec.lead_response}
                  </p>
                )}

                {(rec.next_step || rec.next_step_date) && (
                  <div className="flex items-center gap-2 pt-1 text-[11px] text-primary/90 font-medium">
                    <Clock className="h-3 w-3" />
                    <span>Próximo passo: {rec.next_step || "Contacto"}</span>
                    {rec.next_step_date && <span>({fmtDate(rec.next_step_date)})</span>}
                  </div>
                )}

                {rec.escalate_to_telmo && (
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-500 pt-1">
                    <Flame className="h-3.5 w-3.5" />
                    <span>Intervenção do Telmo solicitada</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Registo de Objeção */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-semibold text-base">Registar Memória Comercial</h3>
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Seletor da Biblioteca */}
              <div>
                <label className="font-medium text-foreground block mb-1">
                  Selecionar Objeção da Biblioteca (Manual v2)
                </label>
                <select
                  className={inputCls}
                  value={selectedObjId}
                  onChange={(e) => handleSelectObjection(e.target.value)}
                >
                  <option value="">-- Escolher objeção da lista ou escrever personalizada --</option>
                  {library.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.order_num} [{o.profile}] {o.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Alerta Anti-repetição */}
              {existingRecord && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-500">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Atenção: esta objeção já foi registada nesta lead!</p>
                    <p className="text-[11px] text-amber-500/90 mt-0.5">
                      Foi respondida em {fmtDate(existingRecord.created_at)} via {existingRecord.channel}.
                      Evita repetir o mesmo argumento e isola a verdadeira razão antes de insistir.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-muted-foreground block mb-1">Perfil da Objeção</label>
                  <select
                    className={inputCls}
                    value={profile}
                    onChange={(e) => setProfile(e.target.value)}
                  >
                    {["Financeira", "Operacional", "Tecnológica", "Comportamental", "Confiança"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-medium text-muted-foreground block mb-1">Canal de Contacto</label>
                  <select
                    className={inputCls}
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                  >
                    {["WhatsApp", "Email", "Telefone", "Instagram", "Presencial"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-medium text-muted-foreground block mb-1">
                  Verdadeira Razão / Dor Real Identificada
                </label>
                <input
                  className={inputCls}
                  placeholder="Ex: Medo de os clientes habituais não usarem o site novo"
                  value={realReason}
                  onChange={(e) => setRealReason(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-muted-foreground">
                    Resposta / Argumento Enviado
                  </label>
                  {channel === "WhatsApp" && whatsAppUrl && (
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-primary hover:underline flex items-center gap-1"
                    >
                      <Send className="h-3 w-3" />
                      Abrir WhatsApp da lead
                    </a>
                  )}
                </div>
                <textarea
                  className={`${inputCls} h-24 resize-none`}
                  placeholder="Adapta a resposta da biblioteca antes de enviar..."
                  value={responseSent}
                  onChange={(e) => setResponseSent(e.target.value)}
                />
              </div>

              <div>
                <label className="font-medium text-muted-foreground block mb-1">
                  Pergunta de Descoberta / Isolamento Efetuada
                </label>
                <input
                  className={inputCls}
                  placeholder="Ex: Se resolvermos este ponto, avançamos com a ativação?"
                  value={discoveryQuestion}
                  onChange={(e) => setDiscoveryQuestion(e.target.value)}
                />
              </div>

              <div>
                <label className="font-medium text-muted-foreground block mb-1">
                  Reação / Resposta da Lead
                </label>
                <textarea
                  className={`${inputCls} h-16 resize-none`}
                  placeholder="O que disse o restaurante após receber o argumento?"
                  value={leadResponse}
                  onChange={(e) => setLeadResponse(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-muted-foreground block mb-1">Próximo Passo Acordado</label>
                  <input
                    className={inputCls}
                    placeholder="Ex: Ligar quinta-feira às 15h"
                    value={nextStep}
                    onChange={(e) => setNextStep(e.target.value)}
                  />
                </div>
                <div>
                  <label className="font-medium text-muted-foreground block mb-1">Data do Próximo Passo</label>
                  <input
                    type="date"
                    className={inputCls}
                    value={nextStepDate}
                    onChange={(e) => setNextStepDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Flag de Escalamento ao Telmo */}
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 p-3">
                <input
                  type="checkbox"
                  id="escalate_chk"
                  checked={escalateToTelmo}
                  onChange={(e) => setEscalateToTelmo(e.target.checked)}
                  className="rounded border-border text-primary"
                />
                <label htmlFor="escalate_chk" className="font-medium text-foreground cursor-pointer">
                  Pedir intervenção do Telmo nesta lead (destaque no Kanban e lista)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  {saveMutation.isPending ? "A guardar..." : "Guardar Memória"}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </Card>
  );
}
