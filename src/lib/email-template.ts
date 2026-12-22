import { MEETING_URL } from "@/lib/presentation-link";

export interface ProposalEmailProps {
  restaurant: string;
  contactName?: string | null;
  proposalUrl: string;
  customMessage?: string;
}

/** Neutraliza marcação em texto vindo do formulário antes de o colocar no e-mail. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderProposalEmailHtml(props: ProposalEmailProps): string {
  const restaurant = escapeHtml(props.restaurant);
  const proposalUrl = escapeHtml(props.proposalUrl);
  const customMessage = props.customMessage ? escapeHtml(props.customMessage) : "";
  const contact = escapeHtml(props.contactName?.trim().split(" ")[0] || "Olá");
  const messageBlock = customMessage
    ? `<div style="background-color: #f0f7ff; border-left: 4px solid #0057a3; padding: 14px 18px; margin: 20px 0; border-radius: 4px; font-style: italic; color: #1e3a8a; line-height: 1.6;">
        ${customMessage.replace(/\n/g, "<br/>")}
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Proposta Estratégica SQV — ${restaurant}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 87, 163, 0.06);">
          
          <!-- Cabeçalho Oficial SQV -->
          <tr>
            <td style="padding: 26px 36px; background-color: #ffffff; border-bottom: 2px solid #f1f5f9;">
              <table border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <!-- Foguetão SQV -->
                  <td style="vertical-align: middle;">
                    <svg width="40" height="40" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block;">
                      <path d="M145 25 C105 32, 60 70, 50 110 L68 128 C108 118, 146 73, 153 33 Z" stroke="#0057a3" stroke-width="12" stroke-linejoin="round" fill="none"/>
                      <circle cx="118" cy="62" r="14" fill="#0057a3"/>
                      <path d="M50 110 C38 120, 26 142, 22 162 C42 158, 64 146, 74 134 Z" stroke="#0057a3" stroke-width="10" stroke-linejoin="round" fill="none"/>
                      <path d="M30 170 C42 158, 50 150, 50 150" stroke="#0057a3" stroke-width="10" stroke-linecap="round"/>
                    </svg>
                  </td>
                  <!-- Nome SQV® -->
                  <td style="vertical-align: middle; padding-left: 10px;">
                    <span style="font-size: 30px; font-weight: 900; color: #0057a3; letter-spacing: -0.5px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">SQV</span>
                    <span style="font-size: 16px; font-weight: 700; color: #0057a3; vertical-align: super; font-family: Arial, sans-serif;">&reg;</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Corpo Principal -->
          <tr>
            <td style="padding: 36px 36px 28px 36px;">
              <p style="font-size: 18px; font-weight: 600; margin: 0 0 16px 0; color: #0f172a;">
                Olá ${contact}, tudo bem?
              </p>
              
              <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 16px 0;">
                Conforme falámos, preparei a apresentação estratégica e proposta comercial personalizada para o <strong>${restaurant}</strong>.
              </p>

              <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 20px 0;">
                O objetivo é dotar o vosso restaurante de um canal próprio de vendas e encomendas diretas, estancando as comissões elevadas que hoje deixam nas plataformas.
              </p>

              ${messageBlock}

              <!-- Botão CTA Principal Azul Real SQV -->
              <table border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: #0057a3;">
                    <a href="${proposalUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 30px; font-size: 15px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 8px; letter-spacing: 0.2px;">
                      Ver a Proposta Interativa &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- O que encontra no documento -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin: 24px 0;">
                <p style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #0057a3; margin: 0 0 10px 0;">
                  O que encontra no documento:
                </p>
                <ul style="margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.65; color: #475569;">
                  <li>Simulador interativo onde pode ajustar o vosso volume real de pedidos;</li>
                  <li>Comparação detalhada de custos e plano recomendado para a vossa dimensão;</li>
                  <li>Projeção financeira clara com estimativa de poupança e retorno do investimento.</li>
                </ul>
              </div>

              <p style="font-size: 14px; line-height: 1.6; color: #64748b; margin: 20px 0 0 0;">
                Se preferir rever comigo em direto ou tirar alguma dúvida pontual, pode também 
                <a href="${MEETING_URL}" target="_blank" rel="noopener noreferrer" style="color: #0057a3; font-weight: 600; text-decoration: underline;">agendar aqui 15 minutos na minha agenda</a>.
              </p>
            </td>
          </tr>

          <!-- Assinatura Oficial Telmo Resgate -->
          <tr>
            <td style="padding: 24px 36px; border-top: 1px solid #e2e8f0; background-color: #ffffff;">
              <table border="0" cellspacing="0" cellpadding="0" width="100%">
                <tr>
                  <!-- Coluna Esquerda: Logótipo SQV Foguetão -->
                  <td style="vertical-align: middle; width: 110px; padding-right: 20px; border-right: 2px solid #e2e8f0;">
                    <svg width="48" height="48" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block; margin: 0 auto 6px auto;">
                      <path d="M145 25 C105 32, 60 70, 50 110 L68 128 C108 118, 146 73, 153 33 Z" stroke="#0057a3" stroke-width="12" stroke-linejoin="round" fill="none"/>
                      <circle cx="118" cy="62" r="14" fill="#0057a3"/>
                      <path d="M50 110 C38 120, 26 142, 22 162 C42 158, 64 146, 74 134 Z" stroke="#0057a3" stroke-width="10" stroke-linejoin="round" fill="none"/>
                      <path d="M30 170 C42 158, 50 150, 50 150" stroke="#0057a3" stroke-width="10" stroke-linecap="round"/>
                    </svg>
                    <div style="text-align: center; font-size: 18px; font-weight: 900; color: #0057a3; letter-spacing: -0.5px;">
                      SQV<span style="font-size: 11px; font-weight: 700; vertical-align: super;">&reg;</span>
                    </div>
                  </td>

                  <!-- Coluna Direita: Dados com Ícones Circulares Azuis -->
                  <td style="vertical-align: middle; padding-left: 20px;">
                    <table border="0" cellspacing="0" cellpadding="0">
                      <!-- Nome e Cargo -->
                      <tr>
                        <td style="vertical-align: middle; padding: 3px 0;">
                          <div style="width: 22px; height: 22px; background-color: #0057a3; border-radius: 50%; color: #ffffff; text-align: center; line-height: 22px; font-size: 11px; font-weight: bold; display: inline-block;">
                            &#128100;
                          </div>
                        </td>
                        <td style="vertical-align: middle; padding: 3px 0 3px 10px; font-size: 14px; font-weight: 700; color: #0f172a;">
                          Telmo Resgate - Head of Sales &amp; Growth
                        </td>
                      </tr>

                      <!-- Telefone -->
                      <tr>
                        <td style="vertical-align: middle; padding: 3px 0;">
                          <div style="width: 22px; height: 22px; background-color: #0057a3; border-radius: 50%; color: #ffffff; text-align: center; line-height: 22px; font-size: 11px; font-weight: bold; display: inline-block;">
                            &#9742;
                          </div>
                        </td>
                        <td style="vertical-align: middle; padding: 3px 0 3px 10px; font-size: 13px; font-weight: 700; color: #0f172a;">
                          <a href="tel:+351916491770" style="color: #0f172a; text-decoration: none;">+351 916 491 770</a>
                        </td>
                      </tr>

                      <!-- E-mail Comercial -->
                      <tr>
                        <td style="vertical-align: middle; padding: 3px 0;">
                          <div style="width: 22px; height: 22px; background-color: #0057a3; border-radius: 50%; color: #ffffff; text-align: center; line-height: 22px; font-size: 11px; font-weight: bold; display: inline-block;">
                            &#9993;
                          </div>
                        </td>
                        <td style="vertical-align: middle; padding: 3px 0 3px 10px; font-size: 13px; font-weight: 700; color: #0057a3;">
                          <a href="mailto:comercial@sistemaquevende.pt" style="color: #0057a3; text-decoration: none;">comercial@sistemaquevende.pt</a>
                        </td>
                      </tr>

                      <!-- Morada / Escritório -->
                      <tr>
                        <td style="vertical-align: top; padding: 3px 0;">
                          <div style="width: 22px; height: 22px; background-color: #0057a3; border-radius: 50%; color: #ffffff; text-align: center; line-height: 22px; font-size: 11px; font-weight: bold; display: inline-block;">
                            &#9906;
                          </div>
                        </td>
                        <td style="vertical-align: middle; padding: 3px 0 3px 10px; font-size: 12px; font-weight: 700; color: #0f172a; line-height: 1.4;">
                          Madan Parque, Rua dos Inventores<br/>
                          2825-182 Caparica
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Rodapé de Confidencialidade e RGPD -->
          <tr>
            <td style="padding: 18px 36px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
              <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                SQV &bull; Sistema Que Vende &bull; Proposta comercial confidencial destinada exclusivamente a ${restaurant}.<br/>
                Para mais informações consulte a nossa <a href="https://sistemaquevende.pt/privacidade" target="_blank" rel="noopener noreferrer" style="color: #0057a3; text-decoration: underline;">Política de Privacidade</a>.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
