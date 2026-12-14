/* ============================================================
 * Catálogo de degradados para el fondo de la carta.
 *
 * Colección propia (estilo gradients.app): cada degradado tiene nombre,
 * etiquetas para buscarlo y sus colores. El CSS se arma al vuelo para poder
 * cambiar el ángulo desde el panel del admin.
 * ========================================================== */

export interface GradientPreset {
  /** Nombre visible en el buscador. */
  name: string;
  /** Palabras clave para la búsqueda (colores, ánimo, comida…). */
  tags: string[];
  /** Colores del degradado, de inicio a fin. */
  colors: string[];
}

/** Arma el CSS de un degradado lineal con el ángulo elegido. */
export function gradientCss(colors: string[], angle = 135): string {
  return `linear-gradient(${angle}deg, ${colors.join(", ")})`;
}

/** Degradado en miniatura para las muestras del buscador. */
export function previewCss(preset: GradientPreset): string {
  return gradientCss(preset.colors, 135);
}

export const GRADIENTS: GradientPreset[] = [
  {
    name: "Mantequilla",
    tags: ["amarillo", "cálido", "suave", "desayuno"],
    colors: ["#fff1b8", "#ffd166"],
  },
  {
    name: "Miel tibia",
    tags: ["amarillo", "naranjo", "cálido", "dulce"],
    colors: ["#ffe29f", "#ffa99f"],
  },
  {
    name: "Atardecer",
    tags: ["naranjo", "rosado", "cálido", "tarde"],
    colors: ["#ff9a9e", "#fad0c4"],
  },
  {
    name: "Mango",
    tags: ["naranjo", "amarillo", "fruta", "tropical"],
    colors: ["#f7971e", "#ffd200"],
  },
  {
    name: "Durazno",
    tags: ["rosado", "naranjo", "fruta", "suave"],
    colors: ["#ffecd2", "#fcb69f"],
  },
  { name: "Coral", tags: ["rojo", "rosado", "cálido", "energía"], colors: ["#ff758c", "#ff7eb3"] },
  { name: "Sandía", tags: ["rojo", "verde", "fruta", "verano"], colors: ["#ff5f6d", "#ffc371"] },
  { name: "Tomate", tags: ["rojo", "cálido", "italiano", "pizza"], colors: ["#f85032", "#e73827"] },
  {
    name: "Vino tinto",
    tags: ["rojo", "oscuro", "elegante", "noche"],
    colors: ["#6a0f1a", "#c0392b"],
  },
  {
    name: "Chocolate",
    tags: ["café", "oscuro", "postre", "dulce"],
    colors: ["#3e2723", "#795548"],
  },
  {
    name: "Café con leche",
    tags: ["café", "beige", "suave", "desayuno"],
    colors: ["#d7ccc8", "#8d6e63"],
  },
  {
    name: "Pan recién horneado",
    tags: ["beige", "cálido", "neutro", "panadería"],
    colors: ["#f6e7d8", "#e0c3a0"],
  },
  { name: "Crema", tags: ["blanco", "beige", "neutro", "limpio"], colors: ["#fdfbfb", "#ebedee"] },
  { name: "Papel", tags: ["blanco", "gris", "neutro", "minimal"], colors: ["#ffffff", "#f1f2f6"] },
  { name: "Niebla", tags: ["gris", "neutro", "suave", "minimal"], colors: ["#e0eafc", "#cfdef3"] },
  {
    name: "Menta fresca",
    tags: ["verde", "fresco", "suave", "limpio"],
    colors: ["#d4fc79", "#96e6a1"],
  },
  {
    name: "Limón",
    tags: ["verde", "amarillo", "fresco", "cítrico"],
    colors: ["#f1f9a5", "#c1e94c"],
  },
  { name: "Palta", tags: ["verde", "natural", "saludable"], colors: ["#a8e063", "#56ab2f"] },
  { name: "Bosque", tags: ["verde", "oscuro", "natural", "noche"], colors: ["#134e5e", "#71b280"] },
  { name: "Albahaca", tags: ["verde", "hierba", "italiano"], colors: ["#2af598", "#009efd"] },
  {
    name: "Agua clara",
    tags: ["celeste", "azul", "fresco", "verano"],
    colors: ["#89f7fe", "#66a6ff"],
  },
  { name: "Cielo", tags: ["celeste", "azul", "suave", "día"], colors: ["#a1c4fd", "#c2e9fb"] },
  {
    name: "Mar profundo",
    tags: ["azul", "oscuro", "elegante", "noche"],
    colors: ["#141e30", "#243b55"],
  },
  { name: "Océano", tags: ["azul", "verde", "fresco", "mariscos"], colors: ["#2e3192", "#1bffff"] },
  {
    name: "Turquesa",
    tags: ["celeste", "verde", "fresco", "tropical"],
    colors: ["#43e97b", "#38f9d7"],
  },
  {
    name: "Lavanda",
    tags: ["lila", "morado", "suave", "romántico"],
    colors: ["#e0c3fc", "#8ec5fc"],
  },
  { name: "Uva", tags: ["morado", "fruta", "oscuro"], colors: ["#7028e4", "#e5b2ca"] },
  {
    name: "Noche violeta",
    tags: ["morado", "oscuro", "noche", "elegante"],
    colors: ["#2b1055", "#7597de"],
  },
  {
    name: "Algodón de azúcar",
    tags: ["rosado", "celeste", "dulce", "infantil"],
    colors: ["#fbc2eb", "#a6c1ee"],
  },
  {
    name: "Frutilla con crema",
    tags: ["rosado", "blanco", "postre", "dulce"],
    colors: ["#ffdde1", "#ee9ca7"],
  },
  { name: "Rosa polvo", tags: ["rosado", "suave", "elegante"], colors: ["#f6d5f7", "#fbe9d7"] },
  {
    name: "Helado",
    tags: ["rosado", "celeste", "postre", "verano"],
    colors: ["#fddb92", "#d1fdff"],
  },
  {
    name: "Amanecer",
    tags: ["naranjo", "rosado", "mañana", "cálido"],
    colors: ["#f6d365", "#fda085"],
  },
  {
    name: "Fuego",
    tags: ["rojo", "naranjo", "parrilla", "energía"],
    colors: ["#f12711", "#f5af19"],
  },
  { name: "Brasa", tags: ["rojo", "oscuro", "parrilla", "carne"], colors: ["#870000", "#190a05"] },
  { name: "Carbón", tags: ["negro", "gris", "oscuro", "moderno"], colors: ["#232526", "#414345"] },
  {
    name: "Pizarra",
    tags: ["negro", "oscuro", "bar", "moderno"],
    colors: ["#0f2027", "#203a43", "#2c5364"],
  },
  {
    name: "Medianoche",
    tags: ["negro", "azul", "oscuro", "noche"],
    colors: ["#000428", "#004e92"],
  },
  {
    name: "Oro viejo",
    tags: ["dorado", "amarillo", "elegante", "premium"],
    colors: ["#b78628", "#fcc200", "#b78628"],
  },
  {
    name: "Champaña",
    tags: ["dorado", "beige", "elegante", "celebración"],
    colors: ["#fceabb", "#f8b500"],
  },
  {
    name: "Cobre",
    tags: ["café", "naranjo", "elegante", "rústico"],
    colors: ["#b79891", "#94716b"],
  },
  { name: "Neón", tags: ["morado", "rosado", "fiesta", "bar"], colors: ["#fc00ff", "#00dbde"] },
  { name: "Sushi", tags: ["rojo", "negro", "japonés", "elegante"], colors: ["#1f1c2c", "#928dab"] },
  {
    name: "Taco",
    tags: ["amarillo", "rojo", "mexicano", "fiesta"],
    colors: ["#f7b733", "#fc4a1a"],
  },
  {
    name: "Curry",
    tags: ["amarillo", "café", "indio", "especias"],
    colors: ["#f2994a", "#f2c94c"],
  },
  { name: "Pistacho", tags: ["verde", "beige", "postre", "suave"], colors: ["#cfd9df", "#a8c686"] },
  { name: "Arándano", tags: ["morado", "azul", "fruta", "postre"], colors: ["#4b6cb7", "#182848"] },
  {
    name: "Tropical",
    tags: ["verde", "amarillo", "verano", "jugos"],
    colors: ["#f9f047", "#0fd850"],
  },
  {
    name: "Primavera",
    tags: ["rosado", "verde", "flores", "suave"],
    colors: ["#fbc7d4", "#9796f0"],
  },
  {
    name: "Invierno",
    tags: ["celeste", "blanco", "frío", "suave"],
    colors: ["#e6dada", "#274046"],
  },
];

/** Busca degradados por nombre o etiqueta (sin tildes ni mayúsculas). */
export function searchGradients(query: string): GradientPreset[] {
  const q = normalizar(query);
  if (!q) return GRADIENTS;
  const palabras = q.split(/\s+/).filter(Boolean);
  return GRADIENTS.filter((g) => {
    const heno = normalizar(`${g.name} ${g.tags.join(" ")}`);
    return palabras.every((p) => heno.includes(p));
  });
}

/** Un degradado al azar del catálogo. */
export function randomGradient(): GradientPreset {
  const i = Math.floor(Math.random() * GRADIENTS.length);
  return GRADIENTS[i] as GradientPreset;
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}
