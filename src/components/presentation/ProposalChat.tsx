import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_NAME } from "@/lib/presentation-link";
import photo from "@/assets/telmo-resgate.jpg.asset.json";
import { getProposalChat } from "@/lib/clone.functions";

type Message = { id: string; role: "user" | "assistant"; content: string };

export function ProposalChat({
  open,
  onClose,
  token,
  session,
  restaurant,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  session: string;
  restaurant?: string | null;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Carrega histórico existente
  useEffect(() => {
    if (!open) return;
    let active = true;
    void getProposalChat({ data: { token, session } })
      .then((res) => {
        if (!active || !res?.messages?.length) return;
        setMessages(
          res.messages.map((m) => ({
            id: m.id,
            role: m.role === "user" ? "user" : "assistant",
            content: m.content,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, token, session]);

  // Rola para a mensagem mais recente
  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();

    setMessages((prev) => [...prev, { id: userMsgId, role: "user", content: text }]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/proposal-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          session,
          message: text,
          clientMessageId: userMsgId,
        }),
      });

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: "assistant",
            content: "Não foi possível enviar a mensagem neste momento. Se preferir, pode falar comigo pelo WhatsApp!",
          },
        ]);
        setSending(false);
        return;
      }

      // Se a resposta for JSON (ex: takeover manual)
      const contentType = res.headers.get("Content-Type") || "";
      if (contentType.includes("application/json")) {
        const data = await res.json();
        if (data.manual) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantMsgId,
              role: "assistant",
              content: "Obrigado pela mensagem! Já a recebi e respondo assim que possível.",
            },
          ]);
        }
        setSending(false);
        return;
      }

      // Streaming da resposta do Telmo
      if (!res.body) {
        setSending(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let streamed = "";

      setMessages((prev) => [...prev, { id: assistantMsgId, role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        streamed += decoder.decode(value, { stream: true });
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamed } : m))
        );
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: "assistant",
          content: "Ocorreu um erro ao ligar ao assistente. Pode continuar a ver a proposta ou falar comigo no WhatsApp.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b border-border p-4 bg-muted/40">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img
              src={photo.url}
              alt={CONTACT_NAME}
              className="h-10 w-10 rounded-full object-cover object-top border border-border"
            />
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
          </div>
          <div>
            <p className="font-display text-sm font-bold leading-none">{CONTACT_NAME}</p>
            <p className="mt-1 text-xs text-muted-foreground">Online agora · Resposta rápida</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar conversa">
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Lista de mensagens */}
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {messages.length === 0 && (
          <div className="space-y-3 rounded-2xl bg-muted/50 p-4 text-muted-foreground">
            <p className="font-medium text-foreground">
              Olá! Estou aqui para ajudar com qualquer dúvida sobre a proposta {restaurant ? `do ${restaurant}` : "do seu restaurante"}.
            </p>
            <p className="text-xs">
              Pode perguntar sobre preços, prazos, como funcionam as entregas ou qualquer detalhe do plano.
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}

        {sending && messages[messages.length - 1]?.role === "user" && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-muted px-4 py-2 text-xs text-muted-foreground animate-pulse">
              A escrever…
            </div>
          </div>
        )}
      </div>

      {/* Caixa de envio */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-center gap-2 border-t border-border p-3 bg-card"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Escreva a sua dúvida…"
          className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
          disabled={sending}
        />
        <Button type="submit" size="icon" disabled={!input.trim() || sending}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

/** Botão flutuante discreto com a foto do Telmo */
export function FloatingChatButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full border border-border bg-card/95 py-1.5 pl-1.5 pr-4 shadow-xl backdrop-blur transition-transform hover:scale-105"
      aria-label="Abrir conversa com o Telmo"
    >
      <div className="relative">
        <img
          src={photo.url}
          alt={CONTACT_NAME}
          className="h-9 w-9 rounded-full object-cover object-top border border-border"
        />
        <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-card" />
      </div>
      <span className="text-xs font-semibold">Dúvidas? Fale comigo</span>
    </button>
  );
}
