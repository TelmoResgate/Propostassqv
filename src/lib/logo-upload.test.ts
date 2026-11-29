import { expect, it } from "vitest";
import { logoError, LOGO_MAX_BYTES } from "./logo-upload";
it("aceita PNG até 2 MB e rejeita tamanhos superiores", () => {
  expect(logoError({ size: LOGO_MAX_BYTES, type: "image/png" })).toBeNull();
  expect(logoError({ size: LOGO_MAX_BYTES + 1, type: "image/png" })).not.toBeNull();
});
it("aceita JPG, SVG e WebP mas não PDF", () => {
  for (const type of ["image/jpeg", "image/svg+xml", "image/webp"]) expect(logoError({ size: 100, type })).toBeNull();
  expect(logoError({ size: 100, type: "application/pdf" })).not.toBeNull();
});