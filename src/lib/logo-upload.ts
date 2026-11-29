export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
export function logoError(file: { size: number; type: string }): string | null {
  if (!LOGO_MIME_TYPES.includes(file.type)) return "Escolha um ficheiro PNG, JPG, WebP ou SVG.";
  if (file.size > LOGO_MAX_BYTES) return "O logótipo não pode exceder 2 MB.";
  return null;
}