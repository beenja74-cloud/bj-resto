# Accesos claros para garzones y jefes de local

## Objetivo

Que cada persona entre a su local y a su pantalla de trabajo sin conocer la estructura de BJresto, sin terminar en la carta de clientes y sin heredar otro restaurante del equipo compartido.

## Lo comprobado

- El personal entra en `/ingreso` con RUT y PIN; si el RUT corresponde a varios locales, puede elegir uno.
- Los jefes entran por `/auth` con correo y contraseña; esa misma página también recibe al equipo de BJresto.
- `/acceso` sirve para activar una credencial entregada, no para el ingreso habitual.
- Actualmente, el marco de las pantallas de trabajo manda a quien no tiene sesión a la carta pública cuando encuentra un local guardado.
- Si no se consigue resolver la lista de locales del jefe, el formulario permite continuar conservando el local anterior. Este comportamiento debe reemplazarse por una espera o un error recuperable, no por una elección supuesta.

## Propuesta

### 1. Una entrada fácil de reconocer

Añadir desde la presentación un acceso **“Entrar a mi local”** que abra una página sencilla con dos opciones:

- **Personal de turno:** RUT y PIN, para garzones, cocina y encargados.
- **Jefe de local:** correo y contraseña, para administrar sus locales.

Conservar los enlaces actuales. Mantener la activación inicial como opción secundaria dentro del acceso del jefe. El equipo de BJresto seguirá llegando a su panel según su cuenta; elegir un botón no concede permisos.

### 2. Un enlace directo para cada local

Desde la administración del local, permitir copiar un enlace o descargar un QR de **ingreso del personal**, distinto del QR de la carta.

- El ingreso muestra claramente el nombre del restaurante antes de pedir las credenciales.
- El enlace orienta hacia ese local, pero no sustituye la comprobación de asignación y PIN.
- Si la persona no pertenece al local del enlace, mostrar un aviso y permitir buscar sus locales sin abrir datos ajenos.
- En el acceso general, entrar directamente si hay un único local asignado; mostrar selección solo si hay varios.

### 3. Llegar a la pantalla correcta

Resolver el destino después de comprobar la sesión y sus permisos:

- Garzón → mapa de mesas.
- Cocina → cocina.
- Encargado → mapa de mesas; caja accesible desde su menú cuando tenga permiso.
- Jefe → resumen del local, si tiene acceso; en caso contrario, su primera sección permitida.

Un jefe con varios locales elige entre los suyos. Si no tiene asignaciones o la consulta falla, mostrar **“Reintentar”** y **“Salir”**, sin usar un local antiguo ni inventar permisos.

### 4. No perderse dentro del turno

- Mostrar **local, nombre de la persona y rol** de forma visible también en celular.
- Ofrecer **“Cambiar local”** únicamente entre asignaciones comprobadas; el personal vuelve a validar su PIN para abrir otro turno.
- Distinguir **“Cambiar persona”** de **“Cerrar sesión”**. Ambas acciones terminan la sesión actual, sin cerrar la caja ni finalizar el día del restaurante.
- Si caduca la sesión o se abre una pantalla de trabajo sin entrar, llevar al acceso correspondiente, conservando el local y el destino permitido, nunca a la carta de clientes.
- Mantener las páginas públicas y el panel general fuera del contexto del turno.

### 5. Cambiar de local sin cruzar información

Antes de mostrar otra sucursal, detener las suscripciones del turno anterior y limpiar únicamente su estado en pantalla. Mantener pedidos pendientes sin conexión asociados a su local y avisar antes de un cambio; no borrarlos ni enviarlos bajo otra sucursal.

No confiar en el local guardado, el enlace o la elección de perfil como autorización. Comprobar la compatibilidad con las funciones existentes antes de permitir el cambio.

## Detalles técnicos

- Conservar TanStack Router, los roles actuales y la base externa; no activar Lovable Cloud ni aplicar migraciones en esta tarea.
- Crear una página de entrada común `/entrar`, reutilizando `/ingreso` y `/auth` para las credenciales, sin duplicar sistemas de inicio de sesión.
- Centralizar la resolución de destino y contexto autorizado para que ingreso, recuperación de sesión y cambio de local sigan las mismas reglas.
- Validar cualquier destino de retorno contra rutas internas y permisos; nunca aceptar redirecciones externas.
- Evitar consultas y redirecciones en bucle: compartir resoluciones en curso y mostrar un estado recuperable cuando fallen.
- Preservar los estilos resueltos antes de mostrar la app y añadir títulos propios a las páginas nuevas.
- Si una función de la base impide validar las asignaciones, mantener ese acceso bloqueado con un aviso claro y documentar el requisito; no ampliar permisos desde la interfaz.

## Verificación

- Pruebas pequeñas de destinos por rol, local ajeno, ausencia de asignaciones y retorno interno permitido.
- Pruebas en navegador en celular y escritorio: enlace directo → ingreso → local y pantalla correctos → cerrar sesión → nuevo usuario.
- Probar un jefe con varios locales, recarga, Atrás, sesión vencida y dos pestañas con locales distintos cuando haya cuentas autorizadas disponibles.
- Confirmar que los QR de clientes siguen abriendo la carta y los QR del personal abren el ingreso.
- No activar días, crear pedidos, cobrar ni cerrar cajas reales durante estas pruebas. Si falta una cuenta para algún perfil, indicar qué recorrido queda sin verificar.

## Resultado esperado

El garzón abre el enlace de su restaurante, ingresa y ve sus mesas; el jefe entra y ve solo sus locales. Ninguno debe pasar por la carta de clientes para encontrar su lugar de trabajo.
