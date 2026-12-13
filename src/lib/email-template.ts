import { CONTACT_NAME, CONTACT_PHONE_LABEL, CONTACT_ROLES, MEETING_URL } from "@/lib/presentation-link";

export interface ProposalEmailProps {
  restaurant: string;
  contactName?: string | null;
  proposalUrl: string;
  customMessage?: string;
}

export function renderProposalEmailHtml({
  restaurant,
  contactName,
  proposalUrl,
  customMessage,
}: ProposalEmailProps): string {
  const contact = contactName ? contactName.trim().split(" ")[0] : "Olá";
  const messageBlock = customMessage
    ? `<div style="background-color: #f8fafc; border-left: 4px solid #f97316; padding: 14px 18px; margin: 20px 0; border-radius: 4px; font-style: italic; color: #334155; line-height: 1.6;">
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
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);">
          
          <!-- Cabeçalho -->
          <tr>
            <td style="padding: 32px 36px; background-color: #0f172a; text-align: left;">
              <span style="font-size: 28px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">sqv<span style="color: #f97316;">.</span></span>
              <span style="margin-left: 8px; font-size: 14px; color: #94a3b8; font-weight: 500;">Sistema Que Vende</span>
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

              <!-- Botão CTA Principal -->
              <table border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
                <tr>
                  <td align="center" style="border-radius: 10px; background-color: #f97316;">
                    <a href="${proposalUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 10px;">
                      Ver a Proposta Interativa &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Destaques Práticos -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin: 24px 0;">
                <p style="font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #f97316; margin: 0 0 8px 0;">
                  O que encontra no documento:
                </p>
                <ul style="margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.6; color: #475569;">
                  <li>Simulador interativo onde pode ajustar o vosso volume real de pedidos;</li>
                  <li>Comparação detalhada de custos e plano recomendado para a vossa dimensão;</li>
                  <li>Configuração completa do menu inicial feita por nós em 15 dias úteis (mediante entrega da documentação).</li>
                </ul>
              </div>

              <p style="font-size: 14px; line-height: 1.6; color: #64748b; margin: 20px 0 0 0;">
                Se preferir rever comigo em direto ou tirar alguma dúvida pontual, pode também 
                <a href="${MEETING_URL}" target="_blank" rel="noopener noreferrer" style="color: #f97316; font-weight: 600; text-decoration: underline;">agendar aqui 15 minutos na minha agenda</a>.
              </p>
            </td>
          </tr>

          <!-- Assinatura do Telmo -->
          <tr>
            <td style="padding: 24px 36px; border-top: 1px solid #e2e8f0; background-color: #fcfcfd;">
              <table border="0" cellspacing="0" cellpadding="0" width="100%">
                <tr>
                  <td>
                    <p style="font-size: 16px; font-weight: 700; margin: 0 0 4px 0; color: #0f172a;">${CONTACT_NAME}</p>
                    <p style="font-size: 13px; color: #64748b; margin: 0 0 2px 0;">${CONTACT_ROLES[0]}</p>
                    <p style="font-size: 13px; color: #64748b; margin: 0 0 10px 0;">${CONTACT_ROLES[1]}</p>
                    <p style="font-size: 13px; color: #0f172a; margin: 0;">
                      <strong>Tel:</strong> <a href="tel:+351${CONTACT_PHONE_LABEL.replace(/\s/g, "")}" style="color: #0f172a; text-decoration: none;">${CONTACT_PHONE_LABEL}</a> &bull; 
                      <a href="mailto:comercial@sistemaquevende.pt" style="color: #f97316; text-decoration: none;">comercial@sistemaquevende.pt</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Rodapé de Confidencialidade e RGPD -->
          <tr>
            <td style="padding: 20px 36px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
              <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                SQV &bull; Sistema Que Vende &bull; Proposta comercial confidencial destinada exclusivamente a ${restaurant}.<br/>
                Para mais informações consulte a nossa <a href="https://sistemaquevende.pt/privacidade" target="_blank" rel="noopener noreferrer" style="color: #94a3b8; text-decoration: underline;">Política de Privacidade</a>.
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
