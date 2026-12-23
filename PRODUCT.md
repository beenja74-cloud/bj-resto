# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Inferido del recorrido público y sus acciones: personas que evalúan visitar BDM Lounge y necesitan consultar su propuesta, carta, reservas y ubicación. No hay investigación de usuarios independiente confirmada.

## Product Purpose

La ruta pública `/restaurante/$sucursal` presenta información de la sucursal BDM Lounge y facilita consultar la carta, revisar la agenda, solicitar una reserva, llamar y abrir indicaciones. El éxito de este trabajo es cambiar su diseño y composición sin perder esos datos ni esas acciones.

## Positioning

No hay una afirmación de posicionamiento única confirmada más allá del texto que ya usa la landing. No inventar diferenciadores nuevos; preservar la copia comercial existente.

## Operating Context

Landing pública web para personas que exploran BDM Lounge antes de una visita. El contenido visible debe seguir siendo legible y las acciones utilizables en escritorio y móvil.

## Capabilities and Constraints

- La ruta usa los datos públicos de sucursales y conserva el flujo de preview administrativo existente.
- La carta navega a `/carta/$sucursal`; `LocalAgenda` sigue proporcionando agenda y solicitud de reserva.
- Mantener el teléfono `+56 9 9413 6698`, Instagram `@bdmlounge`, Av. Alemania 258 y el enlace/iframe actual de Google Maps.
- Mantener los tres destacados y sus nombres, precios, descripciones e imágenes actuales.
- No cambiar lógica de reservas, datos, rutas, Supabase, backend, autenticación ni funcionalidad administrativa.

## Brand Commitments

- El nombre y los activos de marca existentes de BDM Lounge se conservan.
- La imagen que adjuntó la persona usuaria es la referencia de composición y estilo aprobada para esta landing; no es contenido para renderizar como imagen de página.

## Evidence on Hand

- `src/components/public/SucursalLanding.tsx`: flujo de sucursal, copia, productos destacados, teléfono, Instagram, agenda, CTA e iframe de mapa.
- `public/assets/bdm-lounge/bdm-lounge-cover.webp` y `bdm-lounge-logo.webp`: activos locales de marca. El logo se sirve como WebP y no debe referenciarse con extensión `.png`.
- `public/assets/bdm-lounge/product-*`: fotografía local de productos/bebidas; varias piezas llevan texto integrado.
- No se encontró fotografía local verificada del interior del establecimiento. No presentar una imagen genérica o generada como una foto factual del local.

## Product Principles

- Preservar el contenido, las rutas y las acciones que ya funcionan.
- No inventar precios, horarios, platos, testimonios ni atributos del local.
- Mantener accesibles la carta, las reservas, el contacto y la ubicación desde pantallas pequeñas y grandes.
