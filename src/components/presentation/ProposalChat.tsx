import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, RotateCw, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_NAME, consultantWhatsAppUrl } from "@/lib/presentation-link";
import photo from "@/assets/telmo-resgate.jpg.asset.json";
import { getProposalChat } from "@/lib/clone.functions";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Set on a failed delivery: what to resend and under which id, so a retry never duplicates the question. */
  error?: { text: string; userId: string };
};

const SUGGESTIONS = [
  "Como funcionam os planos?",
  "Quanto tempo demora a começar a vender?",
  "O que acontece depois da adesão?",
];
const MAX_LENGTH = 1000;
const FIRST_BYTE_TIMEOUT_MS = 30_000;
const MANUAL_POLL_MS = 6_000;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** One conversation per proposal link and browser: survives reloads, falls back to the visit id when storage is blocked. */
function stableSession(token: string, fallback: string): string {
  try {
    const key = `sqv-chat-session-${token}`;
    const stored = localStorage.getItem(key);
    if (stored && /^[\w-]{8,64}$/.test(stored)) return stored;
    localStorage.setItem(key, fallback);
  } catch {
    /* storage blocked (private mode, embedded browsers): the visit id still works for this visit */
  }
  return fallback;
}

export function ProposalChat({
  open,
  onClose,
  token,
  session,
  restaurant,
  getSimulation,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  session: string;
  restaurant?: string | null | undefined;
  /** The simulators as the lead has them now (slide and numbers); read when a message is sent so the answer can use them. */
  getSimulation?: (() => unknown) | undefined;
}) {
  const [chatSession] = useState(() => stableSession(token, session));
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sending, setSending] = useState(false);
  const [manual, setManual] = useState(false);
  const [offline, setOffline] = useState(false); // <--- Adicionar esta linha
  // Once the consultant has taken over, his replies arrive out of band, so the panel polls for them.
  const [manual, setManual] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);
  const loadedRef = useRef(false);
  const aliveRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  // Loads the saved conversation once, the first time the panel opens; never overwrites what is already on screen.
  useEffect(() => {
    if (!open || loadedRef.current) return;
    loadedRef.current = true;
    void getProposalChat({ data: { token, session: chatSession } })
      .then((res) => {
        if (!aliveRef.current || !res?.messages?.length) return;
        const saved: Message[] = res.messages.map((m) => ({
          id: m.id,
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
        }));
        setMessages((prev) => (prev.length ? prev : saved));
      })
      .catch(() => {
        loadedRef.current = false;
      });
  }, [open, token, chatSession]);

  // While the consultant answers by hand, pick up his replies without duplicating what is already shown.
  useEffect(() => {
    if (!open || !manual || sending) return;
    const timer = setInterval(() => {
      void getProposalChat({ data: { token, session: chatSession } })
        .then((res) => {
          if (!aliveRef.current || !res?.messages?.length) return;
          setMessages((prev) => {
            const seen = new Set(prev.filter((m) => m.role === "assistant").map((m) => norm(m.content)));
            const fresh: Message[] = res.messages
              .filter((m) => m.role !== "user" && !seen.has(norm(m.content)))
              .map((m) => ({ id: m.id, role: "assistant" as const, content: m.content }));
            return fresh.length ? [...prev, ...fresh] : prev;
          });
        })
        .catch(() => {});
    }, MANUAL_POLL_MS);
    return () => clearInterval(timer);
  }, [open, manual, sending, token, chatSession]);

  // Keeps the latest message in view, unless the lead scrolled up to reread something.
  useEffect(() => {
    const el = scrollRef.current;
    if (open && el && stickRef.current) el.scrollTo({ top: el.scrollHeight });
  }, [messages, open, sending]);

  useEffect(() => {
    if (!open) return;
    stickRef.current = true;
    // Only where there is a hardware keyboard: on a phone, focusing would open the keyboard over the greeting.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // The panel is full screen on a phone, so the page behind must not scroll under it.
    const lock = window.matchMedia("(max-width: 639px)").matches;
    const previous = document.body.style.overflow;
    if (lock) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      if (lock) document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input, open]);

  const deliver = useCallback(
    async (text: string, userId: string) => {
      const replyId = crypto.randomUUID();
      const controller = new AbortController();
      abortRef.current = controller;
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, FIRST_BYTE_TIMEOUT_MS);
      setSending(true);
      const add = (content: string) => setMessages((prev) => [...prev, { id: replyId, role: "assistant", content }]);
      // A failed answer keeps whatever text already streamed and adds the error beside it, never in place of it.
      const fail = (content: string) =>
        setMessages((prev) => [
          ...prev.filter((m) => !(m.id === replyId && !m.content)),
          { id: `${replyId}-error`, role: "assistant", content, error: { text, userId } },
        ]);
      try {
        const res = await fetch("/api/proposal-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            session: chatSession,
            message: text,
            clientMessageId: userId,
            simulation: getSimulation?.() ?? undefined,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

                if (!res.ok) {
          setOffline(true);
          fail(
            res.status === 429
              ? "Recebi muitas mensagens seguidas. Espere um momento e tente outra vez."
              : "O assistente está de momento offline. Por favor, fale diretamente comigo pelo WhatsApp.",
          );
          return;
        }

        if (!res.ok) {
          fail(
            res.status === 429
              ? "Recebi muitas mensagens seguidas. Espere um momento e tente outra vez."
              : "Não foi possível enviar a mensagem neste momento.",
          );
          return;
        }

        // JSON instead of a stream: the consultant answers by hand, or the server replied in one piece.
        if ((res.headers.get("Content-Type") ?? "").includes("application/json")) {
          const data = (await res.json().catch(() => null)) as {
            manual?: boolean;
            duplicate?: boolean;
            reply?: unknown;
          } | null;
          // The server already has this message and is answering it (a double tap): nothing to show.
          if (data?.duplicate) return;
          if (data?.manual) {
            setManual(true);
            add("Obrigado pela mensagem! Já a recebi e respondo assim que possível.");
          } else if (typeof data?.reply === "string" && data.reply.trim()) {
            add(data.reply);
          } else {
            fail("Não consegui obter uma resposta agora.");
          }
          return;
        }

        if (!res.body) {
          fail("Não consegui obter uma resposta agora.");
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let streamed = "";
        add("");
        const show = () => setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, content: streamed } : m)));
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          streamed += decoder.decode(value, { stream: true });
          show();
        }
        streamed += decoder.decode();
        show();
        if (!streamed.trim()) fail("Não consegui gerar uma resposta agora.");
            } catch {
        clearTimeout(timer);
        if (!aliveRef.current) return;
        setOffline(true);
        fail(timedOut ? "A resposta demorou demasiado. Pode falar diretamente pelo WhatsApp." : "A ligação falhou. Pode falar diretamente pelo WhatsApp.");
      } finally {
        clearTimeout(timer);
        if (abortRef.current === controller) abortRef.current = null;
        if (aliveRef.current) setSending(false);
      }
    },
    [token, chatSession, getSimulation],
  );

  const send = (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || sending) return;
    const userId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: userId, role: "user", content: text }]);
    setInput("");
    stickRef.current = true;
    void deliver(text, userId);
  };

  const retry = (m: Message) => {
    if (!m.error || sending) return;
    const { text, userId } = m.error;
    setMessages((prev) => prev.filter((x) => x.id !== m.id));
    stickRef.current = true;
    void deliver(text, userId);
  };

  if (!open) return null;

  const whatsapp = consultantWhatsAppUrl(
    `Olá Telmo, tenho uma dúvida sobre a proposta${restaurant ? ` de ${restaurant}` : ""}.`,
  );

  return (
    <div
      role="dialog"
      aria-label={`Conversa com ${CONTACT_NAME}`}
      className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-card sm:inset-y-0 sm:left-auto sm:right-0 sm:h-auto sm:w-full sm:max-w-md sm:border-l sm:border-border sm:shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-border bg-muted/40 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <img
              src={photo.url}
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 rounded-full border border-border object-cover object-top"
            />
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card"
              aria-hidden="true"
            />
                    <div className="relative shrink-0">
            <img
              src={photo.url}
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 rounded-full border border-border object-cover object-top"
            />
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card ${
                offline ? "bg-amber-500" : "bg-success"
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold leading-none">{CONTACT_NAME}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {offline ? (
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  Offline · Fale pelo WhatsApp
                </span>
              ) : (
                "Online agora · Resposta rápida"
              )}
            </p>
          </div>

        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar conversa">
          <X className="h-5 w-5" />
        </Button>
      </div>

      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-busy={sending}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 text-sm"
      >
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-2xl bg-muted/50 p-4 text-muted-foreground">
              <p className="font-medium text-foreground">
                Olá! Estou aqui para ajudar com qualquer dúvida sobre a proposta
                {restaurant ? ` de ${restaurant}` : " do seu restaurante"}.
              </p>
              <p className="text-xs">
                Pode perguntar sobre preços, prazos, como funcionam as entregas ou qualquer detalhe do plano.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  disabled={sending}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs font-medium transition hover:border-primary disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 leading-relaxed ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : m.error
                    ? "border border-destructive/40 bg-destructive/10 text-foreground"
                    : "bg-muted text-foreground"
              }`}
            >
              {m.content}
              {m.error && (
                <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <button
                    type="button"
                    onClick={() => retry(m)}
                    disabled={sending}
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 disabled:opacity-50"
                  >
                    <RotateCw className="h-3 w-3" aria-hidden="true" /> Tentar outra vez
                  </button>
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                  >
                    <MessageCircle className="h-3 w-3" aria-hidden="true" /> Falar por WhatsApp
                  </a>
                </span>
              )}
            </div>
          </div>
        ))}

        {sending && messages[messages.length - 1]?.role === "user" && (
          <div className="flex justify-start">
            <div className="animate-pulse rounded-2xl bg-muted px-4 py-2 text-xs text-muted-foreground">
              A escrever…
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={MAX_LENGTH}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Escreva a sua dúvida…"
            aria-label="Mensagem para o Telmo"
            className="max-h-[120px] min-h-[42px] flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary sm:text-sm"
          />
          <Button type="submit" size="icon" disabled={!input.trim() || sending} aria-label="Enviar mensagem">
            <Send className="h-4 w-4" />
          </Button>
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Prefere o WhatsApp?{" "}
          <a href={whatsapp} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
            Fale comigo por lá
          </a>
        </p>
      </div>
    </div>
  );
}

type Spot = { side: "left" | "right"; bottom: number };
const SPOT_KEY = "sqv-chat-button-spot";
const EDGE = 16;
const DEFAULT_BOTTOM = 88;
const DRAG_THRESHOLD = 6;

function readSpot(): Spot {
  try {
    const raw = localStorage.getItem(SPOT_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Spot>;
      if ((s.side === "left" || s.side === "right") && typeof s.bottom === "number" && Number.isFinite(s.bottom)) {
        const bottom = s.bottom <= 24 ? DEFAULT_BOTTOM : s.bottom;
        return { side: s.side, bottom };
      }
    }
  } catch {
    /* storage blocked or corrupt value: use the default corner */
  }
  return { side: "right", bottom: DEFAULT_BOTTOM };
}

/**
 * Floating shortcut with the consultant's photo; the green dot pulses to say he is online.
 * The lead can drag it out of the way (it would otherwise cover the slide navigation on a phone);
 * it snaps to the nearest side and remembers where it was left.
 */
export function FloatingChatButton({ onClick }: { onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [spot, setSpot] = useState<Spot>({ side: "right", bottom: DEFAULT_BOTTOM });
  const [dragAt, setDragAt] = useState<{ x: number; y: number } | null>(null);
  const gesture = useRef<{
    id: number;
    startX: number;
    startY: number;
    offX: number;
    offY: number;
    moved: boolean;
  } | null>(null);
  const lastDrag = useRef<{ x: number; y: number } | null>(null);
  const droppedAt = useRef(0);

  // Read after mount so the server render and the first client render agree.
  useEffect(() => {
    setSpot(readSpot());
  }, []);

  // After a rotation or a resize the saved height may fall outside the screen.
  useEffect(() => {
    const fit = () => {
      const h = ref.current?.offsetHeight ?? 52;
      setSpot((s) => {
        const max = Math.max(EDGE, window.innerHeight - h - EDGE);
        return s.bottom > max ? { ...s, bottom: max } : s;
      });
    };
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    gesture.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offX: e.clientX - r.left,
      offY: e.clientY - r.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD) return;
    g.moved = true;
    const el = e.currentTarget;
    const x = Math.min(Math.max(e.clientX - g.offX, 0), window.innerWidth - el.offsetWidth);
    const y = Math.min(Math.max(e.clientY - g.offY, 0), window.innerHeight - el.offsetHeight);
    lastDrag.current = { x, y };
    setDragAt({ x, y });
  };

  const up = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    const el = e.currentTarget;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const at = lastDrag.current;
    lastDrag.current = null;
    if (!g.moved || !at) return;
    // The click that follows a drag must not open the chat.
    droppedAt.current = Date.now();
    const side: Spot["side"] = at.x + el.offsetWidth / 2 < window.innerWidth / 2 ? "left" : "right";
    const bottom = Math.min(
      Math.max(window.innerHeight - at.y - el.offsetHeight, EDGE),
      Math.max(EDGE, window.innerHeight - el.offsetHeight - EDGE),
    );
    const next: Spot = { side, bottom };
    setSpot(next);
    setDragAt(null);
    try {
      localStorage.setItem(SPOT_KEY, JSON.stringify(next));
    } catch {
      /* the spot just is not remembered */
    }
  };

  const lift = `calc(${spot.bottom}px + env(safe-area-inset-bottom, 0px))`;
  const style: React.CSSProperties = dragAt
    ? { left: dragAt.x, top: dragAt.y }
    : spot.side === "left"
      ? { left: EDGE, bottom: lift }
      : { right: EDGE, bottom: lift };

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => {
        if (Date.now() - droppedAt.current > 400) onClick();
      }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-label="Abrir conversa com o Telmo"
      title="Arraste para mudar de sítio"
      style={style}
      className={`fixed z-50 flex touch-none select-none items-center gap-2.5 rounded-full border border-border bg-card/95 py-1.5 pl-1.5 pr-4 shadow-xl backdrop-blur ${dragAt ? "scale-105 cursor-grabbing" : "cursor-grab transition-transform hover:scale-105"}`}
    >
      <span className="relative shrink-0">
        <img
          src={photo.url}
          alt=""
          width={36}
          height={36}
          draggable={false}
          className="h-9 w-9 rounded-full border border-border object-cover object-top"
        />
        <span className="absolute bottom-0 right-0 flex h-2.5 w-2.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
        </span>
      </span>
      <span className="text-xs font-semibold">Telmo · Dúvidas?</span>
    </button>
  );
}
