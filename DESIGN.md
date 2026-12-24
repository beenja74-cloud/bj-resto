# Diseño de la landing BDM Lounge

Revisión de implementación: 19 de diciembre de 2026. Referencia visual: `.impeccable/reference/bdm-landing-reference.png` (comp-first, 1214 × 1296). La captura de referencia define la composición y el estilo; no se renderiza como un activo de página.

## Dirección visual

La página usa una base nocturna casi negra, marfil y oro cálido, con fotografía local de producto y una serif editorial para los titulares. Se mantiene la identidad existente y se acerca la experiencia al comp aprobado sin reemplazar información, agenda ni acciones.

| Token              | Valor                                                        | Uso                          |
| ------------------ | ------------------------------------------------------------ | ---------------------------- |
| `--bdm-night`      | `#0d0c0a`                                                    | Fondo principal              |
| `--bdm-surface`    | `#171510`                                                    | Superficies oscuras          |
| `--bdm-ivory`      | `#f4eee2`                                                    | Texto principal              |
| `--bdm-muted`      | `#c1b9ab`                                                    | Texto secundario             |
| `--bdm-gold`       | `#c9a96d`                                                    | Acciones y énfasis           |
| `--bdm-gold-light` | `#dfc58c`                                                    | Detalles de titulares y foco |
| `--font-display`   | Iowan Old Style / Palatino Linotype / Book Antiqua / Georgia | Titulares editoriales        |

## Composición e interacción

La primera vista combina propuesta y acceso a carta/reserva con una galería de tres fotografías locales de cócteles: BDM Sour 2x, Maqui Sour y Mule Patagónico. No se presenta fotografía de producto como si mostrara el interior del local. En móvil el hero se apila y conserva visibles la propuesta, los CTA y datos prácticos; en escritorio el texto y la galería se distribuyen en columnas.

En temporada activa, el hero muestra una cápsula pequeña superpuesta a la galería. Reutiliza el diccionario de campañas con ventanas de fechas (`src/lib/seasonal-content.ts`): por ejemplo, «Temporada de encuentros · Navidad / La mesa se llena de historias». No agrega una franja permanente ni desplaza el contenido del hero.

En la carta, el alta al Club y el acceso de miembros se distinguen con acciones claras: la consulta pública por teléfono se elimina; quienes ya tienen ficha ingresan con Google y el servidor sólo la vincula tras comprobar proveedor y correo verificado, con coincidencia única dentro de esa sucursal. El email es obligatorio al registrarse en todos los Clubes para que luego coincida con la cuenta Google; teléfono sigue siendo dato operativo, no llave de consulta. Newsletter e invitaciones continúan separadas, desmarcadas y opcionales. El alta conserva `supabase.rpc("pos_cliente_registro_publico", ...)`; el cambio de vínculo se define en una migración pendiente.

La ruta de BDM mantiene metadata local para búsquedas como «restaurante bailable Los Ángeles», «bar bailable Los Ángeles» y «abierto cerca de mí», junto con canonical/OG y datos estructurados del local. Se conservan la ruta de carta `/carta/$sucursal`, agenda y solicitud de reserva, teléfono `+56 9 9413 6698`, Instagram `@bdmlounge`, Av. Alemania 258, CTA de indicaciones e iframe de Google Maps (`loading="lazy"`, URL original). No se añadieron horarios ni afirmaciones promocionales no verificadas; el horario mostrado invita a confirmar la programación del día.

Los enlaces muestran foco visible y se respeta `prefers-reduced-motion`. Los activos de marca y productos son archivos existentes en `public/assets/bdm-lounge/`; no se incorporaron fotos externas ni imágenes generadas. Sus fuentes y límites de reutilización están en `.impeccable/asset-research.md`.

## Hoja de ruta del club

El registro básico y la consulta de sellos/recompensas del miembro requieren acceso Google al correo verificado. Este cambio no añade perfil editable, historial de pedidos, niveles, cupones ni un motor nuevo de puntos conectado al POS. Esas funciones requieren definir eventos de compra, reglas de acumulación y permisos antes de anunciarlas como disponibles.

El correo no permite detectar por sí solo visitas a otros bares. No se añadieron píxeles de Google Ads/Meta, exportaciones de audiencias ni geolocalización. Cualquier activación publicitaria o seguimiento debe plantearse después con consentimiento explícito, finalidad clara y forma de baja, separado del registro básico al club.

## Validación

El cambio de Club reemplaza la antigua acción «Consultar mi tarjeta» por el acceso a `/cliente?sucursal=…` con Google en la carta y la landing; el email queda obligatorio en registros de todos los locales. Pendiente repetir capturas móviles/escritorio y validar el portal contra Supabase después de aplicar la migración corregida y configurar Google OAuth. Las notas históricas de validación visual/de despliegue que siguen abajo corresponden a la versión anterior del Club.

Tras eliminar una dependencia opcional que añadía un asset WASM por encima del límite de Workers, pasaron TypeScript, Vite build, 42 archivos de Vitest (251 pruebas), seis guardas de QA, escaneo de secretos y `wrangler deploy --dry-run` (bundle ~7 MiB). ESLint pasa en el componente editado; el lint global aún reporta errores de formato en otros archivos no modificados. Cloudflare desplegó el commit `cd1eeb2` (build `9162ac94-2ddb-4d6a-bbf2-034a005e5d8e`); la versión activa sirve el 100% del tráfico y la URL `https://beenja74-cloud-bj-resto.beenja74.workers.dev/` responde HTTP 200. `bjresto.com` permanece sin asociar hasta configurar el secreto `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_URL` de RESTO-SAAS en el Worker.
