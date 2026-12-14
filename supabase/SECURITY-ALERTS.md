# Alertas automáticas de seguridad para DevTeam

El módulo se encuentra disponible en la pestaña **Seguridad** de `/equipo` y sólo permite consultar o cambiar estados a cuentas con rol `superadmin` del DevTeam. Las cuentas de dueños, operadores y usuarios POS no pueden leer la tabla ni ejecutar las funciones de administración.

La alerta automática actualmente cubre ráfagas de rechazos de PIN mediante una señal sanitizada del flujo de ingreso. El origen se transforma en un hash efímero; no se almacenan IP, PIN, correo, token ni payload funcional. Cinco o más señales dentro de diez minutos crean o incrementan una alerta crítica. La deduplicación conserva una sola alerta abierta y aumenta su contador de ocurrencias. Las alertas pueden reconocerse, resolverse o descartarse desde DevTeam.

La infraestructura también admite eventos `rls_anomaly`, `unauthorized_access` y `worker_security_error` mediante el emisor interno `security_alert_emit`, con payload limitado a 8 KiB y acceso de escritura reservado a `service_role`. Estos eventos deben ser emitidos por workers o funciones de servidor cuando detecten una anomalía; no se habilitó escritura directa desde el navegador.

Existe una limitación importante: PostgreSQL revierte los INSERT realizados dentro de una función que termina con una excepción. Por eso los rechazos de `staff_login` no se detectan con un trigger directo sobre el registro transaccional; el frontend envía una señal separada, sin datos sensibles, y el servidor aplica el umbral y la deduplicación. Esto evita alterar la semántica de errores del login y no convierte al cliente en fuente confiable de identidad.

La prueba E2E generó cinco rechazos con un PIN QA inválido, verificó una alerta `failed_login_burst` de severidad `critical` con seis ocurrencias acumuladas y la resolvió. No se modificaron cuentas ni credenciales DevTeam. Se validaron TypeScript, build, Vitest y el contrato estático de seguridad.
