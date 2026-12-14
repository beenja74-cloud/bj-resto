# BJresto · impresión y contingencia local

## Qué queda respaldado

Instala la app desde la dirección publicada. En cada equipo, entra con internet y abre las pantallas que usarás en el turno. La copia sin conexión sólo contiene pantallas visitadas y datos previamente guardados. La sesión debe seguir vigente; el primer ingreso y el cambio de local requieren internet. No borres los datos del navegador si hay operaciones pendientes.

Una WiFi sin internet permite imprimir por un puente local, pero no comunica pedidos entre tablets ni actualiza la pantalla de cocina de otro dispositivo. Este puente NO es un servidor de pedidos ni un reemplazo de la base de datos. Los pagos electrónicos y validaciones externas siguen requiriendo conexión. La cola existente conserva operaciones pendientes por local y las reenvía cuando regresa la conexión, sujeto a permisos del servidor.

## Elegir conexión

- **Sistema/navegador:** impresora instalada en el sistema; abre el diálogo de impresión.
- **USB:** Chrome/Edge compatible, conexión física y permiso del usuario. No todas las impresoras exponen una interfaz WebUSB disponible.
- **Bluetooth:** Chrome/Edge compatible con Web Bluetooth y ticketera BLE compatible; Bluetooth clásico no equivale a BLE. iPhone/iPad no ofrecen estos transportes web.
- **Red/WiFi:** impresora ESC/POS TCP y el puente HTTPS ejecutándose en la PC del local. Las impresoras con protocolos propietarios necesitan su controlador o integración del fabricante.

## Preparar el puente en la PC de caja

1. Instalar Python 3.10 o superior y descargar `local-print-bridge.py` desde Impresoras.
2. Asignar IP fija/reserva DHCP a la PC y a cada ticketera. No abrir estos puertos en internet.
3. Obtener un certificado TLS para la IP o nombre local de la PC, confiable en **cada dispositivo**. Una CA local (por ejemplo mkcert, instalada por el responsable del equipo) sirve si se instala su certificado de confianza en todos los dispositivos. No compartir la clave privada de la CA ni desactivar la validación TLS.
4. Crear una clave de vinculación aleatoria de al menos 32 caracteres y establecerla como variable de entorno `BJRESTO_BRIDGE_TOKEN` en la PC. No colocarla en el archivo del puente, en el URL ni en perfiles compartidos.
5. Ejecutar (las IP son ejemplos, reemplázalas por las del local):

```sh
python local-print-bridge.py --cert puente.pem --key puente-key.pem --origin https://bjresto.lovable.app --printer 192.168.1.100:9100 --printer 192.168.1.101:9100
```

Permitir el puerto 9443 en el firewall **sólo para la red privada del local**. El puente acepta exclusivamente los orígenes HTTPS y las IP/puertos indicados. No acepta destinos arbitrarios, comodines ni impresiones sin clave. Mantener la PC encendida durante el turno. Configurar inicio automático según el sistema operativo después de verificar la primera impresión.

## Vincular desde BJresto

En cada dispositivo/local, guardar la clave en “Clave de vinculación de este equipo”. En el perfil Red/IP, usar la dirección `https://192.168.1.50:9443/print` (IP real de la PC), la IP/puerto real de la ticketera y su ancho/codificación. La clave se guarda sólo en el navegador de ese equipo y local, no en la base compartida. El botón Guardar vinculación guarda la clave; sólo una impresión de prueba confirma la conexión. Autorizar acceso a la red local si el navegador lo solicita.

Probar una comanda con internet y otra con WiFi pero sin salida a internet. Confirmar físicamente la salida del papel. Una respuesta aceptada del puente sólo confirma el envío TCP, no que exista papel. No hay reintentos automáticos: ante un tiempo agotado, revisar el papel antes de repetir para evitar duplicados. Si falla el transporte, el diálogo del sistema ofrece una alternativa.

## Verificación pendiente

La app de vista previa no activa el respaldo offline. Debe verificarse en el sitio publicado después de una visita con internet. Para probar compatibilidad física hacen falta las impresoras, la PC de caja y certificados confiables de ese local; el simulador no certifica esos equipos.