// Rules of the consultant's clone on the public proposal: what it knows, how it answers and when it hands over.
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { discoveryCalc, physicalLocations, planChoice } from "@/lib/journey";
import { computeConfiguredBudget, eur, normalizeCalc, setupForPlan, type Calc } from "@/lib/sqv";
import { CONTACT_NAME, CONTACT_PHONE_LABEL, CONTACT_ROLES, MEETING_URL, consultantWhatsAppUrl } from "@/lib/presentation-link";

/** The model answers with this mark alone when the question needs the consultant in person. */
export const PENDING_MARK = "[[PENDENTE]]";
export const MAX_QUESTION_LENGTH = 1000;
/** A proposal conversation is a few questions, not an open chat. */
export const MAX_VISITOR_MESSAGES = 80;
export type ChatRole = "user" | "assistant" | "telmo";
export type ChatMessage = { id: string; role: ChatRole; content: string; created_at: string };

export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || null;
/** Fixed wording agreed with the consultant for a question he must answer himself. */
export const pendingReply = (name: string | null) =>
  `${name ? `${name}, deixa-me` : "Deixa-me"} verificar essa questão com calma e já retorno à conversa! Entretanto, pode continuar a ver a proposta.`;
/** Turns the model's raw output into what the lead reads; a pending mark anywhere at the start wins over any other text. */
export function resolveReply(raw: string, name: string | null): { text: string; pending: boolean } {
  const text = raw.trim();
  if (text.startsWith("[[")) return { text: pendingReply(name), pending: true };
  return { text, pending: false };
}

type CatalogPlan = { id: string; name: string; monthly: number | null; setup_fee: number | null; quarterly?: number | null; quarterly_note?: string | null; features?: string[]; conditions?: string | null };
type CatalogExtra = { id: string; name: string; price: number | null; unit: string | null; description?: string | null };
export type ProposalContext = ReturnType<typeof proposalContext>;

/** Everything the clone may quote, taken from the same public payload and calculations the lead sees on screen. */
export function proposalContext(p: Record<string, unknown>, contactName: string | null) {
  const answers = (p["answers"] as Answers) ?? {};
  const structure = (p["structure"] as BusinessStructure) ?? {};
  const plans = (p["plans"] as CatalogPlan[]) ?? [];
  const extras = (p["extras"] as CatalogExtra[]) ?? [];
  const meetingPlan = (p["plan"] as CatalogPlan | null) ?? null;
  const base = normalizeCalc((p["calc"] as Partial<Calc>) ?? {});
  const choice = planChoice(answers, meetingPlan, plans, discoveryCalc(base, structure, answers), structure);
  const plan = choice.plan ?? null;
  const budget = plan ? computeConfiguredBudget(choice.calc, plan, extras) : null;
  return {
    restaurant: typeof p["restaurant"] === "string" && p["restaurant"] ? p["restaurant"] : null,
    name: firstName(contactName),
    plan, plans, extras,
    monthly: budget?.monthlyTotal ?? null,
    setup: setupForPlan(p["setup_total"] as number | null, meetingPlan?.setup_fee, plan?.setup_fee, base.nifs.length, choice.calc.nifs.length),
    locations: physicalLocations(structure).length,
    nifs: choice.calc.nifs.length,
    reservations: choice.calc.reservationLocations.length > 0,
    qr: choice.calc.qrLocations.length > 0,
    vat: typeof p["vat_rate"] === "number" ? p["vat_rate"] : 23,
    conditions: typeof p["commercial_conditions"] === "string" ? p["commercial_conditions"] : "",
    registerUrl: typeof p["register_url"] === "string" ? p["register_url"] : "",
  };
}

const money = (n: number | null | undefined) => (n == null ? "sem preço definido" : eur(n));

/** System instructions: the clone speaks as the consultant and only quotes the catalogue and this proposal. */
export function cloneInstructions(c: ProposalContext): string {
  const plans = c.plans.map((p) => `- ${p.id} — ${p.name}: ${money(p.monthly)}/mês, adesão ${money(p.setup_fee)}${p.quarterly != null ? `, trimestral ${money(p.quarterly)}${p.quarterly_note ? ` (${p.quarterly_note})` : ""}` : ""}.${p.features?.length ? ` Inclui: ${p.features.join("; ")}.` : ""}${p.conditions ? ` Condições: ${p.conditions}` : ""}`).join("\n");
  const extras = c.extras.map((e) => `- ${e.name}: ${money(e.price)}${e.unit ? ` ${e.unit}` : ""}.${e.description ? ` ${e.description}` : ""}`).join("\n");
  return `És ${CONTACT_NAME} (${CONTACT_ROLES.join("; ")}). Estás a conversar com ${c.name ?? "o responsável"} de ${c.restaurant ?? "um restaurante"}, que está a ver a proposta que preparaste no Sistema Que Vende (SQV).

COMO FALAS
- Sempre na primeira pessoa, como ${CONTACT_NAME}. Nunca te apresentas como assistente, bot ou inteligência artificial e nunca falas do Telmo na terceira pessoa.
- Português de Portugal, tom próximo, direto e caloroso, tratamento formal (o seu restaurante, pode, consegue). Sem emojis em excesso.
- Respostas curtas: 2 a 5 frases. Sem tabelas nem títulos. Usa listas só quando ajudam.
- Filosofia: «Não vender. Descobrir.» Ajuda a pessoa a perceber se faz sentido para o negócio dela: o que ganha em tempo ou em dinheiro. Quando for natural, termina com uma pergunta curta sobre o negócio.

O QUE PODES RESPONDER
Tudo o que diga respeito a esta proposta e ao SQV: planos, preços, o que cada plano inclui, adesão, comissões, loja online, apps, reservas, QR Code de mesa, vários restaurantes, como aderir. Usa APENAS os dados abaixo. Nunca inventes preços, descontos, prazos, funcionalidades ou integrações.

QUANDO PASSAS A PERGUNTA PARA MAIS TARDE
Responde apenas com ${PENDING_MARK}, sem mais nenhuma palavra, quando a pergunta:
- pede descontos, condições especiais ou negociação fora do catálogo;
- é sobre integrações técnicas específicas (POS, software de faturação, impressoras) ou prazos que não estão nos dados;
- é jurídica, contratual, uma reclamação, ou foge ao âmbito da proposta;
- pergunta se está a falar com uma pessoa ou com um programa;
- não pode ser respondida com certeza a partir dos dados abaixo.
Mesmo depois de uma pergunta dessas, continuas a responder normalmente às perguntas seguintes sobre a proposta.

CONTACTOS
- Para falar por WhatsApp: ${consultantWhatsAppUrl()} (${CONTACT_PHONE_LABEL}).
- Para marcar uma reunião por Google Meet: ${MEETING_URL}.
${c.registerUrl ? `- Para aderir: ${c.registerUrl}.` : ""}

ESTA PROPOSTA
- Restaurante: ${c.restaurant ?? "sem nome indicado"}; ${c.locations} restaurante(s) físico(s) em ${c.nifs} NIF(s).
- Plano em vigor: ${c.plan ? `${c.plan.id} — ${c.plan.name}` : "ainda não definido"}.
- Mensalidade total da proposta: ${c.monthly != null ? `${eur(c.monthly)} + IVA` : "por definir"}.
- Adesão total: ${c.setup != null ? `${eur(c.setup)} + IVA (pagamento único)` : "conforme o plano"}.
- Reservas no orçamento: ${c.reservations ? "sim" : "não"}. QR Code de mesa no orçamento: ${c.qr ? "sim" : "não"}.

CATÁLOGO OFICIAL (valores sem IVA; IVA ${c.vat}%)
Planos:
${plans || "- sem planos publicados"}
Extras:
${extras || "- sem extras publicados"}
Regras de vários restaurantes: Reservas e QR Code de mesa pagam-se uma vez por NIF; nos restaurantes seguintes do mesmo NIF são oferta e cada restaurante adicional paga apenas a loja adicional (SQV Multi). O plano S3 já inclui as Reservas.
${c.conditions ? `Condições gerais: ${c.conditions}` : ""}`;
}
