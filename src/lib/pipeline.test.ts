import { describe, expect, it } from "vitest";
import { daysInStage, isHot, isStalled, stageOf, statusAfterJoinLinkSent, statusAfterPresentationSent, statusForDrop, statusForStage, STAGES } from "./pipeline";
import { proposalMeeting } from "./meeting-edit";

const now = new Date("2026-12-10T12:00:00Z");

describe("ciclo comercial das leads", () => {
  it("tem 5 colunas e cada estado pertence a uma só", () => {
    expect(STAGES.map((s) => s.id)).toEqual(["novas", "enviada", "acompanhamento", "reuniao", "concluidas"]);
    expect(stageOf("nova")).toBe("novas");
    expect(stageOf("link_enviado")).toBe("enviada");
    expect(stageOf("acompanhamento")).toBe("acompanhamento");
    for (const s of ["agendada", "realizada", "proposta"]) expect(stageOf(s)).toBe("reuniao");
    for (const s of ["confirmada", "nao_avancou"]) expect(stageOf(s)).toBe("concluidas");
  });
  it("enviar a apresentação só avança uma lead nova e nunca recua as outras", () => {
    expect(statusAfterPresentationSent("nova")).toBe("link_enviado");
    for (const s of ["acompanhamento", "agendada", "realizada", "confirmada", "nao_avancou"]) expect(statusAfterPresentationSent(s)).toBe(s);
  });
  it("enviar o link de adesão põe a lead em acompanhamento sem desfazer uma reunião", () => {
    expect(statusAfterJoinLinkSent("link_enviado")).toBe("acompanhamento");
    expect(statusAfterJoinLinkSent("agendada")).toBe("agendada");
  });
  it("arrastar para Reunião marca reunião agendada; dentro da mesma coluna nada muda", () => {
    expect(statusForStage("reuniao", "acompanhamento")).toBe("agendada");
    expect(statusForStage("reuniao", "realizada")).toBe("realizada");
    expect(statusForStage("enviada", "nova")).toBe("link_enviado");
  });
  it("fica estagnada com mais de 7 dias na mesma etapa, exceto se concluída", () => {
    expect(daysInStage("2026-12-03T12:00:00Z", now)).toBe(7);
    expect(isStalled("link_enviado", "2026-12-03T12:00:00Z", now)).toBe(false);
    expect(isStalled("link_enviado", "2026-12-02T11:00:00Z", now)).toBe(true);
    expect(isStalled("confirmada", "2026-11-01T11:00:00Z", now)).toBe(false);
  });
  it("concluir exige soltar explicitamente em Confirmada ou Não Avançou", () => {
    expect(statusForDrop("outcome:confirmada", "acompanhamento")).toBe("confirmada");
    expect(statusForDrop("outcome-tab:nao_avancou", "acompanhamento")).toBe("nao_avancou");
    expect(statusForDrop("concluidas", "acompanhamento")).toBe("acompanhamento");
    expect(statusForDrop("desconhecida", "nova")).toBe("nova");
  });
  it("está quente se abriu ou reativou a proposta nas últimas 48 horas", () => {
    expect(isHot({ lastAt: "2026-12-08T13:00:00Z", reactivatedAt: null }, now)).toBe(true);
    expect(isHot({ lastAt: "2026-12-08T11:00:00Z", reactivatedAt: null }, now)).toBe(false);
    expect(isHot({ lastAt: null, reactivatedAt: "2026-12-10T08:00:00Z" }, now)).toBe(true);
    expect(isHot(null, now)).toBe(false);
  });
  it("com apresentações repetidas vale a primeira, cujo link foi enviado", () => {
    expect(proposalMeeting([{ id: "segunda", created_at: "2026-12-03T16:10:00Z" }, { id: "primeira", created_at: "2026-12-03T16:02:00Z" }])?.id).toBe("primeira");
  });
});
