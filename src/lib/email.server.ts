import { renderProposalEmailHtml, type ProposalEmailProps } from "./email-template";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend";

export interface SendEmailPayload extends ProposalEmailProps {
  to: string;
  subject?: string;
  /** Se ativo (ou se o domínio ainda não estiver verificado), envia via onboarding@resend.dev para teste */
  useTestSender?: boolean;
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

export async function sendProposalEmailServer(payload: SendEmailPayload): Promise<SendEmailResult> {
  const lovableApiKey = process.env["LOVABLE_API_KEY"];
  const resendApiKey = process.env["RESEND_API_KEY"];

  if (!lovableApiKey) {
    return { success: false, error: "LOVABLE_API_KEY não configurada no servidor." };
  }
  if (!resendApiKey) {
    return { success: false, error: "RESEND_API_KEY do conector Resend não encontrada." };
  }

  const subject = payload.subject || `Proposta Estratégica SQV — ${payload.restaurant}`;
  const html = renderProposalEmailHtml({
    restaurant: payload.restaurant,
    contactName: payload.contactName,
    proposalUrl: payload.proposalUrl,
    customMessage: payload.customMessage,
  });

  // Até o IT validar o domínio na segunda-feira, pode ser forçado onboarding@resend.dev para testes à tua própria caixa
  const sender = payload.useTestSender
    ? "Telmo Resgate - SQV <onboarding@resend.dev>"
    : "Telmo Resgate - SQV <comercial@sistemaquevende.pt>";

  try {
    const res = await fetch(`${GATEWAY_URL}/emails`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lovableApiKey}`,
        "X-Connection-Api-Key": resendApiKey,
      },
      body: JSON.stringify({
        from: sender,
        to: [payload.to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error(`Erro Resend [${res.status}]:`, errorText);

      // Se der erro de domínio não verificado, orienta com clareza
      if (res.status === 403 && errorText.includes("validation")) {
        return {
          success: false,
          error: "O domínio sistemaquevende.pt ainda aguarda validação DNS no Resend pelo IT. Para testar hoje, ativa o modo de teste para o teu e-mail do Resend.",
        };
      }

      return {
        success: false,
        error: `Falha no envio via Resend (${res.status}): ${errorText}`,
      };
    }

    const data = (await res.json()) as { id: string };
    return { success: true, id: data.id };
  } catch (err) {
    console.error("Exceção ao enviar e-mail:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro inesperado ao contactar o serviço de e-mail.",
    };
  }
}
