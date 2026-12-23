import {
  BarChart3,
  Gauge,
  LockKeyhole,
  MonitorSmartphone,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";

export const featureCards = [
  {
    icon: MonitorSmartphone,
    eyebrow: "Experiencia",
    title: "Tu carta vende antes de que llegue el garzón",
    text: "QR, fotos, disponibilidad, promociones, eventos y marca del local conectados con la operación real.",
    info: "El cliente llega a una experiencia propia del restaurante y el equipo recibe una señal útil para operar.",
    tone: "bg-butter/25",
  },
  {
    icon: Gauge,
    eyebrow: "Operación",
    title: "Cada pedido llega donde tiene que llegar",
    text: "Mesas, cocina, caja y equipo trabajando sobre el mismo contexto de sucursal.",
    info: "Menos mensajes cruzados: cada pedido conserva su mesa, estado y destino desde que nace hasta que se cobra.",
    tone: "bg-lime/20",
  },
  {
    icon: LockKeyhole,
    eyebrow: "Control",
    title: "Crece sin mezclar negocios ni permisos",
    text: "Roles, auditoría, fidelización y aislamiento por sucursal desde el primer día.",
    info: "Puedes crecer con varias sucursales sin perder permisos, trazabilidad ni la separación de sus datos.",
    tone: "bg-sky/20",
  },
];

export const differentiators = [
  "Una operación completa, no un collage de aplicaciones",
  "La marca del restaurante vive dentro del producto",
  "Reservas para empresas, cumpleaños y celebraciones",
  "Tarjeta de beneficios para clientes frecuentes",
  "Cada sucursal conserva su contexto, reglas y datos",
  "El encargado entiende qué está pasando sin perseguir planillas",
];

export const faqItems = [
  {
    question: "¿Qué es BJresto y para quién está pensado?",
    answer:
      "BJresto es un sistema de gestión gastronómica para dueños, administradores y equipos de restaurantes, cafés, bares y negocios con atención en salón. Reúne la venta y la operación diaria en un solo lugar para que no tengas que perseguir planillas, mensajes ni aplicaciones desconectadas.",
  },
  {
    question: "¿Cómo funciona BJresto durante un turno?",
    answer:
      "El cliente ve una carta QR con la identidad del local y la disponibilidad real. El garzón toma el pedido desde la mesa, la comanda llega a cocina o barra, el encargado monitorea el turno y caja registra pagos, propinas y cierre. La información conserva la sucursal y el contexto del pedido en cada paso.",
  },
  {
    question: "¿Qué vistas y funciones incluye el sistema?",
    answer:
      "Incluye resumen operativo, mapa de mesas, toma de pedidos, cocina y comandas, caja y pagos, carta QR pública, administración de menú, inventario, proveedores, finanzas y rentabilidad, equipo y permisos, premios y descuentos, registros de uso, personalización de marca, autoservicio y soporte para operación offline.",
  },
  {
    question: "¿Puedo gestionar reservas para empresas, cumpleaños y celebraciones?",
    answer:
      "Sí. Puedes publicar eventos, promociones y novedades en la landing tipo blog de cada restaurante o sucursal, y recibir solicitudes de reserva para reuniones de empresa, cumpleaños, cenas grupales, celebraciones y experiencias especiales.",
  },
  {
    question: "¿Tiene tarjeta de beneficios o fidelización de clientes?",
    answer:
      "Sí. BJresto incluye premios, descuentos y beneficios para clientes frecuentes, para que puedas comunicar una tarjeta de beneficios, reconocer visitas y crear campañas de fidelización alineadas con tu marca.",
  },
  {
    question: "¿Puedo administrar varias sucursales sin mezclar la información?",
    answer:
      "Sí. Cada sucursal mantiene sus propios datos, mesas, carta, equipo, reglas y resultados. Los roles y permisos ayudan a que cada persona vea y haga sólo lo que corresponde, mientras el administrador puede comparar la operación con contexto.",
  },
  {
    question: "¿La carta digital reemplaza mi menú impreso?",
    answer:
      "La carta QR es una capa adicional y actualizable: puedes mostrar categorías, fotos, precios, disponibilidad, marca y promociones sin reimprimir cada cambio. El menú se conecta con la operación para evitar ofrecer productos que ya no están disponibles.",
  },
  {
    question: "¿Cómo ayuda a cocina, barra y garzones?",
    answer:
      "Cada pedido se dirige al flujo que corresponde y conserva sus notas y contexto. Cocina y barra trabajan con comandas claras, los garzones pueden revisar el estado y el encargado identifica atascos, pedidos por cobrar o mesas que requieren atención.",
  },
  {
    question: "¿Qué puedo controlar en caja y finanzas?",
    answer:
      "Puedes registrar pagos mixtos, propinas, movimientos y cierres de caja, además de revisar ventas netas, IVA, costos, gastos, comisiones, margen por producto y utilidad real. Así la conversación deja de ser sólo cuánto vendiste y pasa a ser cuánto te quedó.",
  },
  {
    question: "¿Sirve para un café o un bar, aunque no tenga mesas tradicionales?",
    answer:
      "Sí. El flujo se adapta a atención en barra, mesas, terraza, retiro y autoservicio. Puedes organizar estaciones, productos, disponibilidad y roles según cómo trabaja tu negocio, sin obligarte a operar como un restaurante grande.",
  },
  {
    question: "¿Qué pasa si se corta internet?",
    answer:
      "BJresto incorpora una experiencia preparada para continuar la operación en el dispositivo cuando la conectividad es intermitente, con cola offline y sincronización posterior según la función. La disponibilidad exacta depende de la configuración y del dispositivo del local.",
  },
  {
    question: "¿Puedo personalizar la marca y la carta de cada local?",
    answer:
      "Sí. Puedes trabajar con logo, portada, colores, tipografías, categorías, fotos, precios y disponibilidad, además de una landing tipo blog para cada restaurante o sucursal. Allí puedes publicar eventos, promociones, novedades, horarios y recibir solicitudes de reserva con la identidad de tu marca.",
  },
  {
    question: "¿Cómo empiezo y cuánto demora la implementación?",
    answer:
      "Solicitas una demo, compartes la información básica de tu negocio y se prepara una configuración inicial para probarla en un turno real. La propuesta contempla una demo de 7 días, configuración incluida y acompañamiento para evaluar el impacto antes de escalar.",
  },
];

export const differentiatorCards = [
  {
    icon: Store,
    label: "Contexto por sucursal",
    description: "La carta, los pedidos y los cierres mantienen el contexto del local.",
    info: "El equipo trabaja con la sucursal correcta y evita mezclar operación entre locales.",
  },
  {
    icon: Users,
    label: "Roles por responsabilidad",
    description:
      "Cada integrante trabaja con las vistas que corresponden a su rol durante el turno.",
    info: "Cada persona ve lo necesario para actuar, sin abrir permisos que no corresponden.",
  },
  {
    icon: ShieldCheck,
    label: "Datos aislados",
    description:
      "La información de cada sucursal permanece separada para evitar cruces entre locales.",
    info: "La separación de datos protege el contexto de cada negocio y facilita una administración ordenada.",
  },
  {
    icon: BarChart3,
    label: "Decisiones con señales",
    description:
      "El encargado consulta el estado de mesas, pedidos y caja desde la misma operación.",
    info: "Las señales importantes aparecen juntas para decidir antes de que el problema crezca.",
  },
];
