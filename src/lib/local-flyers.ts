import { supabase } from "@/integrations/supabase/client";
import { flyerImagePathSchema, localSlugSchema } from "@/lib/local-agenda";

const FLYER_BUCKET = "landing-flyers";
const FLYER_MAX_BYTES = 5 * 1024 * 1024;
const FLYER_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function uploadLocalFlyer(slug: string, file: File): Promise<string> {
  const branchSlug = localSlugSchema.parse(slug);
  const extension = FLYER_EXTENSIONS[file.type];
  if (!extension || file.size <= 0 || file.size > FLYER_MAX_BYTES) {
    throw new Error("Usa una imagen JPG, PNG o WebP de hasta 5 MB.");
  }

  const path = flyerImagePathSchema.parse(`${branchSlug}/${crypto.randomUUID()}.${extension}`);
  const { error } = await supabase.storage.from(FLYER_BUCKET).upload(path, file, {
    cacheControl: "31536000",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error("No se pudo cargar la imagen. Revisa la sucursal y tu conexión.");
  return path;
}

export function localFlyerPublicUrl(path: string): string {
  const safePath = flyerImagePathSchema.parse(path);
  return supabase.storage.from(FLYER_BUCKET).getPublicUrl(safePath).data.publicUrl;
}

export async function deleteLocalFlyer(path: string): Promise<void> {
  const safePath = flyerImagePathSchema.parse(path);
  const { error } = await supabase.storage.from(FLYER_BUCKET).remove([safePath]);
  if (error) throw new Error("No se pudo retirar el archivo anterior del almacenamiento.");
}
