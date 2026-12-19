# Surface brief — `/restaurante/bdm-lounge`

## Scope

Landing pública de BDM Lounge. Modo: persuade. Cambiar únicamente diseño y composición; mantener datos, enlaces, agenda, reservas, mapa y flujo de preview.

## Audience and job

Inferido del recorrido existente: una persona que considera visitar el local y quiere entender su propuesta, ver la carta, reservar o llegar. Mantener a mano esas cuatro acciones. No se confirmó investigación independiente de audiencia.

## Content and proof

Usar la copia actual, destacados, precios e imágenes existentes en el repositorio. Mantener `LocalAgenda`, teléfono, Instagram y mapa. No añadir afirmaciones promocionales, horarios ni imágenes que aparenten mostrar el interior real. No hay foto local verificada del interior; Instagram no expuso el medio públicamente en la consulta.

## Direction contract

**THESIS:** presentar BDM como una experiencia nocturna de bar y cocina, no como una plantilla de restaurante basada en tarjetas repetidas. La oferta y las acciones deben entenderse de inmediato.

**OWN-WORLD:** seguir la imagen adjunta: base casi negra, oro cálido y marfil; tipografía editorial con carácter; fotografía grande y composición de revista. Reutilizar solo fotografía auténtica disponible en el repositorio.

**STORY:** reconocer BDM, entender la propuesta de tragos y cocina, descubrir destacados, solicitar reserva y terminar con contacto y ubicación verificables.

**FIRST VIEWPORT:** en la composición de referencia (1214 × 1296), navegación superior compacta; titular, texto y CTA a un lado; fotografía protagonista al otro; banda horizontal de atributos inmediatamente debajo. Adaptar sin perder el orden en móvil.

**FORM:** comp-first; la imagen aportada es el comp aprobado y contrato espacial, no un activo de la página. No abrir ronda de alternativas. `seed: none (pinned)` — «hay que rediseñar la landing de BDM igual a esta imagen» y «Sí: conservar datos, acciones y mapa actuales; cambiar diseño y composición».

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Open decisions / implementation notes

- Si hace falta completar fotografía, solicitar al equipo fotos auténticas; no sustituirlas por stock o generación que simule el interior real.
- No mover ni reescribir la lógica de `LocalAgenda` ni del mapa; el iframe de Google Maps permanece al final de la experiencia rediseñada.
