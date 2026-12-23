import { supabase } from "@/integrations/supabase/client";

export const MEDIA_BUCKET = "module-media";
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;

/** A extensão vem sempre do tipo MIME validado, nunca do nome do ficheiro. */
const EXT_BY_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export type EmbedProvider = "youtube" | "vimeo" | "loom";

export type ParsedVideo =
  { kind: "embed"; provider: EmbedProvider; id: string; src: string } | { kind: "file"; src: string };

export function isHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function extractYouTubeId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com") {
    const v = parsed.searchParams.get("v");
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if ((parts[0] === "embed" || parts[0] === "shorts") && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
      return parts[1];
    }
  }
  return null;
}

export function extractVimeoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  const candidate = parts[0] === "video" ? parts[1] : parts[0];
  return candidate && /^\d+$/.test(candidate) ? candidate : null;
}

export function extractLoomId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "loom.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  if ((parts[0] === "share" || parts[0] === "embed") && parts[1] && /^[a-zA-Z0-9]{16,64}$/.test(parts[1])) {
    return parts[1];
  }
  return null;
}

/**
 * Valida um URL de vídeo e reconstrói sempre o src de embed a partir do ID extraído.
 * Nunca devolve o URL colado para dentro de um iframe.
 */
export function parseVideoUrl(raw: string | null | undefined): ParsedVideo | null {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed || !isHttpsUrl(trimmed)) return null;
  const parsed = new URL(trimmed);

  const yt = extractYouTubeId(parsed);
  if (yt) {
    // Domínio sem cookies: não grava nada na lead até ela carregar em play.
    return { kind: "embed", provider: "youtube", id: yt, src: `https://www.youtube-nocookie.com/embed/${yt}` };
  }

  const vimeo = extractVimeoId(parsed);
  if (vimeo) {
    // Vídeos "não listados" precisam do hash (vimeo.com/123/abcdef ou ?h=abcdef).
    const parts = parsed.pathname.split("/").filter(Boolean);
    const rest = parts[0] === "video" ? parts.slice(2) : parts.slice(1);
    const hash = parsed.searchParams.get("h") ?? rest[0] ?? null;
    const query = hash && /^[a-zA-Z0-9]{6,32}$/.test(hash) ? `?h=${hash}` : "";
    return {
      kind: "embed",
      provider: "vimeo",
      id: vimeo,
      src: `https://player.vimeo.com/video/${vimeo}${query}`,
    };
  }

  const loom = extractLoomId(parsed);
  if (loom) {
    return { kind: "embed", provider: "loom", id: loom, src: `https://www.loom.com/embed/${loom}` };
  }

  const path = parsed.pathname.toLowerCase();
  if (path.endsWith(".mp4") || path.endsWith(".webm")) {
    return { kind: "file", src: parsed.toString() };
  }

  return null;
}

export function resolveModuleMediaUrl(path: string | null | undefined): string | null {
  const clean = path?.trim().replace(/^\/+/, "");
  if (!clean) return null;
  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(clean);
  return isHttpsUrl(data.publicUrl) ? data.publicUrl : null;
}

export function resolveVideoSource(
  videoUrl: string | null | undefined,
  videoPath: string | null | undefined,
): ParsedVideo | null {
  if (videoPath?.trim()) {
    const publicUrl = resolveModuleMediaUrl(videoPath);
    if (publicUrl) return { kind: "file", src: publicUrl };
  }
  return parseVideoUrl(videoUrl);
}

export function validateMediaFile(file: File, kind: "image" | "video"): string | null {
  const allowed: readonly string[] = kind === "image" ? ALLOWED_IMAGE_TYPES : ALLOWED_VIDEO_TYPES;
  if (!allowed.includes(file.type)) {
    return kind === "image" ? "Formato inválido. Use PNG, JPEG ou WebP." : "Formato inválido. Use MP4 ou WebM.";
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return "O ficheiro excede o limite de 50 MB.";
  }
  return null;
}

export async function uploadModuleMedia(file: File, folder: string, kind: "image" | "video") {
  const err = validateMediaFile(file, kind);
  if (err) throw new Error(err);

  const ext = EXT_BY_TYPE[file.type] ?? (kind === "image" ? "png" : "mp4");
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "_");
  const path = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;

  const publicUrl = resolveModuleMediaUrl(path);
  return { path, publicUrl };
}
