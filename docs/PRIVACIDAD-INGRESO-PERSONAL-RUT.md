# Privacidad del ingreso de personal mediante RUT

## Finalidad y funcionamiento

El RUT se usa exclusivamente para localizar los locales a los que está asignada una persona y orientar su ingreso al local correcto. **No autentica ni abre una sesión por sí solo**: después de la localización, el personal debe ingresar su PIN personal de 6 a 8 dígitos.

La función de localización devuelve únicamente el slug y nombre del local activo asignado al RUT. Si existen varios, el usuario selecciona uno antes de ingresar el PIN. No devuelve nombre, rol, permisos, PIN ni el RUT almacenado.

## Minimización y seguridad técnica

- El RUT se normaliza y se valida con dígito verificador tanto en navegador como en PostgreSQL.
- La base no guarda RUT legible: guarda un HMAC-SHA-256 con una clave exclusiva generada en Supabase Vault.
- La tabla de identidad privada no es accesible directamente desde `anon` ni `authenticated`; sólo la usan funciones `SECURITY DEFINER` revisadas.
- El listado de administración sólo muestra `con RUT` / `falta RUT`, nunca muestra el valor.
- La localización y el ingreso tienen límites de intentos y las funciones de login requieren que coincidan RUT, PIN y sucursal. Los intentos fallidos se devuelven como un resultado estructurado para que la escritura de auditoría no se revierta junto con un error SQL.
- Para limitar la fuerza bruta, se registran la IP/equipo y el resultado de consultas de localización; estos eventos no incluyen el RUT y se depuran al superar 30 días.
- No incorporar RUT a analítica, logs de sesión, reportes o fixtures. Los entornos de prueba deben usar identidades ficticias.

## Operación y datos existentes

Los nuevos perfiles requieren un RUT válido al crearse. Para perfiles existentes, un administrador de la sucursal asigna el RUT desde el panel de equipo; antes de asignarlo, ese trabajador no puede iniciar sesión con este flujo. No se migran ni infieren RUT de datos existentes.

Al desplegar, debe aplicarse la migración `20260926000500_staff_rut_branch_login.sql` en staging primero. La migración crea la clave HMAC en Vault una sola vez y no modifica contraseñas, usuarios Auth, PINes existentes ni credenciales del equipo dev. No se debe ejecutar en producción sin la autorización y preparación de despliegue correspondiente.

## Información al personal

El restaurante debe informar a sus trabajadores la finalidad de uso, los accesos autorizados, conservación, derechos de acceso/rectificación/supresión y el canal para ejercerlos; también debe definir la base jurídica aplicable y los plazos de conservación conforme a su política local. Este documento técnico no constituye asesoría legal.
