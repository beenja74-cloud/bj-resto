import { z } from "zod";

export const localSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const httpsLinkSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Usa un enlace completo y seguro (https://).");
export const flyerImagePathSchema = z
  .string()
  .trim()
  .max(128)
  .refine(
    (value) =>
      !value ||
      /^[a-z0-9]+(?:-[a-z0-9]+)*\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/i.test(
        value,
      ),
    "La imagen del flyer no tiene una ruta válida.",
  );
const timestamp = z.string().datetime({ offset: true });
export const agendaEventSchema = z
  .object({
    id: z.string().uuid().optional(),
    titulo: z.string().trim().min(2, "Escribe el nombre del evento.").max(120),
    tipo: z.enum(["evento", "promocion", "dj", "comida"]),
    descripcion: z.string().trim().max(1500),
    inicio: timestamp,
    fin: timestamp,
    flyer: httpsLinkSchema,
    flyer_imagen: flyerImagePathSchema,
    publicado: z.boolean(),
  })
  .refine((v) => Date.parse(v.fin) > Date.parse(v.inicio), {
    message: "El término debe ser posterior al inicio.",
    path: ["fin"],
  });
export const reservationSchema = z
  .object({
    slug: localSlugSchema,
    requestId: z.string().uuid(),
    nombre: z.string().trim().min(2, "Escribe tu nombre.").max(100),
    telefono: z
      .string()
      .trim()
      .max(30)
      .regex(/^\+?[\d ()-]{8,30}$/, "Revisa tu teléfono.")
      .refine((v) => v.replace(/\D/g, "").length >= 8, "Revisa tu teléfono."),
    email: z.union([z.literal(""), z.string().trim().email("Revisa tu correo.").max(255)]),
    fecha: timestamp,
    personas: z.number().int().min(1).max(50),
    notas: z.string().trim().max(1000),
    consentimiento: z.literal(true, {
      errorMap: () => ({ message: "Autoriza el uso de tus datos para gestionar esta reserva." }),
    }),
  })
  .refine((v) => Date.parse(v.fecha) > Date.now(), {
    message: "Elige una fecha futura.",
    path: ["fecha"],
  });
export type AgendaInput = z.infer<typeof agendaEventSchema>;
export type AgendaEvent = AgendaInput & { id: string };
export type ReservationInput = z.infer<typeof reservationSchema>;
export type ReservationRow = Omit<ReservationInput, "slug" | "requestId" | "consentimiento"> & {
  id: string;
  estado: "pendiente" | "confirmada" | "rechazada" | "cancelada";
  created_at: string;
};
export const agendaResponseSchema = z.object({
  eventos: z.array(agendaEventSchema.and(z.object({ id: z.string().uuid() }))).max(200),
});
export function agendaGroups(events: AgendaEvent[]) {
  return [...events]
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .reduce<Record<string, AgendaEvent[]>>((groups, event) => {
      const day = new Intl.DateTimeFormat("es-CL", {
        timeZone: "America/Santiago",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(event.inicio));
      (groups[day] ??= []).push(event);
      return groups;
    }, {});
}
export const agendaTypeLabels = {
  evento: "Evento",
  promocion: "Promoción",
  dj: "DJ / música",
  comida: "Menú del día",
};
