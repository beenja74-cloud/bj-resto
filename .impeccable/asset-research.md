# Consulta de activos externos — landing BDM

- El resultado de búsqueda encontró el perfil oficial `https://www.instagram.com/bdmlounge/` y una publicación de la misma cuenta: `https://www.instagram.com/p/DhEM7saHy6O/`.
- La extracción de la publicación respondió, pero Instagram mostró aviso de contenido restringido por edad/configuración y no expuso la imagen ni el contenido visual (`fetch` consultado el 19-12-2026). No se descargó ni reutilizó ninguna imagen del perfil.
- Los resultados iniciales de imágenes eran de restaurantes de Los Ángeles, Estados Unidos, y no se seleccionaron.
- La búsqueda tipográfica mostró la ficha pública de Cormorant Garamond (`https://fonts.google.com/specimen/Cormorant+Garamond`), pero no se incorporó esa fuente. Se reutilizó el stack editorial de la carta BDM que ya existe en el repositorio (`src/styles.css`, reglas `.carta-bdm`).
- Activos raster utilizados por la landing: fotos de productos y portada ya incluidas en `public/assets/bdm-lounge/`; son recursos preexistentes del proyecto. No se usó la captura comp como raster de la página ni se generaron fotos que pudieran parecer del interior real.
- El CTA y el mapa conservan la búsqueda pública de Google Maps `https://www.google.com/maps/search/?api=1&query=BDM+Lounge%2C+Av.+Alemania+258%2C+Los+Angeles%2C+Chile`; el iframe actual conserva `https://www.google.com/maps?q=BDM+Lounge,+Av.+Alemania+258,+Los+Angeles,+Chile&output=embed`. Se mantienen como destinos de la experiencia, no como activos visuales.
