export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_MAX_BYTES = 300 * 1024;
const OG_QUALITIES = [0.84, 0.72, 0.6, 0.48, 0.4] as const;

export type OgResult =
  | { ok: true; blob: Blob; size: number; width: number; height: number }
  | { ok: false; reason: "cors_blocked" | "decode_failed" | "too_large" };
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("decode_failed"));
    img.src = src;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function generateOgImage(photoUrl: string): Promise<OgResult> {
  let img: HTMLImageElement;
  try {
    img = await loadImage(photoUrl);
  } catch {
    return { ok: false, reason: "cors_blocked" };
  }
  if (!img.naturalWidth || !img.naturalHeight) return { ok: false, reason: "decode_failed" };
  const canvas = document.createElement("canvas");
  canvas.width = OG_WIDTH;
  canvas.height = OG_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { ok: false, reason: "decode_failed" };
  const scale = Math.max(OG_WIDTH / img.naturalWidth, OG_HEIGHT / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
  try {
    ctx.drawImage(img, (OG_WIDTH - w) / 2, (OG_HEIGHT - h) / 2, w, h);
  } catch {
    return { ok: false, reason: "cors_blocked" };
  }
  for (const quality of OG_QUALITIES) {
    let blob: Blob | null = null;
    try {
      blob = await canvasBlob(canvas, quality);
    } catch {
      return { ok: false, reason: "cors_blocked" };
    }
    if (blob && blob.size <= OG_MAX_BYTES) {
      return { ok: true, blob, size: blob.size, width: OG_WIDTH, height: OG_HEIGHT };
    }
  }
  return { ok: false, reason: "too_large" };
}

export async function uploadOgImage(blob: Blob): Promise<string> {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sessão expirada. Inicia sessão novamente.");
  const path = `${userData.user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("og-images").upload(path, blob, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("og-images").getPublicUrl(path);
  return data.publicUrl;
}
