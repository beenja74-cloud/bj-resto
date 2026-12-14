# Dirección de BJresto: arquetipos de landing y carta

## Recomendación

BJresto usa un híbrido de cinco patrones: landing inmersiva para deseo y marca; carta utility-first para encontrar categorías, platos, precios y disponibilidad rápidamente; storytelling local breve; y campañas estacionales versionadas por fecha.

## Cinco arquetipos evaluados

1. **Editorial gastronómico / menú como revista.** Tipografía protagonista, ritmo de lectura, fotografía grande y composición de portada. Referencias revisadas: Amrit Palace, Qissa, Da Pietro 1955, Diodona y Restaurant GEM. Aporta percepción premium, pero necesita una navegación funcional para no esconder precios o categorías.
2. **Inmersivo visual / food-first.** El plato, el local o la portada fotográfica ocupan el primer plano; el texto acompaña. Referencias revisadas: Tastavents y Monsieur. Es el arquetipo elegido para el hero de sucursal, con fallback estático en móvil y parallax sólo en desktop.
3. **Utility-first / carta orientada a conversión.** Búsqueda, categorías persistentes, precios visibles, disponibilidad y acciones directas. Referencias revisadas: Tripletta, Dash Burger y repositorios de cartas digitales en React. Es la base que se conserva para `CartaView`, porque el visitante llega con intención práctica.
4. **Herencia local / storytelling.** La dirección, comuna, nombre del restaurante, rituales y contexto territorial se convierten en señales de identidad. Referencias revisadas: Chambres d’Amis, Union Boulangerie y trabajos editoriales gastronómicos. Se aplica mediante datos de sucursal, agenda y copy local breve.
5. **Eventos y seasonal drops.** Campañas de Navidad, Año Nuevo, Pascua, Día de la Madre, Día del Padre, Fiestas Patrias, Halloween y Cyber aparecen por ventana de fechas. El patrón se implementa como diccionario y resolver reutilizable, no como contenido hardcodeado en una sola página.

## Decisiones de implementación

- Mantener funcionalidad HTML, mobile-first, búsqueda, categorías, precios y disponibilidad de la carta existente.
- Montar `img-auto-parallax` sólo cuando `matchMedia('(min-width: 1024px)')` es verdadero; en móvil se conserva una imagen estática para evitar loops y consumo innecesario.
- Usar `prefers-reduced-motion` para eliminar transiciones y animaciones no esenciales.
- Mostrar campañas estacionales automáticamente en landing y carta mediante `seasonalCampaignFor()`.
- Evitar datos ficticios, métricas inventadas y cambios de rutas públicas existentes.
