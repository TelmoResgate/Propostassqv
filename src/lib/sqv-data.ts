export const REGISTER_URL = "https://sistemaquevende.pt/?c=pysmqeh";

export type PainId =
  | "comissoes"
  | "telefone"
  | "clientes"
  | "diasfracos"
  | "reservas"
  | "mesa"
  | "entregas"
  | "dados"
  | "equipa";

export const PAINS: { id: PainId; label: string; hint: string }[] = [
  { id: "comissoes", label: "Comissões altas das plataformas", hint: "Glovo, Uber Eats, Bolt ficam até 30%" },
  { id: "telefone", label: "Demasiadas encomendas por telefone", hint: "Erros, tempo perdido, linha ocupada" },
  { id: "clientes", label: "Os clientes não são meus", hint: "Sem contactos nem histórico" },
  { id: "diasfracos", label: "Dias fracos com pouco movimento", hint: "Falta de promoções que tragam clientes" },
  { id: "reservas", label: "Gestão de reservas confusa", hint: "Caderno, chamadas, faltas" },
  { id: "mesa", label: "Sala lenta / falta de staff", hint: "Demora a tirar pedidos na mesa" },
  { id: "entregas", label: "Entregas desorganizadas", hint: "Zonas, taxas, estafetas" },
  { id: "dados", label: "Não sei o que vende mais", hint: "Sem números claros do negócio" },
  { id: "equipa", label: "Dificuldade em contratar", hint: "Equipa curta para o volume" },
];

export type ModuleId =
  | "visao"
  | "poupanca"
  | "app"
  | "loja"
  | "reservas"
  | "mesa"
  | "gestao"
  | "entregas"
  | "marketing"
  | "estatisticas"
  | "casos"
  | "planos";

export type Module = {
  id: ModuleId;
  title: string;
  kicker: string;
  headline: string;
  points: string[];
  solves: PainId[];
};

export const MODULES: Module[] = [
  {
    id: "visao",
    kicker: "Visão geral",
    title: "O SQV em 30 segundos",
    headline: "Venda diretamente aos seus clientes, sem comissões de plataformas.",
    points: [
      "Loja online no seu domínio, com menu, encomendas, reservas e pedido na mesa",
      "App Android e iOS com o seu nome, logótipo e cores",
      "Painel de Gestão para configurar tudo e ver as estatísticas",
      "App Gestão de Pedidos no tablet: o pedido toca, imprime e é faturado",
      "O dinheiro das vendas entra diretamente na conta do restaurante",
    ],
    solves: [],
  },
  {
    id: "poupanca",
    kicker: "Quanto poupa",
    title: "Faça as contas: comissões e horas",
    headline: "As plataformas ficam com a margem. O canal próprio devolve-a.",
    points: [
      "Mensalidade fixa, venda o que vender",
      "Pagamentos diretos para a sua conta",
      "Exemplo: 300 pedidos de 20 € = 1.800 € em comissões a 30% vs 100,80 € no plano S2",
    ],
    solves: ["comissoes"],
  },
  {
    id: "app",
    kicker: "A sua app",
    title: "A sua app. A sua marca.",
    headline: "Deixe de ser só mais um na lista do marketplace.",
    points: [
      "Publicada na Google Play e na App Store com o seu nome",
      "Notificações push ilimitadas, sem custo por envio",
      "Promoções que enchem os dias fracos",
      "Os clientes são seus: a base de dados fica no seu sistema",
    ],
    solves: ["clientes", "diasfracos", "comissoes"],
  },
  {
    id: "loja",
    kicker: "Loja online",
    title: "Delivery e takeaway em 4 passos",
    headline: "O cliente encomenda sozinho — sem telefonemas, sem erros.",
    points: [
      "1. Abre o site ou a app e escolhe o restaurante",
      "2. Escolhe os produtos, opções e extras",
      "3. Indica entrega ou levantamento",
      "4. Paga (MB WAY, Multibanco, cartão, ou na entrega) e confirma",
    ],
    solves: ["telefone", "comissoes", "equipa"],
  },
  {
    id: "reservas",
    kicker: "Reservas",
    title: "Reservas de mesa sem comissões",
    headline: "O cliente reserva no site ou na app; a equipa vê tudo no tablet.",
    points: [
      "Indica pessoas e hora, deixa nome e contacto",
      "Recebe confirmação automática",
      "Calendário, mesas e áreas no Painel",
      "Impressão de tickets de reserva na app da loja",
    ],
    solves: ["reservas", "telefone"],
  },
  {
    id: "mesa",
    kicker: "Menú Mesa",
    title: "Pedido na mesa por QR Code",
    headline: "O cliente pede do telemóvel, direto para a cozinha.",
    points: [
      "Lê o QR Code da mesa e escolhe na carta",
      "O pedido segue para a cozinha com o número da mesa",
      "Menos tempo de espera, menos staff necessário na sala",
      "Adicional: +49,90 €/mês",
    ],
    solves: ["mesa", "equipa"],
  },
  {
    id: "gestao",
    kicker: "Operação",
    title: "Do pedido à entrega, tudo num só sistema",
    headline: "O pedido toca no tablet, o talão sai impresso. A equipa só aceita.",
    points: [
      "Encomendas, reservas e pedidos na mesa no mesmo ecrã",
      "Estados do pedido e faturação integrados",
      "Marcar esgotados atualiza o site e a app na hora",
      "Na adesão a SQV configura tudo, importa o menu e dá formação",
    ],
    solves: ["telefone", "equipa"],
  },
  {
    id: "entregas",
    kicker: "Entregas",
    title: "O seu restaurante, as suas regras de entrega",
    headline: "Zonas, taxas e estafetas — à sua medida.",
    points: [
      "Desenhe zonas no mapa com o preço de cada uma",
      "Taxa por quilómetro, sem prejuízo em entregas longe",
      "Estafetas próprios recebem a morada por SMS",
      "Parceiros: Uber Direct, Glovo Business, Shipday, Catcher",
    ],
    solves: ["entregas"],
  },
  {
    id: "marketing",
    kicker: "Marketing e fidelização",
    title: "Clientes que voltam",
    headline: "Cupões, ofertas, pontos e campanhas, a partir dos seus próprios dados.",
    points: [
      "Cupões e ofertas para dias fracos",
      "Pontos para os clientes (plano S3)",
      "Campanhas por Email e SMS e estados de cliente",
      "Notificações push ilimitadas para a app",
    ],
    solves: ["diasfracos", "clientes"],
  },
  {
    id: "estatisticas",
    kicker: "Estatísticas",
    title: "Decida com números",
    headline: "15 relatórios, do Resumo Executivo à Engenharia de Menu.",
    points: [
      "Vendas online, ticket médio e tipos de pedido",
      "Clientes registados e clientes com a app",
      "Engenharia de Menu: o que vende e o que dá margem",
      "Produtividade da equipa",
    ],
    solves: ["dados"],
  },
  {
    id: "casos",
    kicker: "Quem já vende connosco",
    title: "Restaurantes reais, resultados reais",
    headline: "Do sushi à pizza, de Sesimbra a Cascais.",
    points: [
      "Tia Cininha — Sesimbra: “A app tirou grande pressão do atendimento por telemóvel.”",
      "150 Gramas — Vila Franca de Xira: “Tem sido muito fácil gerir as encomendas da loja online.”",
      "Good Sushi — Quinta do Conde: “Trouxe modernidade e profissionalismo ao restaurante.”",
      "Amapizza — Lisboa: “O nosso sistema próprio é muito elogiado pelos clientes.”",
      "MakiSushi — Cascais: “Ideal para gestão de delivery e take away.”",
    ],
    solves: [],
  },
  {
    id: "planos",
    kicker: "Planos e preços",
    title: "Escolha o plano para o seu restaurante",
    headline: "0% por pedido e por reserva. Mensalidade fixa. Adesão em até 3x sem juros.",
    points: [],
    solves: [],
  },
];

export const PLANS = [
  { id: "S1", name: "Website + Reservas", price: "56,20 €", join: "159,90 €", items: ["Site com editor, blog e formulários", "Reservas sem comissões", "Impressão de reservas na app da loja"] },
  { id: "S2", name: "Loja Online + App", price: "100,80 €", join: "399,00 €", items: ["Delivery e takeaway no site e na app", "App Android e iOS com a sua marca", "Pagamentos online e push ilimitadas", "Parceiros de entrega"] },
  { id: "S3", name: "Full", price: "129,90 €", join: "[confirmar valor]", items: ["Tudo do S2", "Reservas no site e na app", "Pontos para os clientes"] },
];

export const EXTRAS = [
  { name: "QR Code Mesa", price: "+49,90 €/mês" },
  { name: "Sessão Fotográfica", price: "250 €" },
  { name: "Multi-loja", price: "+14,90 €/mês por loja" },
  { name: "QR Code Multi", price: "+14,90 €/mês por morada" },
];

export function recommendModules(pains: PainId[]): ModuleId[] {
  const set = new Set<ModuleId>(["visao"]);
  for (const m of MODULES) if (m.solves.some((p) => pains.includes(p))) set.add(m.id);
  set.add("casos");
  set.add("planos");
  return MODULES.map((m) => m.id).filter((id) => set.has(id));
}

export function savings(ordersPerMonth: number, avgTicket: number, commissionPct: number, planPrice = 100.8) {
  const sales = ordersPerMonth * avgTicket;
  const commissions = (sales * commissionPct) / 100;
  const monthly = Math.max(0, commissions - planPrice);
  return { sales, commissions, monthly, yearly: monthly * 12 };
}
