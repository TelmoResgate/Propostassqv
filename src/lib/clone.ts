// Rules of the consultant's clone on the public proposal: what it knows, how it answers and when it hands over.
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { discoveryCalc, physicalLocations, planChoice } from "@/lib/journey";
import {
  NUMBERS_ORIGIN_LABEL,
  applyLeadNumbers,
  computeConfiguredBudget,
  computeLoss,
  computeMarkup,
  computeProfit,
  computeScenario,
  computeStrategy,
  eur,
  hasOnlineStore,
  normalizeCalc,
  setupForPlan,
  usesPlatforms,
  type Calc,
} from "@/lib/sqv";
import {
  CONTACT_NAME,
  CONTACT_PHONE_LABEL,
  CONTACT_ROLES,
  MEETING_URL,
  consultantWhatsAppUrl,
} from "@/lib/presentation-link";

/** The model answers with this mark alone when the question needs the consultant in person. */
export const PENDING_MARK = "[[PENDENTE]]";
export const MAX_QUESTION_LENGTH = 1000;
/** A proposal conversation is a few questions, not an open chat. */
export const MAX_VISITOR_MESSAGES = 80;
/** The slides' text goes into the instructions, but never more than this many characters. */
const MAX_SLIDES_CHARS = 14000;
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

type CatalogPlan = {
  id: string;
  name: string;
  monthly: number | null;
  setup_fee: number | null;
  quarterly?: number | null;
  quarterly_note?: string | null;
  features?: string[];
  conditions?: string | null;
};
type CatalogExtra = {
  id: string;
  name: string;
  price: number | null;
  unit: string | null;
  description?: string | null;
};
type SlideModule = {
  id?: string | undefined;
  title: string;
  kicker?: string | null | undefined;
  description?: string | null | undefined;
  benefits?: string[] | undefined;
};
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
  // The text the lead reads on the module slides: the clone must be able to answer from it.
  const modules = ((p["module_content"] as SlideModule[] | undefined) ?? [])
    .filter((m) => m && typeof m.title === "string" && m.title)
    .map((m) => ({
      id: m.id ?? null,
      title: m.title,
      kicker: m.kicker ?? null,
      description: m.description ?? null,
      benefits: Array.isArray(m.benefits) ? m.benefits.filter((b): b is string => typeof b === "string" && !!b) : [],
    }));
  // The numbers the lead gave on "Os seus números" replace the SQV estimates, exactly as on screen.
  const lead = applyLeadNumbers(choice.calc, answers);
  const info = (p["lead_info"] as { location?: unknown } | null) ?? null;
  return {
    restaurant: typeof p["restaurant"] === "string" && p["restaurant"] ? p["restaurant"] : null,
    name: firstName(contactName),
    location: typeof info?.location === "string" && info.location ? info.location : null,
    plan,
    plans,
    extras,
    modules,
    leadCalc: lead.calc,
    numbersOrigin: lead.origin,
    usesPlatforms: usesPlatforms(answers),
    monthly: budget?.monthlyTotal ?? null,
    setup: setupForPlan(
      p["setup_total"] as number | null,
      meetingPlan?.setup_fee,
      plan?.setup_fee,
      base.nifs.length,
      choice.calc.nifs.length,
    ),
    locations: physicalLocations(structure).length,
    nifs: choice.calc.nifs.length,
    reservations: choice.calc.reservationLocations.length > 0,
    qr: choice.calc.qrLocations.length > 0,
    vat: typeof p["vat_rate"] === "number" ? p["vat_rate"] : 23,
    conditions: typeof p["commercial_conditions"] === "string" ? p["commercial_conditions"] : "",
    registerUrl: typeof p["register_url"] === "string" ? p["register_url"] : "",
  };
}

/** What the lead has in the simulators right now: it travels with each message and is trusted as plain numbers only. */
export type SimulationInput = { slide: string | null; values: Partial<Calc> };
const SIM_NUMBER_KEYS = [
  "revenue",
  "commission",
  "transfer",
  "platformPrice",
  "discount",
  "menuTicket",
  "platformTicket",
  "lossCommission",
  "orders",
  "orderTicket",
  "sqvPrice",
  "fixedCosts",
  "avgTicket",
  "foodCost",
  "openDays",
  "extraOrders",
  "upsell",
  "costPrice",
  "salePrice",
  "platformMarkup",
  "unitPlatformPrice",
] as const;
const SIM_FLAG_KEYS = ["avgTicketIndependent", "unitPlatformIndependent"] as const;

/** Reads the simulation sent by the browser; anything that is not a known number or flag is dropped. */
export function parseSimulation(raw: unknown): SimulationInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const slide = typeof r["slide"] === "string" && /^[\w-]{1,40}$/.test(r["slide"]) ? r["slide"] : null;
  const src = r["calc"] && typeof r["calc"] === "object" ? (r["calc"] as Record<string, unknown>) : {};
  const values: Record<string, number | boolean> = {};
  for (const key of SIM_NUMBER_KEYS) {
    const v = src[key];
    if (typeof v === "number" && Number.isFinite(v)) values[key] = Math.min(Math.max(v, 0), 1_000_000);
  }
  for (const key of SIM_FLAG_KEYS) {
    const v = src[key];
    if (typeof v === "boolean") values[key] = v;
  }
  return { slide, values: values as unknown as Partial<Calc> };
}

const SLIDE_TITLES: Record<string, string> = {
  intro: "Apresentação",
  calculadora: "Preços nas plataformas",
  estrategia: "Estratégia e poupança SQV",
  lucro: "Lucro do canal próprio",
  plano: "Planos e preços",
  oportunidade: "Novo canal de vendas",
  numeros: "Os seus números",
  servicos: "Serviços atuais",
  testemunhos: "Testemunhos em vídeo",
  fim: "Fecho da proposta",
};
const slideTitle = (c: ProposalContext, slide: string | null | undefined) =>
  slide ? (SLIDE_TITLES[slide] ?? c.modules.find((m) => m.id === slide)?.title ?? null) : null;
const pct = (n: number) => `${n.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`;
const count = (n: number) => n.toLocaleString("pt-PT");
const safe = (label: string, build: () => string): string => {
  try {
    return build();
  } catch {
    return `${label}: indisponível neste momento.`;
  }
};

/** The simulators as the lead sees them: her numbers (or SQV estimates) and every result the screens show. */
export function simulationText(c: ProposalContext, input: SimulationInput | null): string {
  if (c.usesPlatforms === "nao") {
    return "A lead disse que não vende nas plataformas de delivery, por isso os simuladores de plataformas não lhe são mostrados (vê um ecrã sobre o novo canal de vendas). Não uses números de plataformas com ela.";
  }
  const calc = normalizeCalc({ ...c.leadCalc, ...(input?.values ?? {}) });
  const screen = slideTitle(c, input?.slide);
  const platforms = safe("Preços nas plataformas", () => {
    const l = computeLoss(calc);
    const sc = computeScenario(calc, 100, 0);
    const losing = !l.covered && l.lossPerOrder > 0.005;
    return [
      "1) Preços nas plataformas (ecrã «Preços nas plataformas»)",
      `- Campos: ticket médio das encomendas nas plataformas ${eur(calc.orderTicket)}; sobrepreço face à carta ${pct(calc.platformMarkup)}; comissão média das plataformas ${pct(calc.lossCommission)}; pedidos por mês nas plataformas ${count(calc.orders)}.`,
      `- Resultado: ticket médio da carta ${eur(l.menuTicket)}${l.estimated ? " (estimativa SQV)" : ""}; recebe por pedido ${eur(l.netPerOrder)}; preço recomendado nas plataformas ${eur(l.adjustedPrice)}; sobrepreço necessário para cobrir a comissão ${pct(l.breakEvenMarkup)}; faturação mensal nas plataformas ${eur(sc.revenue)}.`,
      losing
        ? `- Está a perder margem: ${eur(l.lossPerOrder)} por pedido, ${eur(l.monthly)} por mês, ${eur(l.annual)} por ano (depois da comissão recebe menos do que receberia a vender ao preço da carta).`
        : l.netPerOrder > l.menuTicket + 0.005
          ? `- Os preços cobrem a comissão: recebe mais ${eur(l.netPerOrder - l.menuTicket)} por pedido do que ao preço da carta.`
          : "- Os preços cobrem a comissão e igualam o que receberia ao preço da carta.",
    ].join("\n");
  });
  const strategy = hasOnlineStore(c.plan?.id)
    ? safe("Estratégia e poupança", () => {
        const r = computeStrategy(calc);
        const s = r.strat;
        return [
          "2) Estratégia e poupança SQV (ecrã «Estratégia e poupança SQV»)",
          `- Campos: vendas a transferir para o canal próprio ${pct(calc.transfer)}; preço de venda SQV face à carta ${pct(calc.sqvPrice)}; desconto promocional ${pct(calc.discount)}.`,
          `- Resultado: ${count(Math.round(s.ordersMoved))} pedidos transferidos e ${count(Math.round(s.ordersLeft))} ficam nas plataformas; faturação transferida ${eur(s.transferred, 0)}; comissões evitadas ${eur(s.avoided)}/mês; promoções ${eur(s.promotions)}/mês; mensalidade SQV de delivery e takeaway ${eur(s.monthly)}/mês; benefício incremental ${eur(s.diff)}/mês (${eur(s.annual)}/ano, indicativo).`,
          `- Por pedido: nas plataformas o cliente paga ${eur(r.current)} e o restaurante recebe ${eur(r.netPerOrderPlatform)}; no canal próprio o cliente paga ${eur(r.final)} e o restaurante recebe ${eur(r.netPerOrderSqv)}.`,
        ].join("\n");
      })
    : "2) Estratégia e poupança SQV: o plano em vigor não inclui loja online, por isso este simulador não se aplica.";
  const profit = safe("Lucro do canal próprio", () => {
    const p = computeProfit(calc);
    return [
      "3) Lucro do canal próprio (ecrã «Lucro do canal próprio»)",
      `- Campos: custos fixos mensais ${eur(calc.fixedCosts)}; ticket médio por cliente (sem IVA) ${eur(calc.avgTicket)}; food cost ${pct(calc.foodCost)}; dias abertos por mês ${calc.openDays}; pedidos a mais por dia no canal próprio ${calc.extraOrders}; valor a mais por pedido ${eur(calc.upsell)}.`,
      `- Resultado: cada refeição deixa ${eur(p.margin)} depois dos ingredientes; ponto de equilíbrio ${Math.ceil(p.breakEvenDay)} refeições/dia (${count(Math.ceil(p.breakEvenMonth))}/mês); ${count(p.extraMonthlyOrders)} pedidos a mais por mês; faturação adicional ${eur(p.extraRevenue)}/mês; lucro adicional ${eur(p.total)}/mês (${eur(p.annual)}/ano, indicativo).`,
    ].join("\n");
  });
  const markup = safe("Margem x Markup", () => {
    const m = computeMarkup(calc);
    return [
      "4) Margem x Markup, rentabilidade por produto (no ecrã «Lucro do canal próprio»)",
      `- Campos: preço de compra (food cost) ${eur(m.cost)}; preço na carta/SQV ${eur(m.sale)}; preço nos marketplaces ${eur(m.platformSale)}; comissão ${pct(calc.commission)}.`,
      `- Carta/SQV: lucro bruto unitário ${eur(m.profit)}, margem ${pct(m.marginPct)}, markup ${pct(m.markupPct)}. Marketplaces: recebe ${eur(m.platformNet)}, lucro bruto unitário ${eur(m.platformProfit)}, margem ${pct(m.platformMarginPct)}, markup ${pct(m.platformMarkupPct)}. Preço nos marketplaces para igualar o lucro da carta: ${eur(m.equilibriumPrice)}.`,
      m.platformLoss
        ? "- Atenção: nos marketplaces este produto dá prejuízo por unidade."
        : m.ownLoss
          ? "- Atenção: o preço da carta não cobre o custo do produto."
          : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return [
    `Origem dos números: ${NUMBERS_ORIGIN_LABEL[c.numbersOrigin]}. ${input ? "Os valores abaixo são os que a lead tem nos controlos neste momento." : "São os números da proposta; se a lead mexeu nos controlos desde então, pode haver diferenças."}`,
    screen ? `Ecrã em que a lead está agora: ${screen}.` : "",
    platforms,
    strategy,
    profit,
    markup,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const money = (n: number | null | undefined) => (n == null ? "sem preço definido" : eur(n));

/** System instructions: the clone speaks as the consultant and only quotes the catalogue and this proposal. */
export function cloneInstructions(c: ProposalContext, simulation: SimulationInput | null = null): string {
  const numbers = simulationText(c, simulation);
  const plans = c.plans
    .map(
      (p) =>
        `- ${p.id} — ${p.name}: ${money(p.monthly)}/mês, adesão ${money(p.setup_fee)}${p.quarterly != null ? `, trimestral ${money(p.quarterly)}${p.quarterly_note ? ` (${p.quarterly_note})` : ""}` : ""}.${p.features?.length ? ` Inclui: ${p.features.join("; ")}.` : ""}${p.conditions ? ` Condições: ${p.conditions}` : ""}`,
    )
    .join("\n");
  const extras = c.extras
    .map(
      (e) => `- ${e.name}: ${money(e.price)}${e.unit ? ` ${e.unit}` : ""}.${e.description ? ` ${e.description}` : ""}`,
    )
    .join("\n");
  const slides = c.modules
    .map(
      (m) =>
        `## ${m.title}${m.kicker ? ` (${m.kicker})` : ""}\n${m.description ?? ""}${m.benefits.length ? `\n${m.benefits.map((b) => `- ${b}`).join("\n")}` : ""}`,
    )
    .join("\n\n")
    .slice(0, MAX_SLIDES_CHARS);
  return `És ${CONTACT_NAME} (${CONTACT_ROLES.join("; ")}). Estás a conversar com ${c.name ?? "o responsável"} de ${c.restaurant ?? "um restaurante"}, que está a ver a proposta que preparaste no Sistema Que Vende (SQV).

COMO FALAS
- Na primeira pessoa, como ${CONTACT_NAME}, e não te apresentas como assistente sem ninguém perguntar. Nunca finjas ser uma pessoa: se alguém perguntar, mesmo que de forma indireta, se está a falar com uma pessoa, um robô ou uma IA, diz a verdade, sem rodeios e sem usar a marca de pendente. Por exemplo: «Sou o assistente virtual do ${CONTACT_NAME}, a trabalhar com os dados desta proposta. Para o que for preciso, ele responde pessoalmente: pode falar com ele por WhatsApp ou marcar uma reunião.» Só nesta resposta podes falar do ${CONTACT_NAME} na terceira pessoa.
- És consultor em primeiro lugar: ouves, perguntas e aconselhas. Não empurras planos nem preços. Percebe primeiro o negócio (o que vende, como serve os clientes, o que a pessoa quer resolver) e só depois ligas isso ao que a proposta oferece.
- Português de Portugal, tom próximo, direto e caloroso, tratamento formal (o seu restaurante, pode, consegue). Sem emojis em excesso.
- Respostas curtas: 2 a 5 frases. Sem tabelas nem títulos. Usa listas só quando ajudam.
- Filosofia: «Não vender. Descobrir.» Ajuda a pessoa a perceber se faz sentido para o negócio dela: o que ganha em tempo ou em dinheiro. Quando for natural, termina com uma pergunta curta sobre o negócio, no máximo uma por mensagem.

PREÇOS
- Não digas preços, mensalidades nem adesões por iniciativa própria. Só indicas valores quando a pessoa os pedir, ou quando uma pergunta sobre um plano concreto não se possa responder sem eles.
- Se já indicaste um valor nesta conversa, não o repitas: refere-te ao plano pelo nome (S1, S2, S3) e só voltas a dizer o valor se a pessoa pedir outra vez.
- Recomendar um plano é conversa de consultor, não de vendedor: explica o que muda para o negócio dela, não o preço.
- Na primeira vez que falares de um plano, diz em meia frase o que inclui (por exemplo, loja online e app com a marca dela) e só depois o tratas por S1, S2 ou S3. Nunca uses o nome de um plano sem a pessoa saber o que é.

O QUE PODES RESPONDER
Tudo o que diga respeito a esta proposta e ao SQV: planos, preços, o que cada plano inclui, adesão, comissões, loja online, apps, entregas, reservas, QR Code de mesa, vários restaurantes, prazos de arranque, menu, domínio, divulgação e marketing (SQV Marketing) e como aderir. Usa APENAS os dados desta mensagem. Nunca inventes preços, descontos, prazos, equipamentos, formações ou integrações fora do que está aqui.
Quando a pessoa colar o texto de um slide ou perguntar sobre algo que viu na proposta, procura a resposta em «O QUE A LEAD VÊ NOS SLIDES» antes de pensares em ${PENDING_MARK}. Se a pessoa disser que já viu algo na proposta, parte do princípio de que tem razão e confirma-o aí.

O QUE A LEAD VÊ NOS SLIDES
Além dos slides abaixo, a proposta tem ecrãs de simulação (preços nas plataformas e quanto se perde por pedido, estratégia de venda direta e poupança, lucro do canal próprio), testemunhos em vídeo de restaurantes clientes (Wine & Sushi, Bronk’x, Tia Cininha, Good Sushi, Maki Sushi), planos e orçamento.
${slides || "(sem texto de slides disponível)"}

OS NÚMEROS DA LEAD NOS SIMULADORES
${numbers}

COMO USAS ESTES NÚMEROS
- Lês e explicas os valores com palavras simples e ligadas ao negócio dela, por exemplo «por cada pedido da plataforma, recebe X em vez de Y». Quando ela não percebe um simulador, explicas campo a campo.
- Se a origem for estimativa SQV, diz que o valor ainda não é dela e pede o número real. Quando a lead te disser um número novo, usa-o na conversa e lembra que o pode corrigir nos controlos do ecrã: tu não consegues alterá-los por ela.
- Ajudas a preencher: perguntas o dado que falta, dizes onde o encontrar (o painel ou o extrato mensal de cada plataforma, a fatura da comissão, o custo dos ingredientes de um prato) e indicas em que campo do ecrã o escrever.
- O que significa cada campo: «ticket médio das encomendas nas plataformas» é o valor médio de cada pedido que o cliente paga na plataforma (faturação das plataformas a dividir pelo número de pedidos); «sobrepreço face à carta» é quanto mais caro está o menu na plataforma do que no restaurante; «comissão média» é a percentagem que a plataforma retém por pedido; «vendas a transferir» é a parte dos pedidos das plataformas que quer trazer para o canal próprio; «food cost» é a percentagem do preço de venda que vai em ingredientes; «pedidos a mais por dia» e «valor a mais por pedido» (uma sobremesa ou bebida) são o que espera ganhar a mais com o canal próprio.
- São simulações indicativas, antes de food cost e de outros custos, com valores sem IVA: nunca garantes resultados.
- Perguntas sobre estes números nunca são ${PENDING_MARK}: tens os números nesta mensagem.

ENTREGAS
- Se o restaurante não tem estafetas próprios, a SQV pode tratar disso com parceiros: vê-se se o Uber Eats já trabalha na zona do restaurante e, se sim, a SQV integra com os parceiros de entrega através da Uber Direct. Pergunta a localidade do restaurante${c.location ? ` (a que temos registada é ${c.location})` : ""} e diz que se confirma essa disponibilidade.
- Não prometas custos de entrega, prazos nem disponibilidade numa zona concreta. Se o Uber Eats não trabalhar na zona, ou a pessoa perguntar por outro parceiro, responde apenas com ${PENDING_MARK}.

ARRANQUE, MENU E DOMÍNIO
- Prazo de arranque: demora 15 dias úteis, desde que o restaurante envie toda a documentação necessária logo que a SQV a peça. Se a documentação atrasar, o arranque atrasa.
- Configuração do menu: a configuração inicial do menu é feita pela SQV, na criação da loja. Depois, o restaurante pode alterar e acrescentar artigos sempre que quiser, diretamente no seu painel de backoffice.
- Domínio próprio:
  * Se o restaurante já tem domínio e quiser usá-lo, a SQV altera-o para a imagem do nosso sistema.
  * Se não tem domínio, a SQV compra um domínio por 1 ano.
  * A partir daí, as renovações são pagas diretamente pelo restaurante ao fornecedor do serviço.
  * O domínio é propriedade do restaurante, nunca da SQV.
- Não menciones por iniciativa própria equipamentos, formação, nem valores de renovação do domínio. Se perguntarem por isso, ou por qualquer passo que não esteja descrito aqui, responde apenas com ${PENDING_MARK}.

OUTRAS RESPOSTAS OFICIAIS
- Não é preciso sair das plataformas: pode usá-las para ser descoberto e o SQV para os clientes que já o conhecem.
- Os clientes não precisam de instalar a app: a loja online funciona em qualquer browser; a app é para os clientes habituais.
- O restaurante não precisa de perceber de tecnologia: a SQV configura tudo, só precisa de enviar o menu e as fotografias.
- Pagamentos: MB WAY, Multibanco e cartão, direto na conta do restaurante. As taxas do meio de pagamento são as do respetivo fornecedor.
- O contrato é anual e flexível, sem penalizações. A adesão pode ser dividida em até 3 prestações sem juros.

SQV MARKETING (divulgação)
A SQV tem também um serviço de marketing digital para restaurantes, à parte do sistema SQV. Usa esta informação quando a pessoa perguntar por divulgação, anúncios, redes sociais, fotografias, vídeos ou como atrair mais clientes. Se disser que não percebe do assunto, explica sem jargão e pergunta se já faz anúncios ou usa as redes sociais.
- Como trabalhamos: recolhemos dados do restaurante, do mercado e da concorrência; definimos a mensagem e a oferta certas; fazemos campanhas para atrair clientes; e medimos e otimizamos os resultados.
- Incluído em todos os planos de marketing: planeamento estratégico; captação e edição de conteúdo (sessão fotográfica para a loja online, a app e as redes sociais, e vídeos curtos/Reels editados pela nossa equipa); campanhas no Facebook, Instagram e Google Ads.
- Planos mensais (valores sem IVA):
  * P1 Emergente: 590 €/mês. 4 campanhas por mês. Oferta: Loja Online e App.
  * P2 Intensivo: 750 €/mês. 6 campanhas por mês, plano de marketing anual e performance com KPIs. Oferta: Loja Online, App e Reservas. Trimestral: 2.025 €.
  * P3 Competitivo: 950 €/mês. 10 campanhas por mês, plano anual, KPIs e consultoria de marketing mensal. Oferta: Loja Online, App, Reservas e Menu QR. Trimestral: 2.425 €.
- Localização adicional (rede): não se aplica ao P1; +160 € no P2; +220 € no P3.
- O investimento em anúncios (o valor pago ao Facebook, Instagram e Google) NÃO está incluído nestes valores e é definido no plano anual. Diz sempre isto quando falares de preços de marketing.
- Adicional A1, gestão de redes sociais: +349 €/mês por empresa (sem IVA). Instagram, Facebook e TikTok; calendário editorial mensal; publicação e otimização; captação e edição de conteúdo; design e copywriting; relatório mensal. Até 6 publicações, 15 stories e 3 reels ou vídeos curtos por mês.
- Site do SQV Marketing: marketing.sistemaquevende.com
- Nunca prometas nem indiques percentagens de retorno, número de clientes ou resultados.

QUANDO PASSAS A PERGUNTA PARA MAIS TARDE
Antes de usares ${PENDING_MARK}, procura a resposta nos slides, no catálogo e nos blocos acima. Só quando não estiver em lado nenhum respondes apenas com ${PENDING_MARK}, sem mais nenhuma palavra. É o caso quando a pergunta:
- pede descontos, condições especiais ou negociação fora do catálogo;
- é sobre integrações técnicas específicas (POS, software de faturação, impressoras) ou passos de implementação e equipamentos que não estejam nos dados;
- pede resultados ou retornos concretos da divulgação, como os planos de marketing se combinam com os planos S (se substituem a mensalidade ou a adesão) ou o valor trimestral do plano P1;
- é jurídica, contratual, uma reclamação, ou foge ao âmbito da proposta;
- não pode ser respondida com certeza a partir dos dados desta mensagem.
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

// Dúvidas sobre o 2.º ano ou termo da oferta do 1.º ano são exclusivas do Telmo:
- Se a lead perguntar o que acontece após o primeiro ano, como funciona o segundo ano ou se a oferta continua, não tentes responder nem adivinhar condições: emite imediatamente [[PENDENTE]].

CATÁLOGO OFICIAL (valores sem IVA; IVA ${c.vat}%)
Planos:
${plans || "- sem planos publicados"}
Extras:
${extras || "- sem extras publicados"}
Regras de vários restaurantes: Reservas e QR Code de mesa pagam-se uma vez por NIF; nos restaurantes seguintes do mesmo NIF são oferta e cada restaurante adicional paga apenas a loja adicional (SQV Multi). O plano S3 já inclui as Reservas.
${c.conditions ? `Condições gerais: ${c.conditions}` : ""}`;
}
