import { describe, expect, it } from "vitest";
import { origemDaFala } from "./onboarding-origem";

describe("origemDaFala", () => {
  it("reconhece a plataforma no meio da frase", () => {
    expect(origemDaFala("Vi um vídeo no Instagram")).toBe("instagram");
    expect(origemDaFala("foi pelo tik tok")).toBe("tiktok");
    expect(origemDaFala("um amigo me indicou")).toBe("indicacao");
    expect(origemDaFala("pesquisei no Google")).toBe("google");
  });
  it("recusa só quando nenhuma origem aparece", () => {
    expect(origemDaFala("não quero falar")).toBe("skip");
    expect(origemDaFala("não foi pelo Instagram")).toBe("instagram");
  });
  it("texto livre fica sem origem", () => {
    expect(origemDaFala("num evento da faculdade")).toBeNull();
  });
});
