import type { Lead, Meeting } from "@/lib/queries";
import { leadWhatsAppUrl, presentationPath } from "@/lib/presentation-link";

export type PitchAngle = "delivery_leak" | "phone_reservations" | "multi_store" | "general_cold";

export interface SalesIntel {
  angle: PitchAngle;
  angleLabel: string;
  badgeColor: string;
  hook: string;
  annualCommissionsLeak: number | null;
  keyStats: { label: string; value: string }[];
  objections: { claim: string; response: string }[];
  scripts: {
    id: "cold" | "followup" | "closing";
    label: string;
    text: string;
    waUrl: string | null;
  }[];
}

export function computeSalesIntel(lead: Lead, meeting: Meeting | null | undefined): SalesIntel {
  const name = lead.restaurant || "Restaurante";
  const hasContact = Boolean(lead.contact_name && lead.contact_name.trim());
  const contactName = hasContact ? lead.contact_name!.trim().split(" ")[0] : "";
  const contactGreeting = hasContact ? `Olá ${contactName}` : "Olá";
  const token = meeting?.public_token;
  const path = token ? presentationPath(token, lead.restaurant) : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "https://propostassqv.lovable.app";
  const proposalUrl = path ? `${origin}${path}` : "";

  // Comissões anuais estimadas
  const monthlyRev =
    lead.monthly_revenue ?? (lead.avg_orders && lead.avg_ticket ? lead.avg_orders * lead.avg_ticket : 8000);
  const commRate = (lead.avg_commission ?? 25) / 100;
  const annualLeak = Math.round(monthlyRev * commRate * 12);

  // Deteção do ângulo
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
    hook = `Restaurante a faturar no delivery. Perda estimada de cerca de ${annualLeak.toLocaleString("pt-PT")} €/ano em taxas a 25-30%.`;
  } else if (usesReservations) {
    angle = "phone_reservations";
    angleLabel = "Automatizar Reservas & Balcão";
    badgeColor = "bg-blue-500/10 text-blue-400 border-blue-500/20";
    hook = "Foco em tirar reservas do telefone (erros e ruído em hora de ponta) para o online sem comissões.";
  }

  // Scripts de Abordagem WhatsApp
  const coldScript = token
    ? hasContact
      ? `Olá ${contactName}, tudo bem? Daqui é o Telmo Resgate da SQV. Estive a ver o trabalho do ${name} e preparei-vos uma proposta prática e personalizada para canal próprio de encomendas sem comissões. Podes ver aqui em 2 minutos: ${proposalUrl} — Diz-me o que achas!`
      : `Olá, boa tarde! Tudo bem?\n\nDaqui fala o Telmo Resgate, da SQV.\n\nEstive a conhecer melhor o ${name} e preparei uma apresentação com uma proposta prática e personalizada para desenvolverem o vosso canal próprio de encomendas, com 0% de comissão por pedido à SQV.\n\nPodem ver aqui, em cerca de 2 minutos:\n${proposalUrl}\n\nFaz sentido explorarmos esta oportunidade?`
    : hasContact
      ? `Olá ${contactName}, tudo bem? Daqui é o Telmo Resgate da SQV. Estive a ver o trabalho do ${name} e reparei no vosso volume de encomendas. Já calcularam quanto vos custam as comissões das plataformas por mês? Podemos falar 5 minutos esta semana?`
      : `Olá, boa tarde! Tudo bem?\n\nDaqui fala o Telmo Resgate, da SQV.\n\nEstive a conhecer melhor o ${name} e reparei no vosso volume de encomendas. Já calcularam quanto vos custam as comissões das plataformas por mês?\n\nFaz sentido falarmos 5 minutos esta semana?`;

  const followupScript = token
    ? `${contactGreeting}, Telmo da SQV. Chegaste a conseguir espreitar a proposta que te enviei para o ${name}? Tens lá o simulador onde podes ajustar as vossas encomendas reais: ${proposalUrl} — Se tiveres 5 minutos, esclareço-te qualquer dúvida!`
    : `${contactGreeting}, Telmo da SQV. Conseguiram analisar a nossa conversa sobre o canal próprio do ${name}? Quando vos dá mais jeito darmos um salto rápido para fechar isto?`;

  const closingScript = token
    ? `${contactGreeting}! Se quiseres avançar com o arranque da loja online do ${name}, a configuração inicial demora 15 dias úteis com o menu todo montado por nós. Podes confirmar diretamente na proposta: ${proposalUrl}`
    : `${contactGreeting}! Temos condições especiais de arranque esta semana para restaurantes de ${lead.location || "Portugal"}. Se quiseres avançar, diz-me e tratamos logo da documentação!`;

  return {
    angle,
    angleLabel,
    badgeColor,
    hook,
    annualCommissionsLeak: annualLeak > 0 ? annualLeak : null,
    keyStats: [
      { label: "Faturação Est./Mês", value: `${monthlyRev.toLocaleString("pt-PT")} €` },
      { label: "Comissão Média", value: `${lead.avg_commission ?? 25}%` },
      { label: "Pedidos / Mês", value: `${lead.avg_orders ?? 400}` },
    ],
    objections: [
      {
        claim: "«As plataformas trazem clientes novos»",
        response:
          "Certo para o 1.º pedido, mas no 2.º o cliente já é vosso. A SQV serve para fidelizar e não pagar 30% a quem já vos conhece.",
      },
      {
        claim: "«Não temos estafetas próprios»",
        response:
          "A SQV integra estafetas externos a pedido ou funciona para Takeaway e entregas próprias de proximidade.",
      },
      {
        claim: "«Não percebemos nada de informática»",
        response:
          "Nós configuramos a loja e o menu todo de raiz em 15 dias úteis. No dia a dia é só aceitar pedidos no ecrã.",
      },
    ],
    scripts: [
      { id: "cold", label: "1. Abordagem Fria", text: coldScript, waUrl: leadWhatsAppUrl(lead.phone, coldScript) },
      {
        id: "followup",
        label: "2. Acompanhamento",
        text: followupScript,
        waUrl: leadWhatsAppUrl(lead.phone, followupScript),
      },
      {
        id: "closing",
        label: "3. Fecho & Arranque",
        text: closingScript,
        waUrl: leadWhatsAppUrl(lead.phone, closingScript),
      },
    ],
  };
}
