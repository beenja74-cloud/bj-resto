# Privacidad y gestión de clientes

## Alcance

Esta implementación separa la operación de clientes por sucursal, registra finalidades de tratamiento de forma independiente y entrega al equipo SaaS métricas agregadas. El diseño busca alinear el producto con la Ley 21.719 de Chile y con controles equivalentes a los derechos ARCO usados en otros países de Latinoamérica. **No constituye asesoría legal ni reemplaza una política de privacidad revisada por el responsable legal de cada negocio.**

La Ley 21.719 fue publicada en Chile el 13 de diciembre de 2024 y entra en vigencia el 1 de diciembre de 2026. La guía oficial recomienda informar las categorías de datos, finalidades, destinatarios, base de legitimidad, seguridad, derechos, conservación y retiro del consentimiento.[1]

## Finalidades y consentimiento

El registro en caja presenta dos finalidades independientes. La fidelización permite guardar los datos mínimos necesarios para asociar compras, sellos y premios. La participación en concursos o sorteos es opcional y requiere una aceptación separada. Cuando se acepta esa finalidad, el aviso informa que el nombre se utilizará y conservará durante la vigencia del sorteo o concurso.

No se debe registrar a una persona que no acepte ninguna finalidad. La negativa no impide cobrar la compra. El consentimiento se almacena con fecha y versión del aviso. Un consentimiento otorgado para fidelización no se interpreta como consentimiento para concursos.

| Tratamiento       | Datos mínimos                                                    | Base operativa                                                 | Retiro o solicitud                                                    |
| ----------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| Fidelización      | Teléfono, nombre opcional, correo opcional y visitas asociadas   | Consentimiento informado y ejecución del programa solicitado   | Desactivar la finalidad y solicitar supresión, acceso o rectificación |
| Concurso o sorteo | Nombre y datos de contacto que el reglamento del concurso defina | Consentimiento separado                                        | Oposición o supresión cuando no exista una obligación de conservación |
| Métricas SaaS     | Conteos por sucursal y sumas operativas                          | Interés de gestión del servicio, sin identificación individual | No se exporta PII al panel SaaS                                       |

## Derechos y atención

El módulo permite registrar solicitudes de acceso, rectificación, supresión, oposición y portabilidad. El restaurante debe verificar razonablemente la identidad del solicitante, revisar obligaciones de conservación contable o tributaria y dejar constancia de la respuesta. La supresión de la ficha de fidelización no debe destruir registros que otra ley obligue a conservar; en esos casos se debe restringir la finalidad o anonimizar cuando sea técnicamente posible.

La interfaz muestra estos derechos al personal antes de guardar datos y ofrece un botón para registrar la solicitud. El negocio todavía debe definir el correo, responsable, plazos, política de conservación, procedimiento de verificación de identidad y texto contractual para cada país donde opere.

## Aislamiento y minimización

Cada cliente se identifica por teléfono dentro de su `sucursal_id`. El índice de unicidad es compuesto por sucursal y teléfono. Las consultas y funciones operativas aplican la sucursal activa, y las políticas RLS agregan la restricción de pertenencia al local. Por ello, el mismo número puede existir en dos sucursales sin que una sucursal vea el registro de la otra.

El panel del equipo SaaS no lista nombres, teléfonos, correos, cumpleaños ni consumos individuales. Sólo muestra conteos de clientes, clientes con fidelización aceptada, participantes de concursos, visitas, gasto agregado y solicitudes pendientes por sucursal. Esta vista no debe convertirse en una exportación de datos personales.

## Controles de ciberseguridad recomendados

La base de datos debe aplicar la migración antes de activar el flujo en producción. El equipo debe mantener RLS activa, limitar los roles que pueden buscar clientes, usar HTTPS, proteger las credenciales, revisar logs de acceso, aplicar copias de seguridad cifradas y definir un periodo de conservación. Los datos de prueba deben ser ficticios. Las solicitudes de privacidad deben revisarse periódicamente y no deben resolverse automáticamente sin verificación.

## Referencias

[1]: https://wikiguias.digital.gob.cl/datos-personales/guia-practica-implementacion-nueva-ley-datos-personales "Guía oficial chilena para implementar la nueva Ley de Protección de Datos Personales"
[2]: https://www.pjenl.gob.mx/DatosPersonales/Derechos-ARCO/ "Derechos ARCO: acceso, rectificación, cancelación y oposición"
[3]: https://www.leychile.cl/leychile/Navegar/imprimir?idNorma=1209272&idParte=10527468&idVersion=2026-12-01 "Ley 21.719, Biblioteca del Congreso Nacional de Chile"
