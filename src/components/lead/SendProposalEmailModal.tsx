import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendProposalEmailFn } from "@/lib/email.functions";
import { logActivity, presentationSent } from "@/lib/queries";
import { btn } from "@/components/kit";

interface Props {
  leadId: string;
  meetingId: string;
  restaurant: string | null;
  contactName: string | null;
  initialEmail: string | null;
  proposalUrl: string;
  status: string;
  onSent: (status: string) => void;
  disabled?: boolean;
}

export function SendProposalEmailModal({
  leadId,
  meetingId,
  restaurant,
  contactName,
  initialEmail,
  proposalUrl,
  status,
  onSent,
  disabled,
}: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(initialEmail ?? "");
  const [subject, setSubject] = useState(`Proposta Estratégica SQV — ${restaurant || "o seu restaurante"}`);
  const [customMessage, setCustomMessage] = useState("");
  const [useTestSender, setUseTestSender] = useState(false);
  const [sending, setSending] = useState(false);

  const restaurantName = restaurant || "o seu restaurante";

  const handleSend = async () => {
    const targetEmail = email.trim();
    if (!targetEmail) {
      toast.error("Introduz o endereço de e-mail do destinatário.");
      return;
    }

    setSending(true);
    try {
      const result = await sendProposalEmailFn({
        data: {
          to: targetEmail,
          subject: subject.trim(),
          restaurant: restaurantName,
          contactName: contactName,
          proposalUrl,
          customMessage: customMessage.trim() || undefined,
          useTestSender,
        },
      });

      if (!result.success) {
        toast.error(result.error || "Não foi possível enviar o e-mail.");
        return;
      }

      // Registo no Histórico da Lead
      await logActivity(
        leadId,
        "email_enviado",
        `Proposta enviada por e-mail para ${targetEmail}${useTestSender ? " (teste)" : ""}`,
        meetingId,
      );

      // Atualiza o estado da apresentação se necessário
      const newStatus = await presentationSent(leadId, status, meetingId);
      onSent(newStatus);

      // Atualiza a vista do histórico
      void qc.invalidateQueries({ queryKey: ["activities", leadId] });

      toast.success(`E-mail da proposta enviado com sucesso para ${targetEmail}!`);
      setOpen(false);
    } catch (err) {
      console.error(err);
      toast.error("Erro inesperado ao enviar e-mail.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className={btn.ghost} disabled={disabled}>
          <Mail className="h-4 w-4" /> Enviar por E-mail
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Enviar Proposta por E-mail
          </DialogTitle>
          <DialogDescription>
            Envia o e-mail oficial da SQV para <strong>{restaurantName}</strong> com o link interativo da proposta.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="lead-email">E-mail do Destinatário</Label>
            <Input
              id="lead-email"
              type="email"
              placeholder="exemplo@restaurante.pt"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lead-subject">Assunto</Label>
            <Input
              id="lead-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lead-message">Mensagem Personalizada (opcional)</Label>
            <Textarea
              id="lead-message"
              rows={3}
              placeholder="Ex: Conforme combinámos ao telefone, segue o resumo e os valores..."
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Esta nota aparecerá em destaque no corpo do e-mail oficial antes do botão da proposta.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-2">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-border"
                checked={useTestSender}
                onChange={(e) => setUseTestSender(e.target.checked)}
              />
              <span>
                <strong>Modo de teste temporário:</strong> envia através de <code>onboarding@resend.dev</code> (apenas para o teu e-mail da conta Resend enquanto o IT valida o domínio na segunda-feira).
              </span>
            </label>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={handleSend} disabled={sending} className="gap-2">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? "A enviar…" : "Enviar E-mail"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
