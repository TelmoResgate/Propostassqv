import type { Lead, Meeting } from "@/lib/queries";
import { leadWhatsAppUrl, publicProposalUrl } from "@/lib/presentation-link";
import { RESEARCH_KEY, type LeadResearch } from "@/lib/research";

export type PitchAngle = "delivery_leak" | "phone_reservations" | "multi_store" | "general_cold";

export interface ScriptPart {
  id: string;
  label: string;
  text: string;
  waUrl: string | null;
  includesLink: boolean;
}

export interface SalesScript {
  id: "cold" | "fu1" | "fu2" | "fu3" | "closing";
  label: string;
  text: string;
  waUrl: string | null;
  includesLink: boolean;
  parts?: ScriptPart[];
}

export interface SalesIntel {
  angle: PitchAngle;
  angleLabel: string;
  badgeColor: string;
  hook: string;
  annualCommissionsLeak: number | null;
  keyStats: { label: string; value: string }[];
  objections: { claim: string; response: string }[];
  scripts: SalesScript[];
}

const CHANNEL_LABELS: Record<string, string> = {
  ubereats: "Uber Eats",
  glovo: "Glovo",
  boltfood: "Bolt Food",
  ifood: "iFood",
  takeaway: "takeaway próprio",
  whatsapp: "WhatsApp",
  telefone: "telefone",
  website: "website próprio",
  site: "site próprio",
  instagram: "Instagram",
  facebook: "Facebook",
};

function formatChannelList(channels: string[] | null | undefined): string {
  const mapped = (channels ?? [])
    .map((c) => {
      const key = c
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "");
      return CHANNEL_LABELS[key] ?? c.trim();
    })
    .filter(Boolean);
  if (mapped.length === 0) return "o WhatsApp e as plataformas";
  if (mapped.length === 1) return mapped[0]!;
  return `${mapped.slice(0, -1).join(", ")} e ${mapped[mapped.length - 1]}`;
}

function greetingByHour(now = new Date()): string {
  const hour = now.getHours();
  if (hour >= 6 && hour < 12) return "bom dia";
  if (hour >= 12 && hour < 19) return "boa tarde";
  return "boa noite";
}

const FIRST_PERSON_MAP: Record<string, string> = {
  gostámos: "Gostei",
  gostamos: "Gostei",
  adorámos: "Adorei",
  adoramos: "Adorei",
  reparámos: "Reparei",
  reparamos: "Reparei",
  notámos: "Notei",
  notamos: "Notei",
  ficámos: "Fiquei",
  ficamos: "Fiquei",
  achámos: "Achei",
  achamos: "Achei",
  vimos: "Vi",
};

const FIRST_PERSON_RE = new RegExp(`^(${Object.keys(FIRST_PERSON_MAP).join("|")})\\b`, "i");
const FIRST_PERSON_VERBS = new Set(Object.values(FIRST_PERSON_MAP));

/** Converte inícios na 1.ª pessoa do plural (ex.: "Gostámos de", "Reparámos que") para o singular. */
export function convertLikedToFirstPerson(text: string | null | undefined): string {
  if (!text) return "";
  return text.trim().replace(FIRST_PERSON_RE, (match) => FIRST_PERSON_MAP[match.toLowerCase()] ?? match);
}

/** No meio de uma frase ("... e gostei de ..."), o verbo convertido leva minúscula. Outros textos ficam como estão. */
function lowerFirstIfConverted(text: string): string {
  const firstWord = text.split(/\s+/)[0] ?? "";
  return FIRST_PERSON_VERBS.has(firstWord) ? firstWord.toLowerCase() + text.slice(firstWord.length) : text;
}

const SENTENCE_END = /[.!?…]+$/;

/**
 * Abertura da mensagem com o que a pesquisa encontrou.
 * - Elogio a começar por verbo na 1.ª pessoa: junta com " e " ("... e gostei de ...").
 * - Qualquer outro texto: frase própria ("... . O menu é muito cuidado.").
 */
export function buildResearchIntro(restaurantLabel: string, liked: string, seenAddon: string): string {
  const intro = `Estive a conhecer melhor ${restaurantLabel}`;
  const text = liked.trim();
  if (!text) return `${intro}${seenAddon}.`;

  const firstWord = text.split(/\s+/)[0] ?? "";
  if (FIRST_PERSON_VERBS.has(firstWord)) {
    // Sem pontuação final, para não sair "...petiscos.(website)." nem ponto duplicado.
    return `${intro} e ${lowerFirstIfConverted(text).replace(SENTENCE_END, "")}${seenAddon}.`;
  }

  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return `${intro}${seenAddon}. ${SENTENCE_END.test(sentence) ? sentence : `${sentence}.`}`;
}

/** Obtém o nome do mês seguinte em português (ex.: "fevereiro"). */
export function getNextMonthName(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return d.toLocaleDateString("pt-PT", { month: "long" });
}

export function computeSalesIntel(lead: Lead, meeting: Meeting | null | undefined): SalesIntel {
  const rawName = lead.restaurant?.trim() || "Restaurante";
  const restaurantLabel = `o restaurante ${rawName}`;
  const token = meeting?.public_token;
  const proposalUrl = token ? publicProposalUrl(token, lead.restaurant) : "";

  // 1. Dados Financeiros Reais (sem valores fictícios)
  const hasRealRev = lead.monthly_revenue != null || (lead.avg_orders != null && lead.avg_ticket != null);
  const monthlyRev =
    lead.monthly_revenue ?? (lead.avg_orders && lead.avg_ticket ? lead.avg_orders * lead.avg_ticket : null);
  const commRate = lead.avg_commission != null ? lead.avg_commission / 100 : null;
  const annualLeak = monthlyRev != null && commRate != null ? Math.round(monthlyRev * commRate * 12) : null;

  // 2. Deteção do Ângulo
  const hasPlatforms = (lead.channels ?? []).some((c) => ["ubereats", "glovo", "boltfood"].includes(c.toLowerCase()));
  const usesReservations =
    (lead.needs ?? []).includes("reservas") || (lead.biggest_pain ?? "").toLowerCase().includes("reserva");
  const isMulti = (lead.num_locations ?? 1) > 1;

  let angle: PitchAngle = "general_cold";
  let angleLabel = "Abordagem Direta SQV";
  let badgeColor = "bg-primary/10 text-primary border-primary/20";
  let hook = "Modernização dos canais diretos de venda e eliminação de intermediários.";

  if (isMulti) {
    angle = "multi_store";
    angleLabel = "Rede / Múltiplas Lojas";
    badgeColor = "bg-purple-500/10 text-purple-400 border-purple-500/20";
    hook = `Gestão unificada para ${lead.num_locations} localizações com apenas uma taxa de adesão e extras por NIF.`;
  } else if (hasPlatforms || (lead.avg_orders && lead.avg_orders > 0)) {
    angle = "delivery_leak";
    angleLabel = "Estancar Comissões (Delivery)";
    badgeColor = "bg-amber-500/10 text-amber-400 border-amber-500/20";
    hook =
      annualLeak != null
        ? `Restaurante a faturar no delivery. Perda estimada de cerca de ${annualLeak.toLocaleString("pt-PT")} €/ano em taxas a ${lead.avg_commission}%.`
        : "Restaurante com canal de delivery. Oportunidade de estancar perdas em comissões a intermediários.";
  } else if (usesReservations) {
    angle = "phone_reservations";
    angleLabel = "Automatizar Reservas & Balcão";
    badgeColor = "bg-blue-500/10 text-blue-400 border-blue-500/20";
    hook = "Foco em tirar reservas do telefone (erros e ruído em hora de ponta) para o online sem comissões.";
  }

  // 3. Leitura da Pesquisa
  const answers = (lead.discovery_answers ?? {}) as Record<string, unknown>;
  const research = answers[RESEARCH_KEY] as LeadResearch | undefined;
  const likedConverted = convertLikedToFirstPerson(research?.liked);
  const oppText = research?.opportunity?.trim() || "";
  const hasResearch = Boolean(likedConverted || oppText);

  // 4. Pedido 1: Guião de Abordagem (Sequência de 3 mensagens se houver pesquisa)
  let coldScriptText = "";
  let coldParts: ScriptPart[] | undefined = undefined;
  const greeting = greetingByHour();

  if (hasResearch) {
    const seenContext = (research?.seen ?? [])
      .filter((s) => s.toLowerCase().includes("website") || s.toLowerCase().includes("estabelecimento"))
      .join(" e ");
    const seenAddon = seenContext ? ` (${seenContext})` : "";

    const p1 = `Olá, ${greeting}! Tudo bem?\n\nDaqui fala o Telmo Resgate, da SQV.\n\n${buildResearchIntro(restaurantLabel, likedConverted, seenAddon)}`;

    const channelsList = formatChannelList(lead.channels);
    // O "0%" só conta se o 0 não fizer parte de outro número (10%, 30%, 2,0%...).
    const mentionsZeroPct = /(^|[^\d.,])0\s*%|sem comiss/i.test(oppText);
    const zeroPctLine = mentionsZeroPct ? "" : "Tudo isto com 0% de comissão por pedido cobrada pela SQV.";
    const p2Body = [oppText, zeroPctLine].filter(Boolean).join("\n\n");
    const p2 = `Hoje em dia canais como ${channelsList} são ótimos para a relação, mas acabam por gerar atrito e atrasar quem pede e quem recebe na hora de ponta.${p2Body ? `\n\n${p2Body}` : ""}`;

    const p3 = proposalUrl
      ? `Preparei uma apresentação prática com uma proposta à medida para ${restaurantLabel}, que podem ver aqui em cerca de 2 minutos:\n${proposalUrl}\n\nQuantas encomendas costumam receber por semana, para eu calcular já a diferença no vosso caso?`
      : `Preparei uma proposta prática à medida para ${restaurantLabel}.\n\nQuantas encomendas costumam receber por semana, para eu calcular já a diferença no vosso caso?`;

    coldScriptText = `${p1}\n\n${p2}\n\n${p3}`;
    coldParts = [
      {
        id: "cold_p1",
        label: "Parte 1 (Apresentação & Elogio)",
        text: p1,
        includesLink: false,
        waUrl: leadWhatsAppUrl(lead.phone, p1),
      },
      {
        id: "cold_p2",
        label: "Parte 2 (Canais & Oportunidade)",
        text: p2,
        includesLink: false,
        waUrl: leadWhatsAppUrl(lead.phone, p2),
      },
      {
        id: "cold_p3",
        label: "Parte 3 (Link & Pergunta)",
        text: p3,
        includesLink: true,
        waUrl: leadWhatsAppUrl(lead.phone, p3),
      },
    ];
  } else {
    coldScriptText = proposalUrl
      ? `Olá, ${greeting}! Tudo bem?\n\nDaqui fala o Telmo Resgate, da SQV.\n\nEstive a conhecer melhor ${restaurantLabel} e preparei uma apresentação com uma proposta prática e personalizada para desenvolverem o vosso canal próprio de encomendas, com 0% de comissão por pedido à SQV.\n\nPodem ver aqui, em cerca de 2 minutos:\n${proposalUrl}\n\nFaz sentido explorarmos esta oportunidade?`
      : `Olá, ${greeting}! Tudo bem?\n\nDaqui fala o Telmo Resgate, da SQV.\n\nEstive a conhecer melhor ${restaurantLabel} e reparei no vosso volume de encomendas. Já calcularam quanto vos custam as comissões das plataformas por mês?\n\nFaz sentido falarmos 5 minutos esta semana?`;
  }

  // 5. Pedido 2: Follow-ups e Fecho
  const fu1Text = proposalUrl
    ? `Olá! Telmo da SQV.\n\nNa apresentação que preparei para ${restaurantLabel} podem colocar o vosso número real de encomendas no simulador e ver quanto vos pouparia o canal próprio: ${proposalUrl}\n\nSe vos der jeito, fazemos essas contas juntos em 5 minutos!`
    : `Olá! Telmo da SQV.\n\nConseguiram analisar a nossa conversa sobre o canal próprio para ${restaurantLabel}? Quando vos dá mais jeito darmos um salto rápido para fazermos as contas juntos?`;

  const fu2Text = `Olá! Telmo da SQV.\n\nUma dúvida muito frequente: «e os clientes que já nos pedem por WhatsApp?». Continuam a poder pedir normalmente; a loja online apenas lhes poupa tempo e reduz erros de pedido na hora de ponta.\n\nFaz sentido vermos em 5 minutos como ficaria a loja para ${restaurantLabel}?`;

  const nextMonth = getNextMonthName();
  const fu3Text = proposalUrl
    ? `Olá! Telmo da SQV.\n\nDeixo-vos o link da proposta para quando fizer sentido analisarem: ${proposalUrl}\n\nSe agora não for prioridade para ${restaurantLabel}, não volto a insistir e volto a contactar-vos em ${nextMonth}.\n\nUm abraço e votos de bom trabalho!`
    : `Olá! Telmo da SQV.\n\nSe agora não for o momento ideal para avançarmos com o canal próprio para ${restaurantLabel}, não volto a insistir e volto a contactar-vos em ${nextMonth}.\n\nUm abraço e votos de bom trabalho!`;

  const planQuestion = "Preferem avançar com a proposta apresentada? Posso marcar 10 minutos amanhã.";

  const closingText = proposalUrl
    ? `A configuração leva 15 dias úteis, com o menu montado por nós. Para arrancar preciso de [A CONFIRMAR: o que têm de enviar]. ${planQuestion}\n\nPodem confirmar diretamente na proposta: ${proposalUrl}`
    : `A configuração leva 15 dias úteis, com o menu montado por nós. Para arrancar preciso de [A CONFIRMAR: o que têm de enviar]. ${planQuestion}`;

  // 6. Scripts estruturados
  const scripts: SalesScript[] = [
    {
      id: "cold",
      label: "1. Abordagem",
      text: coldScriptText,
      includesLink: true,
      waUrl: leadWhatsAppUrl(lead.phone, coldParts ? coldParts[0]!.text : coldScriptText),
      ...(coldParts ? { parts: coldParts } : {}),
    },
    {
      id: "fu1",
      label: "2. Follow-up 1 (2 dias)",
      text: fu1Text,
      includesLink: true,
      waUrl: leadWhatsAppUrl(lead.phone, fu1Text),
    },
    {
      id: "fu2",
      label: "3. Follow-up 2 (5 dias)",
      text: fu2Text,
      includesLink: false,
      waUrl: leadWhatsAppUrl(lead.phone, fu2Text),
    },
    {
      id: "fu3",
      label: "4. Despedida (10 dias)",
      text: fu3Text,
      includesLink: true,
      waUrl: leadWhatsAppUrl(lead.phone, fu3Text),
    },
    {
      id: "closing",
      label: "5. Fecho",
      text: closingText,
      includesLink: true,
      waUrl: leadWhatsAppUrl(lead.phone, closingText),
    },
  ];

  return {
    angle,
    angleLabel,
    badgeColor,
    hook,
    annualCommissionsLeak: annualLeak,
    keyStats: [
      {
        label: "Faturação Est./Mês",
        value: monthlyRev != null ? `${monthlyRev.toLocaleString("pt-PT")} €` : "—",
      },
      {
        label: "Comissão Média",
        value: lead.avg_commission != null ? `${lead.avg_commission}%` : "—",
      },
      {
        label: "Pedidos / Mês",
        value: lead.avg_orders != null ? `${lead.avg_orders}` : "—",
      },
    ],
    objections: [
      {
        claim: "«As plataformas trazem clientes novos»",
        response:
          "Certo para o 1.º pedido, mas no 2.º o cliente já é vosso. A SQV serve para fidelizar e não pagar 30% a quem já vos conhece.",
      },
      {
        claim: "«Não temos estafetas próprios»",
        response: "[A CONFIRMAR: a SQV funciona para Takeaway e estafetas próprios, ou integra estafetas externos?]",
      },
      {
        claim: "«Não percebemos nada de informática»",
        response:
          "Nós configuramos a loja e o menu todo de raiz em 15 dias úteis. No dia a dia é só aceitar pedidos no ecrã.",
      },
      {
        claim: "«Qual é o preço / mensalidade?»",
        response: "[A CONFIRMAR]",
      },
      {
        claim: "«Já temos site»",
        response: "[A CONFIRMAR]",
      },
      {
        claim: "«Preferimos que os clientes peçam por WhatsApp»",
        response: "[A CONFIRMAR]",
      },
      {
        claim: "«Os clientes não descarregam aplicações»",
        response: "[A CONFIRMAR]",
      },
    ],
    scripts,
  };
}
