import { SHELL_LINE } from "../../parts/Command";
import {
  AGENTS,
  AG_CLOUD,
  AG_MOBILE,
  AG_REMOTE,
  CHATGPT_LINUX,
  CHATGPT_REMOTE,
  CHATGPT_SSH,
  CLAUDE_LINUX,
  CLAUDE_SSH,
  CLOUD,
  CMUX,
  CMUX_IOS,
  CMUX_LINUX,
  CMUX_SITE,
  CMUX_TUI,
  CODEX_ASKED,
  HAND_OFF,
  HERDR,
  HERDR_MOBILE,
  LIMIT,
  RC,
  RC_LIMITS,
  WAIT,
  WMUX,
} from "../../parts/sources";
import type { LocalizedPages } from "./types";

const CHROME = "https://support.google.com/chrome/answer/1649523";
const RUSTDESK = "https://rustdesk.com/";
const CODEX = "https://learn.chatgpt.com/docs/remote-connections";
const REMOTE_CONTROL = "https://code.claude.com/docs/en/remote-control";

const CTA = { openApp: "Abrir app.veynode.com", installGuide: "Guía paso a paso (Mac / Windows / Linux)" };

export const ES_PAGES: LocalizedPages = {
  "remote-desktop": {
    title: "Controlar el PC o Mac desde el móvil, sin instalar apps · Veynode",
    description:
      "Controla tu PC o Mac a distancia desde el móvil o celular, iPhone o Android: se abre en el navegador, sin instalar apps ni abrir puertos. Con trackpad bajo la pantalla, teclas Esc y Ctrl y cifrado de extremo a extremo.",
    headline: "Controla tu PC o Mac desde el móvil o celular",
    lead: "Abre el escritorio de tu Mac, Windows o Linux en el navegador del móvil o celular y úsalo a distancia, estés donde estés. Veynode pone un trackpad debajo de la pantalla, con Esc, Ctrl y flechas, todo cifrado de extremo a extremo y con Claude Code o Codex al lado. Pruébalo en vivo abajo.",
    hero: "desktop",
    facts: [
      { title: "Sin instalar nada", text: "Ábrelo en Safari o Chrome desde tu móvil o celular y toca tu equipo." },
      { title: "Trackpad y teclas", text: "Tu dedo nunca tapa botones pequeños. Incluye Esc, Ctrl, flechas y zoom." },
      {
        title: "Toma el control al instante",
        text: "Si un agente usa el escritorio, basta tocar el trackpad para que se detenga.",
      },
      {
        title: "Mac, Windows y Linux",
        text: "Sin abrir puertos ni VPN. Cifrado de extremo a extremo y relay autoalojable.",
      },
    ],
    gestures: {
      heading: "Por qué un trackpad funciona mejor en el móvil o celular",
      intro:
        "Veynode muestra la pantalla arriba y el trackpad debajo, así tu dedo nunca oculta lo que quieres pulsar. Debajo están las teclas que faltan en el teléfono: Esc, Ctrl y flechas.",
      items: [
        ["Mover el puntero", "Un dedo en el trackpad; más rápido llega más lejos"],
        ["Clic izquierdo", "Toca directamente la pantalla o el trackpad donde está el puntero"],
        ["Clic derecho", "Toca con dos dedos"],
        ["Desplazarse (scroll)", "Dos dedos o mantén la bola y empuja"],
        ["Arrastrar", "Toca y mueve al mismo tiempo"],
        ["Zoom", "Pellizca la pantalla"],
        ["Cambiar espacio en Mac", "Tres dedos hacia arriba o a los lados"],
      ],
      foot: "Desde otro ordenador es aún más simple: usas tu ratón y teclado normales, también a pantalla completa.",
    },
    comparison: {
      heading: "Comparado con otras opciones de escritorio remoto",
      label: "Veynode frente a Chrome Remote Desktop, RustDesk y VNC",
      names: ["Veynode", "Chrome Remote Desktop", "RustDesk", "VNC / Compartir pantalla"],
      rows: [
        [
          "En el móvil o celular",
          "Web app en el navegador con trackpad debajo, sin tienda de apps",
          ["App móvil con modo trackpad", CHROME],
          ["App móvil", RUSTDESK],
          "Cliente VNC",
        ],
        [
          "Agentes de código junto a la pantalla",
          "Sí: Claude Code, Codex, terminales, Git y localhost",
          "No",
          "No",
          "No",
        ],
        ["Ceder control al instante", "Sí: tocas y el agente se pausa", "No", "No", "No"],
        [
          "Red y relay",
          "Gateway E2E integrado o autoalojado con 1 comando",
          "Relay de Google",
          "Relay público o propio",
          "Requiere VPN como Tailscale",
        ],
        ["Código abierto y telemetría", "AGPL-3.0, cero telemetría", "Propietario", "AGPL-3.0", "Varía"],
      ],
    },
    setup: {
      heading: "Configuración en 3 pasos",
      command: SHELL_LINE,
      steps: [
        "Crea una cuenta gratuita en app.veynode.com y pega el comando de arriba en Mac o Linux (en Windows 11, instálalo desde Microsoft Store).",
        "Solo la primera vez: en Mac activa Accesibilidad y Grabación de pantalla dentro de Veynode → Settings → Computers. En Windows no hace falta nada extra. En Linux usa sesión X11 / Xorg.",
        "Abre app.veynode.com en el navegador de tu móvil o celular, inicia sesión y pulsa sobre tu ordenador.",
      ],
      outro:
        "Veynode no recoge analíticas ni informes de fallos. La imagen, las teclas y los chats viajan cifrados de extremo a extremo y el gateway no puede leerlos.",
    },
    limits: {
      heading: "Límites actuales",
      items: [
        "Tras reiniciar el equipo hay que iniciar sesión localmente una vez (no se muestra la pantalla de login ni FileVault).",
        "En Windows no se muestran los cuadros de confirmación de administrador (UAC).",
        "En Linux aún no funciona Wayland (usa una sesión X11 / Xorg; las terminales y agentes sí funcionan sin escritorio).",
        "No compatible con Mac Intel ni Linux sin glibc (como Alpine). En macOS requiere Apple silicon y macOS 13+.",
        "Para usar el micrófono en Mac o Windows hay que instalar antes un controlador desde Settings.",
      ],
    },
    moreLinks: [
      ["/es/agent-remote-desktop", "Escritorio remoto para agentes de código"],
      ["/es/claude-code-on-phone", "Usar Claude Code desde el móvil o celular"],
      ["/es/mac-mini-server", "Mac mini headless para Claude Code"],
      ["/self-hosting", "Autoalojar el gateway con un comando"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
      ["/privacy", "Privacidad (cero telemetría)"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Por qué hay un trackpad debajo de la pantalla en lugar de tocar siempre la imagen?",
        answer:
          "Los botones y menús de escritorio son demasiado pequeños para un dedo y quedan tapados al tocarlos. Con el trackpad debajo en Veynode, mueves el cursor con precisión viendo toda la pantalla y tienes Esc, Ctrl y flechas justo debajo.",
      },
      {
        asks: "¿Es seguro usarlo desde el navegador?",
        answer:
          "Sí. Todo viaja cifrado de extremo a extremo entre tus dispositivos y el gateway no puede leer el contenido. Solo los equipos de tu cuenta pueden entrar, y puedes autoalojar el gateway con un comando.",
      },
      {
        asks: "¿Hace falta abrir puertos o instalar Tailscale?",
        answer:
          "No. Cada ordenador se conecta hacia fuera a un gateway cifrado, sin IP pública, redirección de puertos ni VPN.",
      },
      {
        asks: "¿Qué pasa si el ordenador está bloqueado o en reposo?",
        answer:
          "Un Mac bloqueado puede desbloquearse desde el móvil o celular. Un PC con Windows también, si lo activas antes en Settings, pero no con la versión de Microsoft Store. Si el equipo entra en reposo no se puede alcanzar; desactiva la suspensión si quieres acceso constante. Mientras trabaja un agente, Veynode evita el reposo por inactividad.",
      },
    ],
    cta: CTA,
  },
  "agent-remote-desktop": {
    title: "Escritorio remoto para agentes de código (Claude Code y Codex) · Veynode",
    description:
      "Cuando Claude Code o Codex se atasca en un login OAuth, 2FA, ventana del sistema o app nativa, Veynode te deja entrar al escritorio desde tu móvil o celular — o dejar que el agente use apps en otro equipo con @.",
    headline: "Escritorio remoto para agentes de código",
    lead: "Cuando Claude Code o Codex encuentra un inicio de sesión OAuth, una ventana del sistema o una app gráfica nativa, Veynode te deja pasar al escritorio desde tu móvil o celular — o nombrar otro equipo con @ y ver al agente trabajar allí en vivo. Pruébalo abajo.",
    hero: "across",
    tryLabel: "Elige una opción o escribe @ en la caja:",
    walls: {
      heading: "Cuándo el chat y SSH no bastan",
      intro: "Leer respuestas en el teléfono es fácil; el problema llega cuando la tarea necesita interfaz gráfica:",
      items: [
        ["Inicios OAuth, 2FA y CAPTCHAs:", "cuando el agente abre el navegador para que te autentiques personalmente."],
        [
          "Diálogos del sistema en macOS y Windows:",
          "permisos o llaveros que bloquean todo hasta que alguien hace clic.",
        ],
        ["Olvidaste activar el acceso remoto:", "el agente quedó abierto en casa sin /remote-control."],
        ["Apps nativas y simuladores:", "un túnel localhost sirve para web, no para apps SwiftUI, Electron o Unity."],
        [
          "Tomar el control durante computer use:",
          "ver qué pulsa el agente y corregirlo en el acto desde el trackpad.",
        ],
      ],
    },
    comparison: {
      heading: "Tres formas de resolver tareas gráficas",
      label: "Veynode frente a Remote Control con Chrome Remote Desktop y SSH con VNC",
      names: ["Veynode", "Remote Control + Chrome Remote Desktop", "SSH + VNC"],
      rows: [
        ["Apps en el teléfono", "1 web app en el navegador", "2 apps separadas", "Cliente SSH + cliente VNC"],
        [
          "Si surge un login o popup",
          "Tocas la alerta y entras al escritorio junto al chat",
          "Cambias de app y buscas la ventana",
          "Abres VPN, VNC y buscas la ventana",
        ],
        [
          "Entrega de control compartida",
          "Sí: tocas la pantalla y el agente espera",
          "No: la app remota no sabe del agente",
          "No",
        ],
        ["Usar apps de otro equipo con @", "Sí: pide permiso antes de actuar", "No", "No"],
        [
          "Si olvidaste abrir sesión remota",
          "Veynode corre siempre en segundo plano",
          "Entras por escritorio remoto primero",
          "Entras por SSH primero",
        ],
        ["Red", "Gateway E2E incluido o autoalojable", "Relays del proveedor", "Requiere VPN como Tailscale"],
      ],
    },
    setup: {
      heading: "Cómo configurarlo",
      steps: [
        "Crea tu cuenta gratuita en app.veynode.com y añade tus ordenadores (sin límite de equipos).",
        "En cada Mac, activa Accesibilidad y Grabación de pantalla en Settings → Computers de Veynode (Windows y Linux X11 no requieren pasos extra).",
        "Abre app.veynode.com desde tu móvil, celular, iPad o portátil: abre la pestaña de escritorio para tomar el control o escribe @ en un chat para usar otro equipo.",
      ],
      outro:
        "Un agente nunca controla otro equipo sin preguntar. Al escribir @ solicita tu permiso y ves su puntero en vivo junto al chat.",
      picture: { shows: "desk", says: "El escritorio junto al chat del agente, listo en tu móvil o celular" },
    },
    limits: {
      heading: "Límites actuales",
      items: [
        "Tras reiniciar el equipo hay que iniciar sesión localmente una vez.",
        "En Windows no se muestran los avisos UAC de administrador.",
        "Linux Wayland no está soportado aún (usa X11 / Xorg).",
        "Requiere Mac con Apple silicon; no soporta Intel.",
      ],
    },
    moreLinks: [
      ["/es/remote-desktop", "Probar el trackpad remoto en vivo"],
      ["/es/mac-mini-server", "Mac mini headless con Claude Code"],
      ["/ios-simulator-remote", "Simulador de iOS remoto en el navegador"],
      ["/es/claude-code-on-phone", "Usar Claude Code desde el móvil o celular"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Cómo completo un login OAuth o passkey estando fuera?",
        answer:
          "Abre la pestaña de escritorio en Veynode desde tu móvil o celular, usa el trackpad para iniciar sesión en el navegador y vuelve al chat para que el agente siga trabajando.",
      },
      {
        asks: "¿Y si olvidé iniciar Claude Code remote-control antes de salir?",
        answer:
          "Veynode se ejecuta como servicio en segundo plano, así que puedes abrir el escritorio, empezar un chat nuevo o continuar una sesión local en cualquier momento.",
      },
      {
        asks: "¿Un agente controla otro ordenador sin avisar?",
        answer:
          "No. Al mencionar otro equipo con @ en el chat, siempre pide permiso antes de usar sus apps y puedes detenerlo cuando quieras.",
      },
      {
        asks: "¿Puedo ver solo el simulador de iOS sin abrir todo el escritorio?",
        answer:
          "Sí. Instala la MCP App de iOS Simulator desde el Marketplace de Veynode para transmitir únicamente el simulador junto al chat.",
      },
    ],
    cta: CTA,
  },
  "claude-code-on-phone": {
    title: "Controlar Claude Code desde el móvil o celular: 3 formas · Veynode",
    description:
      "Cómo usar Claude Code desde el móvil o celular: control remoto oficial, SSH con tmux o Veynode. Qué necesita cada opción, cómo se configura, si admite API key y qué pasa al cerrar la terminal. Para iPhone y Android.",
    headline: "Controla Claude Code desde el móvil o celular",
    lead: "Claude Code sigue funcionando en tu ordenador; desde el teléfono ves cómo va, apruebas acciones y le das instrucciones. Hay tres formas: con un plan de Claude y un solo equipo, el control remoto oficial (Remote Control); si te gusta la terminal, SSH con tmux; y si usas varios equipos, Codex o una API key, o quieres ver localhost y el escritorio, Veynode.",
    disclosure:
      "Hacemos Veynode. Los datos sobre Remote Control y Codex provienen de su documentación oficial (leída en diciembre de 2026).",
    comparison: {
      heading: "Las tres opciones frente a frente",
      label: "Tres formas de usar Claude Code desde un móvil o celular",
      names: ["Veynode", "Remote Control", "SSH y tmux"],
      rows: [
        ["Qué ves", "Chat con páginas localhost, Git, terminales y escritorio", "Solo el chat", "Una terminal"],
        ["Agentes", "Claude Code, Codex, OpenCode y más en una lista", "Solo Claude Code", "Cualquiera de terminal"],
        [
          "Requisitos",
          "Veynode y cuenta gratuita (funciona con API key)",
          ["Plan Pro, Max, Ultra, Team o Enterprise (sin API key)", REMOTE_CONTROL],
          "Servidor SSH, app SSH y red tipo Tailscale",
        ],
        [
          "Al cerrar la terminal",
          "Los agentes continúan",
          ["La sesión queda offline", `${REMOTE_CONTROL}#limitations`],
          "Continúan dentro de tmux",
        ],
        [
          "Notificaciones al esperar",
          "Sí (añadido a la pantalla de inicio)",
          ["Sí", `${REMOTE_CONTROL}#mobile-push-notifications`],
          "No por sí solo",
        ],
        ["Escritorio completo", "Sí (con trackpad)", "No", "No"],
        ["Varios ordenadores", "Todos en una sola lista", "Cada sesión indica su equipo", "Una conexión por equipo"],
      ],
    },
    setup: {
      heading: "Configurar Veynode en 5 pasos",
      command: SHELL_LINE,
      steps: [
        "Crea una cuenta gratuita en app.veynode.com.",
        "En Mac o Linux pega el comando de arriba y ejecuta vn login (en Windows 11 instala Veynode desde Microsoft Store).",
        "En tu móvil o celular abre app.veynode.com, inicia sesión y añádelo a la pantalla de inicio desde Safari o Chrome.",
        "Activa Settings → Notifications para recibir alertas cuando un agente espere tu aprobación.",
        "Pulsa New, elige ordenador, carpeta y Claude Code o Codex, y empieza.",
      ],
      outro:
        "Tu código y sesiones permanecen en tu equipo. Veynode ocupa unos 87 MB en segundo plano (macOS, diciembre 2026) con cifrado de extremo a extremo.",
      picture: { shows: "publish", says: "Aprueba comandos de Claude Code directamente desde el móvil o celular" },
    },
    limits: {
      heading: "Qué tener en cuenta",
      items: [
        "El ordenador debe seguir encendido (Veynode evita el reposo mientras trabaja un agente, pero cerrar la tapa de un portátil lo suspende).",
        "Es una web app (PWA), no una app en App Store ni Google Play.",
        "Para revisar archivos largos sigue siendo más cómoda una pantalla grande; el teléfono brilla en aprobaciones y ajustes rápidos.",
      ],
    },
    moreLinks: [
      ["/es/codex-from-phone", "Codex desde el móvil o celular: 3 formas"],
      ["/es/remote-desktop", "Escritorio remoto con trackpad (demo en vivo)"],
      ["/es/agent-remote-desktop", "Resolver logins y popups de agentes"],
      ["/es/mac-mini-server", "Mac mini headless 24/7 para Claude Code"],
      ["/localhost-on-phone", "5 formas de abrir localhost en el teléfono"],
      ["/happy-coder-alternative", "Veynode vs Happy Coder vs VibeTunnel"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Funciona con API key o solo con suscripción de Claude?",
        answer:
          "Con ambas. Veynode usa el CLI de Claude Code instalado en tu ordenador con el inicio de sesión o API key que ya tengas configurado.",
      },
      {
        asks: "¿También funciona con Codex?",
        answer:
          "Sí. Claude Code, Codex y OpenCode aparecen en la misma lista con las mismas notificaciones y escritorio remoto.",
      },
      {
        asks: "¿Funciona bien en iPad?",
        answer:
          "Sí. Al añadir app.veynode.com desde Safari a la pantalla de inicio, muestra el chat y las pestañas lado a lado y soporta teclados físicos.",
      },
      {
        asks: "¿Puedo continuar una sesión que empecé en la terminal?",
        answer:
          "Sí. Pulsa New → Continue an earlier chat y elige la sesión guardada en tu ordenador (ciérrala primero en la terminal).",
      },
    ],
    cta: CTA,
  },
  "codex-from-phone": {
    title: "Usar Codex desde el móvil o celular: Mac, Windows y Linux · Veynode",
    description:
      "Tres formas de controlar Codex desde el móvil o celular: la app de ChatGPT, SSH con tmux o Veynode. Qué ordenadores admite cada una, también servidores Linux, cómo conectarlas y qué revisar si no conecta.",
    headline: "Controla Codex desde el móvil o celular",
    lead: "Codex sigue funcionando en tu ordenador; desde el teléfono ves cómo va, apruebas acciones y le das instrucciones. Si tienes la app de escritorio de ChatGPT en un Mac o en Windows, lo más sencillo es la app de ChatGPT. Si quieres conectar directamente un servidor Linux, usas solo el CLI de Codex o también Claude Code, elige Veynode. Si te gusta la terminal, SSH con tmux.",
    disclosure:
      "Hacemos Veynode. Los datos sobre la app de ChatGPT vienen de la documentación de OpenAI (leída el 28 de diciembre de 2026).",
    comparison: {
      heading: "Las tres formas, comparadas",
      label: "Tres formas de usar Codex desde el móvil",
      names: ["Veynode", "App de ChatGPT", "SSH + tmux"],
      rows: [
        [
          "Ordenadores",
          "Mac (Apple silicon), Windows 11 y Linux, también sin monitor",
          ["Mac y Windows con la app de escritorio de ChatGPT", CODEX],
          "Cualquiera con acceso SSH",
        ],
        [
          "Qué instalar en el ordenador",
          "Veynode y el CLI de Codex",
          ["La app de escritorio de ChatGPT; no basta el CLI", CODEX],
          "Servidor SSH, tmux y el CLI de Codex",
        ],
        [
          "Qué debe seguir abierto",
          "Solo el ordenador encendido; Veynode va en segundo plano",
          ["El ordenador con conexión y la app de escritorio", CODEX],
          "El ordenador y la sesión de tmux",
        ],
        ["Avisa cuando te necesita", "Sí", ["Sí", CODEX], "No por sí solo"],
        ["Otros agentes", "Claude Code, OpenCode y más en la misma lista", "Solo Codex", "Cualquiera de terminal"],
      ],
    },
    setup: {
      heading: "Conectar Codex con Veynode",
      command: SHELL_LINE,
      steps: [
        "Instala el CLI de Codex en el ordenador e inicia sesión.",
        "Crea una cuenta gratuita en app.veynode.com.",
        "En Mac o Linux, ejecuta el comando de arriba y luego vn login. En Windows 11, instala Veynode desde Microsoft Store e inicia sesión.",
        "Abre app.veynode.com en el móvil o celular, inicia sesión y añádelo a la pantalla de inicio.",
        "Activa los avisos en Settings → Notifications, pulsa New y elige ordenador, carpeta y Codex.",
      ],
      outro:
        "Codex es el que tú instalaste, con su propio inicio de sesión. El código se queda en tu ordenador y la conexión va cifrada de extremo a extremo.",
      picture: { shows: "home", says: "Los chats de Codex y Claude Code de todos tus ordenadores, en una lista" },
    },
    limits: {
      heading: "Límites",
      items: [
        "El ordenador debe estar encendido. Veynode evita el reposo mientras trabaja un agente, pero un portátil cerrado se suspende.",
        "Veynode es una web app: no está en App Store ni en Google Play.",
        "No funciona en Mac con procesador Intel.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-codex-on-server", "Claude Code y Codex en un servidor"],
      ["/es/claude-code-on-phone", "Controlar Claude Code desde el móvil o celular"],
      ["/es/remote-desktop", "Controlar el PC o Mac desde el móvil"],
      ["/es/mac-mini-server", "Controlar un Mac mini a distancia"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Puedo controlar Codex en un servidor Linux desde el móvil?",
        answer:
          "Con Veynode, sí: instala el CLI de Codex y Veynode en el servidor y conéctate directamente desde el teléfono, sin entorno de escritorio. La guía de OpenAI solo menciona como equipos controlables Mac y Windows con la app de escritorio de ChatGPT; un Linux se puede añadir a esa app como host SSH.",
      },
      {
        asks: "¿Qué hago si el móvil no conecta con Codex?",
        answer:
          "Con la app de ChatGPT, comprueba que el ordenador esté despierto y con conexión, que la app de escritorio esté abierta, que «Allow other devices to connect» esté activado y que uses la misma cuenta y espacio de trabajo. Si sigue igual, vuelve a emparejarlos con el código QR.",
      },
      {
        asks: "¿Hace falta abrir puertos o usar una VPN?",
        answer: "Con Veynode, no. Tus dispositivos se conectan por una pasarela cifrada, que también puedes alojar tú.",
      },
      {
        asks: "¿Puedo usar también Claude Code?",
        answer: "Sí. Codex y Claude Code están en la misma lista, con los mismos avisos y aprobaciones.",
      },
    ],
    cta: CTA,
  },
  "mac-mini-server": {
    title: "Controlar un Mac mini desde el iPhone, iPad o PC · Veynode",
    description:
      "Controla a distancia un Mac mini sin monitor desde el navegador del iPhone, iPad, Android o PC, y deja Claude Code y Codex funcionando 24/7. Reposo, permisos de escritorio remoto, adaptador HDMI y tres opciones comparadas.",
    headline: "Controla tu Mac mini a distancia, con Claude Code y Codex",
    lead: "Un Mac mini sin monitor se puede controlar desde el navegador del iPhone, el iPad u otro ordenador: su escritorio, los chats de Claude Code y Codex, las páginas de localhost y el simulador de iOS. Con Veynode no hace falta VPN ni abrir puertos. Aquí comparamos tres opciones y lo configuramos paso a paso.",
    disclosure:
      "Hacemos Veynode. Los datos de Remote Control provienen de la documentación de Anthropic (diciembre de 2026).",
    comparison: {
      heading: "Tres formas de conectar tu Mac mini",
      label: "Tres formas de ejecutar agentes en un Mac mini headless",
      names: ["Veynode", "Tailscale, SSH y tmux", "Remote Control"],
      rows: [
        ["Agentes", "Claude Code, Codex, OpenCode y más", "Cualquier CLI", ["Solo Claude Code", REMOTE_CONTROL]],
        [
          "Qué ves",
          "Chats, terminales, Git, localhost, simulador iOS y escritorio",
          "Una terminal",
          ["Solo el chat", REMOTE_CONTROL],
        ],
        ["Configuración de red", "Ninguna (gateway E2E incluido)", "Tailscale y SSH (Remote Login)", "Ninguna"],
        [
          "Al cerrar tu portátil",
          "Sigue trabajando en el Mac mini",
          "Sigue dentro de tmux",
          ["Sigue mientras la terminal esté abierta", REMOTE_CONTROL],
        ],
        ["Escritorio completo de Mac", "Sí (trackpad en móvil/celular)", "No (añadir VNC)", "No"],
        ["Notificaciones", "Sí", "No por sí solo", ["Sí", `${REMOTE_CONTROL}#mobile-push-notifications`]],
      ],
    },
    setup: {
      heading: "Configura el Mac mini con Veynode",
      command: "sudo pmset -a sleep 0 displaysleep 10",
      steps: [
        "Evita que el Mac mini duerma desde Ajustes del Sistema → Energía o con el comando pmset de arriba.",
        "Instala Claude Code, Codex CLI y herramientas locales como Xcode.",
        "Instala Veynode con curl -fsSL https://app.veynode.com/install.sh | sh para dejarlo en segundo plano.",
        "Crea una cuenta gratuita en app.veynode.com y ejecuta vn login en el Mac mini.",
        "Si también quieres escritorio remoto, permite Accesibilidad y Grabación de pantalla en Settings → Computers. Luego accede desde cualquier navegador.",
      ],
      outro:
        "Tu código nunca sale del Mac mini y todo el tráfico va cifrado de extremo a extremo. También puedes autoalojar el gateway en un comando.",
      picture: { shows: "desk", says: "Tu Mac mini headless accesible desde cualquier lugar" },
    },
    limits: {
      heading: "Límites a conocer",
      items: [
        "Requiere Mac mini con Apple silicon y macOS 13+ (Intel no soportado).",
        "Tras reiniciar, alguien debe iniciar sesión una vez localmente para habilitar el escritorio y apps gráficas.",
        "Las tareas programadas se ejecutan cuando alguien ya ha iniciado sesión en macOS. Para un script que deba ejecutarse antes, usa launchd.",
      ],
    },
    moreLinks: [
      ["/es/remote-desktop", "Probar el escritorio remoto con trackpad"],
      ["/es/agent-remote-desktop", "Resolver logins y popups de agentes"],
      ["/ios-simulator-remote", "Usar el simulador de iOS desde el navegador"],
      ["/es/claude-code-on-phone", "Usar Claude Code desde el móvil o celular"],
      ["/self-hosting", "Autoalojar el gateway"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Cómo controlo un Mac mini desde el iPhone o el iPad?",
        answer:
          "Instala Veynode en el Mac mini e inicia sesión, permite Accesibilidad y Grabación de pantalla en Settings → Computers, y abre app.veynode.com en el navegador del iPhone o iPad. Elige el Mac mini y verás su escritorio. Tras reiniciar hay que iniciar sesión en macOS una vez.",
      },
      {
        asks: "¿Por qué usar un Mac mini en lugar de mi portátil?",
        answer:
          "Los agentes siguen trabajando al cerrar tu portátil, tus archivos personales quedan separados y macOS permite compilar apps iOS localmente con Xcode.",
      },
      {
        asks: "¿Necesito un adaptador HDMI dummy?",
        answer:
          "No para chats, terminales, Git ni localhost. Si usas escritorio remoto o apps GUI sin monitor, una pantalla virtual o adaptador dummy ayuda a mantener la resolución.",
      },
      {
        asks: "¿Puedo gestionar mi Mac mini y mi portátil juntos?",
        answer:
          "Sí. Ambos aparecen en la misma lista de tu cuenta gratuita y puedes usar @ para que un agente interactúe con el otro equipo.",
      },
      {
        asks: "¿Puedo usar el simulador de iOS del Mac mini desde Windows o iPad?",
        answer: "Sí, mediante la MCP App de iOS Simulator dentro de una pestaña junto al chat.",
      },
    ],
    cta: CTA,
  },
  "claude-code-auto-resume-after-limit": {
    title: "Límite de uso de Claude Code y Codex: continuar solo al reiniciarse",
    description:
      "Claude Code puede continuar solo cuando se reinicia el límite de uso. Cómo activarlo, por qué a veces no continúa, qué pasa con el límite semanal, qué hacer en Codex y cómo activarlo desde el móvil.",
    headline: "Que Claude Code y Codex continúen solos tras el límite de uso",
    lead: "Claude Code ya sabe hacerlo: desde la versión 2.1.234 espera en la terminal abierta y continúa cuando se reinicia el límite. En Codex no encontramos esa opción. En Veynode es un solo interruptor para los dos, también desde el móvil y sin dejar ninguna ventana abierta.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de Claude Code y Codex viene de su documentación oficial (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Qué continúa solo",
      label: "Qué continúa solo después de un límite de uso",
      names: ["Veynode", "Claude Code en la terminal", "Claude Desktop", "Codex CLI"],
      rows: [
        [
          "Continúa solo tras el reinicio",
          "Sí, al activarlo en ese chat",
          ["Sí, por defecto desde la 2.1.234", WAIT],
          ["Sí, con una casilla en el aviso del límite", LIMIT],
          ["No encontramos esa opción; está solicitada", CODEX_ASKED],
        ],
        [
          "Si faltan días (límite semanal)",
          "El mismo interruptor",
          ["Solo si inicias tú la espera", WAIT],
          "La documentación no lo dice",
          "–",
        ],
        [
          "Si cierras la ventana",
          "Sigue esperando en segundo plano",
          ["La espera termina al salir de Claude Code", WAIT],
          "La documentación no lo dice",
          "–",
        ],
        [
          "Si el equipo estaba suspendido",
          "Continúa cuando se reactiva",
          ["Tras unos 30 minutos suspendido, hay que pulsar Enter", WAIT],
          "La documentación no lo dice",
          "–",
        ],
        ["Cuántas veces seguidas", "Tres", ["Tres", WAIT], "La documentación no lo dice", "–"],
        [
          "Activarlo desde el móvil",
          "Sí",
          ["No con Remote Control, solo en la terminal", WAIT],
          "La documentación no lo dice",
          "–",
        ],
      ],
    },
    setup: {
      heading: "Cómo activarlo en Veynode",
      steps: [
        "Instala Veynode en el ordenador donde tienes Claude Code o Codex y empieza un chat.",
        "Cuando el agente llega al límite, una tarjeta del chat indica a qué hora se reinicia. Activa el interruptor de la tarjeta; al principio está desactivado.",
        "Si quieres enviar otra instrucción, escríbela y elige Send later → When the limit resets en el menú +.",
        "Puedes cerrar la página. Veynode espera en segundo plano y la envía a su hora.",
      ],
      outro: "En el móvil aparece la misma tarjeta y funciona igual.",
      picture: { shows: "home", says: "Los chats de Claude Code y Codex de todos tus ordenadores, en una lista" },
    },
    more: [
      {
        heading: "Por qué Claude Code no continúa",
        intro:
          "Comprueba que claude --version indica 2.1.234 o posterior y que «Continue automatically at usage limit» está activado en /config. Si aun así no continúa, suele ser por esto:",
        items: [
          ["Cerraste la terminal.", "La espera no se reanuda con claude --resume. Envía un mensaje para continuar."],
          ["Es una sesión en segundo plano o claude -p.", "Ahí no existe la espera."],
          [
            "Lo usas con Remote Control.",
            "Alguien tiene que ejecutar /rate-limit-options en la terminal de ese ordenador.",
          ],
          [
            "Es el límite semanal.",
            "Si faltan más de 24 horas, ejecuta /rate-limit-options y elige «Wait here, then continue automatically».",
          ],
          ["Espera un permiso.", "Sigue pidiendo permisos como siempre y se detiene hasta que respondas."],
          ["Usas una clave de API.", "Se paga por uso, así que no hay ningún reinicio que esperar."],
        ],
      },
      {
        heading: "En Codex, sin Veynode",
        intro:
          "Mira con /status cuándo se reinicia el límite y ejecuta entonces codex resume --last. También puedes dejar un comando que espere. Este es para Mac: espera tres horas y continúa la última sesión de esta carpeta.",
        command: "caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'",
        items: [
          [
            "Revisa los permisos.",
            "Se ejecuta sin preguntarte nada, con los permisos que codex exec tenga en tu configuración.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "El interruptor solo aparece si el agente indica cuándo se reinicia su límite. No todos lo hacen.",
        "A esa hora el ordenador tiene que estar encendido y activo. Si no, continúa cuando se reactive.",
        "Si el agente pide un permiso de madrugada, espera tu respuesta.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-laptop-closed", "¿Sigue Claude Code con el portátil cerrado?"],
      ["/es/claude-code-on-phone", "Claude Code desde el móvil"],
      ["/es/codex-from-phone", "Codex desde el móvil"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Claude Code continúa solo cuando se reinicia el límite?",
        answer:
          "Sí, desde la versión 2.1.234, en una sesión de terminal abierta con una suscripción de claude.ai. No lo hace en sesiones en segundo plano, con claude -p ni con una clave de API. Si faltan más de 24 horas, inicia la espera con /rate-limit-options.",
      },
      {
        asks: "¿Codex continúa solo cuando se reinicia el límite?",
        answer:
          "A 28 de diciembre de 2026 no encontramos esa opción en la documentación de OpenAI, y la petición en GitHub sigue abierta. Puedes continuar a mano con codex resume o activar el interruptor en Veynode.",
      },
      {
        asks: "¿Sirve para saltarse el límite de uso?",
        answer:
          "No. No da más uso. El agente espera al reinicio y luego gasta el nuevo cupo, también mientras duermes.",
      },
      {
        asks: "¿Cómo lo desactivo en Claude Code?",
        answer:
          "Pulsa Esc con el campo vacío para cancelar una espera. Para desactivarlo del todo, abre /config y desactiva «Continue automatically at usage limit».",
      },
    ],
    cta: CTA,
  },
  "claude-code-laptop-closed": {
    title: "¿Sigue Claude Code con el portátil cerrado? Qué pasa y qué hacer",
    description:
      "Con la tapa cerrada el portátil se suspende, y Claude Code y Codex se detienen. Qué pasa al cerrar la terminal, la tapa o apagar, y tres formas de que sigan trabajando, también 24/7.",
    headline: "¿Sigue Claude Code con el portátil cerrado?",
    lead: "En ese portátil, no. Si no has cambiado los ajustes, al cerrar la tapa se suspende, y Claude Code o Codex se quedan parados hasta que se reactiva. Para cerrarlo y que el trabajo siga, ejecuta el agente en un sitio que no se suspenda: en la nube o en otro ordenador tuyo siempre encendido, al que llegas desde el portátil y el móvil.",
    disclosure:
      "Desarrollamos Veynode, que sirve para la segunda opción. Lo que decimos de los demás viene de su documentación oficial (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Qué pasa según lo que cierres",
      label: "Qué hace el agente al cerrar la terminal, la tapa o apagar",
      names: ["Veynode", "claude en la terminal", "claude --bg", "Claude Code en la nube"],
      rows: [
        ["Cierras la terminal o la página", "Sigue", ["Termina", AGENTS], ["Sigue", AGENTS], ["Sigue", CLOUD]],
        [
          "Cierras el portátil",
          "Se para hasta que se reactiva",
          "Se para hasta que se reactiva",
          ["Se para hasta que se reactiva", AGENTS],
          ["Sigue", CLOUD],
        ],
        ["Apagas el ordenador", "Se detiene; el chat se conserva", "Termina", ["Se detiene", AGENTS], ["Sigue", CLOUD]],
        [
          "Dónde trabaja",
          "En tu ordenador, con sus archivos y programas",
          "En tu ordenador",
          "En tu ordenador",
          ["En servidores de Anthropic, con una copia de GitHub", CLOUD],
        ],
        ["Agentes", "Claude Code, Codex, OpenCode y más", "Claude Code", "Claude Code", "Claude Code"],
      ],
      note: "Codex también tiene nube: según OpenAI, una tarea en la nube puede seguir mientras tu ordenador está suspendido.",
    },
    setup: {
      heading: "En un ordenador siempre encendido, con Veynode",
      command: SHELL_LINE,
      steps: [
        "Elige un ordenador que pueda quedarse encendido: un Mac mini, un PC viejo con Linux o un servidor alquilado. Instala Claude Code o Codex e inicia sesión.",
        "En Mac o Linux, también por SSH, ejecuta el comando de arriba y después vn login. En Windows 11, instala Veynode desde Microsoft Store.",
        "Abre app.veynode.com en el portátil y empieza un chat en ese ordenador.",
        "Cierra el portátil. El agente sigue, y tienes el mismo chat en el móvil.",
      ],
      outro:
        "Mientras un agente trabaja, Veynode evita que ese ordenador se suspenda solo. En Settings → Computers, Prevent sleep también puede ser Always.",
      picture: { shows: "home", says: "Los chats de todos tus ordenadores, también del que queda encendido" },
    },
    more: [
      {
        heading: "Si solo tienes este portátil",
        intro: "Evita que se suspenda. Déjalo en la mesa y no en la mochila, porque se calienta.",
        items: [
          [
            "Con la tapa abierta y enchufado.",
            "Veynode evita la suspensión mientras un agente trabaja. Si solo usas la terminal en un Mac, arranca con caffeinate -i claude.",
          ],
          ["MacBook con la tapa cerrada.", "Conéctalo a la corriente, a una pantalla externa, un teclado y un ratón."],
          [
            "Windows con la tapa cerrada.",
            "En Panel de control → Opciones de energía → Elegir el comportamiento del cierre de la tapa, pon «Con corriente alterna» en «No hacer nada».",
          ],
          [
            "Linux con la tapa cerrada.",
            "Pon HandleLidSwitch=ignore en logind.conf y reinicia. GNOME o KDE pueden tener además su propio ajuste.",
          ],
        ],
      },
      {
        heading: "Tareas a una hora fija",
        intro: "La pregunta es la misma: qué ordenador está activo a esa hora.",
        items: [
          [
            "Claude Desktop:",
            "una tarea local solo se ejecuta con la app abierta y el ordenador activo; una en la nube, también con el ordenador apagado.",
          ],
          ["Codex:", "una tarea que necesita archivos locales requiere el ordenador encendido y la app abierta."],
          [
            "Veynode:",
            "en Scheduled eliges ordenador, carpeta y agente. Lo que se perdió por estar suspendido se ejecuta una vez al volver.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "Veynode no puede mantener activo un portátil cerrado ni despertar un ordenador suspendido.",
        "Si el agente pide un permiso, espera tu respuesta. El móvil puede avisarte.",
        "Tras reiniciar un Mac, alguien tiene que iniciar sesión una vez para que Veynode vuelva a funcionar.",
      ],
    },
    moreLinks: [
      ["/es/mac-mini-server", "Controlar un Mac mini a distancia"],
      ["/es/claude-code-auto-resume-after-limit", "Continuar solo tras el límite de uso"],
      ["/es/claude-code-on-phone", "Claude Code desde el móvil"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Sigue funcionando Claude Code si cierro el portátil?",
        answer:
          "En ese portátil no: al cerrar la tapa se suspende y Claude Code se para hasta que se reactiva. Una sesión en la nube sigue, y también Claude Code en otro ordenador que se queda encendido.",
      },
      {
        asks: "¿Sigue funcionando Codex si cierro el portátil?",
        answer:
          "En local no, por la misma razón. OpenAI dice que una tarea en la nube puede seguir con el ordenador suspendido. La CLI de Codex en un ordenador siempre encendido también sigue.",
      },
      {
        asks: "¿Funciona caffeinate con la tapa cerrada?",
        answer:
          "No. caffeinate -i evita que el Mac se suspenda por inactividad. Al cerrar la tapa se suspende igualmente.",
      },
      {
        asks: "¿Y si solo bloqueo la pantalla?",
        answer: "Sigue, siempre que el ordenador no se suspenda. Bloquear o apagar la pantalla no detiene al agente.",
      },
      {
        asks: "¿Cómo tengo Claude Code funcionando 24/7?",
        answer:
          "En un ordenador siempre encendido, como un Mac mini, un PC viejo con Linux o un servidor alquilado, al que entras desde el portátil o el móvil. Los límites de tu plan no cambian.",
      },
    ],
    cta: CTA,
  },
  "antigravity-from-phone": {
    title: "Usar Google Antigravity desde el móvil, también en España",
    description:
      "Tres formas de controlar Antigravity desde el móvil: la app de Google, que no está disponible en la UE, Remote Control en el navegador y Veynode. Qué necesita cada una y qué mirar si tu ordenador no aparece.",
    headline: "Controlar Google Antigravity desde el móvil",
    lead: "Google tiene una app, Antigravity Mobile, pero no la ofrece en la UE, el Reino Unido ni Suiza. Desde España puedes usar su Remote Control en el navegador del móvil. Elige Veynode si quieres tener Antigravity en la misma lista que Claude Code y Codex, y ver la pantalla completa del ordenador en el móvil.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de Antigravity viene de la documentación de Google (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Las tres formas, comparadas",
      label: "Tres formas de controlar Antigravity desde el móvil",
      names: ["Veynode", "Antigravity Mobile", "Remote Control en el navegador"],
      rows: [
        [
          "Móviles",
          "iPhone y Android, en el navegador",
          ["Android 14 o iOS 26, o posterior", AG_MOBILE],
          ["Cualquiera con navegador", AG_REMOTE],
        ],
        [
          "En la UE, Reino Unido y Suiza",
          "Sí",
          ["La app no se ofrece", AG_MOBILE],
          ["Google indica que la web sí está disponible", AG_MOBILE],
        ],
        [
          "Qué necesita el ordenador",
          "Veynode y la CLI de Antigravity",
          ["La app o la CLI de Antigravity, con Remote Control activado", AG_REMOTE],
          ["Lo mismo", AG_REMOTE],
        ],
        [
          "Qué debe quedar abierto",
          "Nada: Veynode funciona en segundo plano",
          ["La app o la terminal; nada con agy remote-control start", AG_REMOTE],
          ["Lo mismo", AG_REMOTE],
        ],
        [
          "Te avisa cuando te necesita",
          "Sí, si lo añades a la pantalla de inicio",
          ["Sí", AG_REMOTE],
          ["Sí, si lo añades a la pantalla de inicio", AG_REMOTE],
        ],
        [
          "Otros agentes",
          "Claude Code, Codex, OpenCode y más, en la misma lista",
          "Solo Antigravity",
          "Solo Antigravity",
        ],
        ["Agentes en la nube", "No", ["Sí, Remote Agents", AG_CLOUD], ["Sí, Remote Agents", AG_CLOUD]],
        ["Pantalla completa del ordenador", "Sí", "La documentación no lo dice", "La documentación no lo dice"],
      ],
    },
    setup: {
      heading: "Cómo hacerlo con Veynode",
      command: SHELL_LINE,
      steps: [
        "Instala la CLI de Antigravity en el ordenador e inicia sesión con agy login.",
        "Crea una cuenta gratuita en app.veynode.com.",
        "En Mac o Linux, ejecuta el comando de arriba y después vn login. En Windows 11, instala Veynode desde Microsoft Store e inicia sesión.",
        "Abre app.veynode.com en el móvil, inicia sesión y añádelo a la pantalla de inicio.",
        "Pulsa New y elige ordenador, carpeta y Antigravity.",
      ],
      outro:
        "El código se queda en tu ordenador y la comunicación entre tus dispositivos va cifrada de extremo a extremo.",
      picture: { shows: "home", says: "Los agentes de todos tus ordenadores, en una lista" },
    },
    more: [
      {
        heading: "Con Remote Control de Google",
        intro: "No hace falta instalar nada más que Antigravity.",
        items: [
          [
            "En la app de escritorio:",
            "abre Settings → Environments y activa Enable Remote Control. Con Antigravity Mobile, escanea el código QR.",
          ],
          [
            "Sin la app móvil:",
            "abre el panel de Remote Control de Google en el navegador del móvil, con la misma cuenta de Google.",
          ],
          [
            "Solo con la CLI:",
            "escribe /remote-control en una sesión. Para conectarte sin ninguna terminal abierta, ejecuta una vez agy remote-control start.",
          ],
        ],
      },
      {
        heading: "Si tu ordenador no aparece",
        intro: "Según Google, comprueba esto:",
        items: [
          ["Ajuste.", "Enable Remote Control está activado en el ordenador."],
          ["Red y suspensión.", "El ordenador tiene conexión y no está suspendido."],
          ["Cuenta.", "El móvil y el ordenador usan la misma cuenta de Google."],
          [
            "Terminal.",
            "La conexión de /remote-control se corta al cerrar la terminal; la de agy remote-control start se mantiene.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "Veynode usa la CLI de Antigravity, no su app ni su editor. Tampoco incluye los Remote Agents de la nube de Google.",
        "El ordenador tiene que estar encendido y activo; un portátil cerrado se suspende.",
        "Veynode es una app web y no está en App Store ni en Google Play.",
        "No funciona en Mac con procesador Intel.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-on-phone", "Claude Code desde el móvil"],
      ["/es/codex-from-phone", "Codex desde el móvil"],
      ["/es/remote-desktop", "Controlar el PC desde el móvil"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Hay una app de Antigravity para el móvil?",
        answer:
          "Sí, Antigravity Mobile, desde diciembre de 2026, para Android 14 o iOS 26 en adelante. Google no la ofrece en el Espacio Económico Europeo, el Reino Unido ni Suiza.",
      },
      {
        asks: "¿Cómo uso Antigravity desde el móvil en España?",
        answer:
          "En el navegador: activa Remote Control en el ordenador y abre el panel de Google en el móvil, o usa la CLI de Antigravity en Veynode. Ninguna de las dos necesita una app de la tienda.",
      },
      {
        asks: "¿Puedo controlar Antigravity en un servidor Linux?",
        answer:
          "Sí. Google ofrece agy remote-control start, que en Linux arranca con el sistema. Con Veynode, instala la CLI de Antigravity y Veynode en el servidor. No hace falta escritorio en ninguno de los dos casos.",
      },
      {
        asks: "¿Veynode usa mi plan de Google?",
        answer:
          "Sí. Ejecuta la CLI de Antigravity que ya tienes instalada, con su sesión. Los límites de tu plan no cambian.",
      },
    ],
    cta: CTA,
  },
  "claude-code-linux-app": {
    title: "Claude Code y Codex en Linux: apps para Ubuntu, Fedora y Arch",
    description:
      "¿Hay app de escritorio de Claude Code o Codex para Linux? Qué distribuciones admiten Claude Desktop, la app de ChatGPT y Veynode, qué falta en Linux y cómo usarlos en un servidor sin pantalla.",
    headline: "Claude Code y Codex en Linux, con interfaz gráfica",
    lead: "Los dos tienen ya app oficial para Linux. Para Claude en Ubuntu o Debian, usa Claude Desktop, en beta. Para Codex en Ubuntu, Debian, Fedora o Arch, la app de ChatGPT, en versión preliminar. Elige Veynode para Claude Code en Fedora o Arch, para tener los dos agentes en un sitio o para un servidor sin pantalla.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de Claude Desktop y ChatGPT viene de su documentación oficial (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Las tres apps, comparadas",
      label: "Tres apps para agentes de programación en Linux",
      names: ["Veynode", "Claude Desktop", "ChatGPT"],
      rows: [
        [
          "Distribuciones",
          "Las que usan glibc, como Ubuntu, Debian, Fedora y Arch",
          ["Ubuntu 22.04 y Debian 12 o posterior; ni Fedora ni Arch", CLAUDE_LINUX],
          ["Ubuntu 24.04 y 26.04, Debian 13, Fedora 43 y 44, Arch", CHATGPT_LINUX],
        ],
        ["Agentes", "Claude Code, Codex, OpenCode, Antigravity y más", "Claude Code", "Codex"],
        [
          "Qué es",
          "Una página en el navegador o una ventana propia",
          ["App de escritorio, en beta", CLAUDE_LINUX],
          ["App de escritorio, versión preliminar", CHATGPT_LINUX],
        ],
        [
          "Servidor sin pantalla",
          "Se instala en él y se abre desde cualquier sitio",
          ["Por SSH, desde la app de otro ordenador", CLAUDE_SSH],
          ["Por SSH, desde la app de otro ordenador", CHATGPT_REMOTE],
        ],
        [
          "Los agentes usan otras apps en pantalla",
          "Sí, con X11",
          ["Todavía no en Linux", CLAUDE_LINUX],
          ["Todavía no en Linux", CHATGPT_LINUX],
        ],
        [
          "Desde el móvil",
          "Sí",
          ["Claude Code, con Remote Control", REMOTE_CONTROL],
          ["La guía de OpenAI habla de Mac y Windows", CHATGPT_REMOTE],
        ],
      ],
    },
    setup: {
      heading: "Instalar Veynode en Linux",
      command: SHELL_LINE,
      steps: [
        "Instala la CLI de Claude Code o de Codex e inicia sesión.",
        "Ejecuta el comando de arriba. Es el mismo en todas las distribuciones, para x64 y arm64.",
        "Abre la dirección que muestra. Para una ventana propia, ejecuta vn desktop.",
        "Pulsa New y elige la carpeta y el agente.",
        "Para entrar desde otros dispositivos, crea una cuenta gratuita en app.veynode.com y ejecuta vn login.",
      ],
      outro:
        "En un solo ordenador no necesitas cuenta. Junto a cada chat tienes Git, terminales, archivos y las páginas web que crea el agente.",
      picture: { shows: "desk", says: "El escritorio completo de un ordenador, en el móvil" },
    },
    more: [
      {
        heading: "Qué elegir según tu distribución",
        intro: "",
        items: [
          ["Ubuntu y Debian.", "Las tres, con una versión reciente."],
          ["Linux Mint.", "No está en las listas oficiales, pero se basa en Ubuntu."],
          ["Fedora.", "La app de ChatGPT para Codex. Para Claude Code, la CLI o Veynode."],
          ["Arch y CachyOS.", "La app de ChatGPT admite Arch. Para Claude Code, la CLI o Veynode."],
          ["Alpine.", "Ninguna de las tres: Veynode necesita glibc y Alpine usa musl."],
        ],
      },
      {
        heading: "En un servidor sin pantalla",
        intro: "Todo se hace por SSH.",
        items: [
          [
            "Instalación.",
            "Ejecuta el mismo comando y después vn login. Abre en cualquier dispositivo la página que indica para añadir el servidor a tu cuenta.",
          ],
          ["Uso.", "Empieza chats desde el portátil o el móvil. Siguen aunque te desconectes."],
          [
            "Tras cerrar la sesión.",
            "Si Veynode avisa de que se detendrá al salir, ejecuta una vez el comando loginctl que muestra.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "Ver la pantalla completa desde otro dispositivo requiere X11. Las versiones nuevas de GNOME, como en Fedora 43 y Ubuntu 26.04, ya no tienen esa sesión.",
        "En Ubuntu 24.04 o posterior, el navegador que trae Veynode puede necesitar un permiso una vez. Veynode muestra el comando.",
        "No funciona en distribuciones sin glibc.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-on-phone", "Claude Code desde el móvil"],
      ["/es/codex-from-phone", "Codex desde el móvil"],
      ["/es/claude-code-laptop-closed", "¿Sigue Claude Code con el portátil cerrado?"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Hay Claude Desktop para Linux?",
        answer:
          "Sí, en beta, para Ubuntu 22.04 o posterior y Debian 12 o posterior, con Claude Code incluido. Para Fedora, Arch y otras, Anthropic remite a la CLI.",
      },
      {
        asks: "¿Hay app de Codex para Linux?",
        answer:
          "Sí. Codex está en la app de escritorio de ChatGPT, en versión preliminar para Ubuntu 24.04 y 26.04, Debian 13, Fedora 43 y 44, y Arch.",
      },
      {
        asks: "¿Puedo instalar Claude Desktop en Fedora o Arch?",
        answer:
          "A 28 de diciembre de 2026, Anthropic solo admite distribuciones basadas en Debian; los demás paquetes son de terceros. También puedes usar la CLI de Claude Code, sola o en Veynode.",
      },
      {
        asks: "¿Funciona con Wayland?",
        answer:
          "Los chats, las terminales, Git y las páginas web de Veynode, sí. Ver y usar la pantalla completa desde otro dispositivo requiere X11.",
      },
    ],
    cta: CTA,
  },
  "claude-code-codex-on-server": {
    title: "Claude Code y Codex en un servidor: SSH, VPS y desde el móvil",
    description:
      "Usa Claude Code y Codex en un VPS o en tu servidor, desde el portátil o el móvil. Comparamos tmux, Remote Control, la app de ChatGPT y Veynode, con soluciones para SSH, imágenes que no se pegan y Codex que no conecta.",
    headline: "Claude Code y Codex en un servidor, desde el portátil o el móvil",
    lead: "Si te gusta la terminal, bastan SSH y tmux. Solo para Claude Code, Remote Control de Anthropic también funciona en un servidor. Para Codex, la app móvil de OpenAI necesita un Mac o un PC con Windows en medio. Veynode se instala en el propio servidor, con los dos agentes, y se abre en cualquier navegador.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de los demás viene de la documentación de Anthropic y OpenAI (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Las cuatro formas, comparadas",
      label: "Cuatro formas de usar agentes de programación en un servidor",
      names: ["Veynode", "SSH y tmux", "Lo propio de Claude Code", "App de ChatGPT por SSH"],
      rows: [
        [
          "Agentes",
          "Claude Code, Codex, OpenCode y más, en una lista",
          "Cualquiera que funcione en una terminal",
          "Claude Code",
          "Codex",
        ],
        [
          "Desde el móvil",
          "Sí, en el navegador",
          "Con una app de SSH, en la terminal",
          ["Sí, con Remote Control", RC],
          ["Solo a través de un Mac o PC con Windows con la app de ChatGPT abierta", CHATGPT_REMOTE],
        ],
        [
          "Al desconectarte",
          "Sigue",
          "Sigue, dentro de tmux",
          ["Sigue; inicia Remote Control dentro de tmux", RC_LIMITS],
          "La guía no lo dice",
        ],
        [
          "Puertos y VPN",
          "No hay que abrir nada",
          "El servidor debe ser accesible por SSH",
          ["Nada para Remote Control; SSH para Claude Desktop", RC],
          ["El servidor debe ser accesible por SSH", CHATGPT_SSH],
        ],
        [
          "Pegar una imagen",
          "Sí, en el mensaje",
          "Suele fallar: el servidor no tiene tu portapapeles",
          "Sí, en la app de Claude",
          "La guía no lo dice",
        ],
      ],
    },
    setup: {
      heading: "Cómo hacerlo con Veynode",
      command: SHELL_LINE,
      steps: [
        "En el servidor, instala la CLI de Claude Code o de Codex e inicia sesión. Para Codex sin navegador, usa codex login --device-auth.",
        "Aún por SSH, ejecuta el comando de arriba.",
        "Después ejecuta vn login. Muestra una página que puedes abrir en cualquier dispositivo para crear una cuenta gratuita y añadir el servidor.",
        "Abre app.veynode.com en el portátil o el móvil, pulsa New y elige servidor, carpeta y agente.",
      ],
      outro:
        "Ya puedes cerrar la conexión SSH. Si Veynode avisa de que se detendrá al salir, ejecuta una vez el comando loginctl que muestra.",
      picture: { shows: "home", says: "Un servidor y otros ordenadores, en una lista" },
    },
    more: [
      {
        heading: "Con SSH y tmux",
        intro: "Conéctate al servidor y abre una sesión que se mantiene:",
        command: "tmux new -s work",
        items: [
          ["Empezar.", "Ejecuta claude o codex dentro."],
          ["Salir.", "Pulsa Ctrl+B y luego D. El trabajo sigue."],
          ["Volver.", "Ejecuta tmux attach -t work, también desde una app de SSH en el móvil."],
          ["Desde la app de Claude.", "Ejecuta claude remote-control dentro de esa sesión de tmux."],
        ],
      },
      {
        heading: "Si no puedes pegar una imagen por SSH",
        intro:
          "Ctrl+V lee el portapapeles del ordenador donde funciona Claude Code. Por SSH es el del servidor, y tu captura está en el portátil.",
        items: [
          [
            "Copia el archivo.",
            "Ejecuta scp shot.png you@server:/tmp/ en el portátil y escribe /tmp/shot.png en el mensaje.",
          ],
          [
            "Escribe desde un navegador o una app.",
            "En Veynode pegas la imagen en el mensaje y llega con él al servidor. Desde el móvil puedes añadir una foto.",
          ],
        ],
      },
      {
        heading: "Si Codex no conecta por SSH",
        intro: "Cuando la app de ChatGPT no llega al servidor, la guía de OpenAI pide comprobar:",
        items: [
          ["SSH.", "El comando ssh debe funcionar en una terminal del ordenador que tiene la app."],
          [
            "La configuración.",
            "El servidor necesita su propia entrada en ~/.ssh/config. Las entradas con comodines se ignoran.",
          ],
          [
            "Codex en el servidor.",
            "Debe estar instalado y con la sesión iniciada, y codex debe estar en el PATH de la shell de inicio.",
          ],
        ],
      },
      {
        heading: "Antes de dejar solo a un agente",
        intro: "",
        items: [
          ["Usuario.", "Dale uno propio, no root, y solo las claves que necesita el trabajo."],
          ["SSH.", "Permite solo claves, no contraseñas."],
          ["Git.", "Haz push a menudo: es tu forma de volver atrás."],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "Veynode necesita un Linux con glibc, como Ubuntu, Debian o Fedora. No funciona en Alpine.",
        "Un servidor sin escritorio no tiene pantalla que mostrar. Los chats, las terminales, Git y las páginas web sí funcionan.",
        "Veynode es una app web y no está en App Store ni en Google Play.",
      ],
    },
    moreLinks: [
      ["/es/several-computers", "Seguir un chat en otro ordenador"],
      ["/es/codex-from-phone", "Codex desde el móvil"],
      ["/es/claude-code-laptop-closed", "¿Sigue Claude Code con el portátil cerrado?"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Puedo usar Codex en un servidor Linux desde el móvil, sin un Mac o PC en medio?",
        answer:
          "Con Veynode, sí: funciona en el servidor y lo abres en el navegador del móvil. La app móvil de ChatGPT se conecta a un Mac o a un PC con Windows, y ese ordenador llega al servidor por SSH. El soporte de OpenAI confirmó en octubre de 2026 que no hay conexión directa.",
      },
      {
        asks: "¿Cuánta memoria necesita el servidor?",
        answer:
          "Anthropic pide 4 GB o más para Claude Code, en x64 o ARM64. Suma lo que necesiten tus compilaciones y pruebas.",
      },
      {
        asks: "¿Se detiene Claude Code si se corta SSH?",
        answer:
          "En una sesión SSH normal, sí: termina con la terminal. Inícialo dentro de tmux o screen, o en Veynode, que funciona en segundo plano.",
      },
      {
        asks: "¿Cómo inicio sesión en un servidor sin navegador?",
        answer:
          "Claude Code muestra una dirección que puedes abrir en cualquier dispositivo; después pegas el código. Para Codex, ejecuta codex login --device-auth, tras activar los códigos de dispositivo en la seguridad de tu cuenta de ChatGPT.",
      },
      {
        asks: "¿Necesito un VPS?",
        answer: "No. Sirve cualquier ordenador que quede encendido, como un portátil viejo con Linux o un Mac mini.",
      },
    ],
    cta: CTA,
  },
  "several-computers": {
    title: "Seguir un chat de Claude Code o Codex en otro ordenador",
    description:
      "¿Cómo sigues una conversación de Claude Code o Codex en otro ordenador? Comparamos Remote Control, Hand off de Codex, las herramientas de sincronización y Veynode, con los pasos para mover una sesión a mano.",
    headline: "Seguir un chat de Claude Code o Codex en otro ordenador",
    lead: "El chat se queda en el ordenador donde empezó. Lo más sencillo para seguir desde otro es abrirlo a distancia, no copiarlo. Claude Code y Codex lo permiten con sus propios chats. Veynode lo hace con los dos y reúne los chats de todos tus ordenadores en una lista. También puede mover un chat a otro ordenador con los cambios que no has confirmado en Git.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de los demás viene de la documentación de Anthropic y OpenAI (consultada el 28 de diciembre de 2026).",
    comparison: {
      heading: "Las cuatro formas, comparadas",
      label: "Cuatro formas de seguir un chat en otro ordenador",
      names: ["Veynode", "Claude Code", "Codex en la app de ChatGPT", "Herramientas de sincronización"],
      rows: [
        [
          "Cómo sigues el chat",
          "Lo abres desde el otro ordenador, o lo mueves con Continue on",
          ["Igual, con Remote Control", RC],
          ["Igual, o lo mueves con Hand off", HAND_OFF],
          "Se copian sus archivos",
        ],
        [
          "El primer ordenador debe estar encendido",
          "Sí; tras Continue on, no",
          ["Sí", RC],
          ["Sí; tras Hand off, no", CHATGPT_REMOTE],
          "No, una vez copiado",
        ],
        [
          "El código en el segundo",
          "Solo para Continue on: un repositorio de Git. Si aún no está allí, se lleva también",
          "No hace falta",
          ["Solo para Hand off: el mismo repositorio de Git", HAND_OFF],
          "Hace falta, mejor en la misma ruta",
        ],
        [
          "Agentes",
          "Claude Code, Codex, OpenCode y más, en una lista",
          "Claude Code",
          "Codex",
          "Depende de la herramienta",
        ],
        [
          "Ordenadores",
          "Mac (Apple silicon), Windows 11, Linux",
          "Mac, Windows, Linux",
          ["Mac y Windows; otros, por SSH", CHATGPT_REMOTE],
          "Depende de la herramienta",
        ],
        ["También desde el móvil", "Sí", ["Sí", RC], ["Sí", CHATGPT_REMOTE], "No"],
      ],
    },
    setup: {
      heading: "Cómo hacerlo con Veynode",
      command: SHELL_LINE,
      steps: [
        "Crea una cuenta gratuita en app.veynode.com, para todos los ordenadores que quieras.",
        "En el primero, con Mac o Linux, ejecuta el comando de arriba y después vn login. En Windows 11, instala Veynode desde Microsoft Store e inicia sesión.",
        "Haz lo mismo en los demás. También sirve un servidor sin escritorio.",
        "Empieza un chat en un ordenador y abre el mismo chat en otro o en el móvil.",
      ],
      outro:
        "El agente sigue donde está el código, con el plan y las sesiones de ese ordenador. La comunicación entre tus dispositivos va cifrada de extremo a extremo.",
      picture: { shows: "home", says: "Los chats de tres ordenadores, en una lista" },
    },
    more: [
      {
        heading: "Mover un chat a otro ordenador con Veynode",
        intro:
          "Para cuando quieres cerrar el primer ordenador o seguir en otro. El chat tiene que estar en un repositorio de Git.",
        items: [
          [
            "Elige el ordenador.",
            "En el menú del chat, pulsa Continue on. Los dos deben estar encendidos y conectados mientras se mueve.",
          ],
          [
            "Elige la carpeta y el agente.",
            "O déjalos como están. Si el proyecto aún no está en ese ordenador, se lleva también.",
          ],
          [
            "Pulsa Move chat.",
            "Si el agente sigue trabajando, el botón dice Move when done y el chat se mueve solo cuando termina.",
          ],
          [
            "Sigue allí.",
            "Tienes la conversación y los cambios sin confirmar, y el primer ordenador ya puede apagarse. Desde el mismo menú puedes traerlo de vuelta. La ventana indica lo que no se lleva, como los archivos muy grandes.",
          ],
        ],
      },
      {
        heading: "Mover una sesión de Claude Code a mano",
        intro:
          "Sin Veynode, para cuando el primer ordenador va a estar apagado o lo cambias. Busca en él el archivo de la sesión:",
        command: "ls -t ~/.claude/projects/*/*.jsonl",
        items: [
          ["Termina antes la sesión.", "Lleva el código al nuevo ordenador con Git; el archivo no lo contiene."],
          ["Usa la misma versión.", "El formato del archivo cambia entre versiones de Claude Code."],
          [
            "Copia y reanuda.",
            "Copia el archivo y, en la carpeta del proyecto, ejecuta claude --resume seguido de la ruta completa del archivo.",
          ],
          ["No lo publiques.", "Contiene todo lo dicho y leído en la sesión: no lo subas a un repositorio público."],
        ],
      },
      {
        heading: "Qué más tienes de cada ordenador",
        intro: "",
        items: [
          ["Pestañas junto al chat.", "Terminales, Git, archivos y las páginas web de su localhost."],
          ["Su escritorio completo.", "Para verlo y usarlo, si lo tiene."],
          ["Sus apps, para un agente de otro ordenador.", "Nómbralo con @ en el chat. El agente te pregunta antes."],
        ],
      },
    ],
    limits: {
      heading: "Límites",
      items: [
        "Veynode no mantiene sincronizados los chats ni el código. Un chat está en un solo ordenador a la vez, y si cambió en los dos, no se combinan.",
        "Un ordenador debe estar encendido y conectado para abrir sus chats.",
        "No funciona en Mac con procesador Intel ni en Linux sin glibc, como Alpine.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-codex-on-server", "Claude Code y Codex en un servidor"],
      ["/es/claude-code-laptop-closed", "¿Sigue Claude Code con el portátil cerrado?"],
      ["/es/claude-code-on-phone", "Claude Code desde el móvil"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Puedo mover un chat a otro ordenador con los cambios sin confirmar?",
        answer:
          "Sí, con Veynode, si el chat está en un repositorio de Git. En su menú, pulsa Continue on y elige el ordenador. Los dos deben estar encendidos mientras se mueve; después puedes apagar el primero.",
      },
      {
        asks: "¿Claude Code sincroniza las sesiones entre ordenadores?",
        answer:
          "Las locales, no: se quedan en la carpeta .claude de ese ordenador. Con Remote Control puedes abrirlas desde otro dispositivo si el primero está encendido. Las sesiones en la nube están en los servidores de Anthropic y se ven en todos tus dispositivos.",
      },
      {
        asks: "¿Codex sincroniza los chats entre ordenadores?",
        answer:
          "Un chat local se queda en su ordenador. En la app de ChatGPT puedes abrirlo desde otro dispositivo o moverlo con Hand off a un ordenador conectado que tenga el mismo repositorio de Git.",
      },
      {
        asks: "¿Puedo seguir una sesión de Claude Code que empecé en la terminal?",
        answer:
          "Sí. En Veynode, pulsa New, luego Continue an earlier chat, y elígela. Después podrás abrirla en tus otros dispositivos. Ciérrala antes en la terminal, para que no escriban dos a la vez.",
      },
      {
        asks: "¿Hay que abrir puertos o usar una VPN?",
        answer:
          "Con Veynode, no. Cada ordenador se conecta por sí mismo a la pasarela, que no puede leer lo que transmite.",
      },
    ],
    cta: CTA,
  },
  "cmux-windows-linux": {
    title: "cmux para Windows y Linux: qué hay y qué alternativas usar",
    description:
      "La app de cmux es solo para macOS. En Windows hay una lista de espera y en Linux funciona npx cmux en la terminal. Comparamos Herdr, wmux y Veynode, alternativas que ya puedes usar en Windows y Linux.",
    headline: "cmux en Windows y Linux: qué hay y qué alternativas existen",
    lead: "La app de escritorio de cmux es solo para macOS. En Windows aún no hay nada que instalar, solo una lista de espera. En Linux puedes ejecutar npx cmux, una versión que funciona dentro de la terminal. Lo más parecido a cmux es Herdr; si usas sobre todo Windows, mira también wmux. Si prefieres chats, y seguir desde el navegador del móvil, usa Veynode.",
    disclosure:
      "Desarrollamos Veynode. Lo que decimos de los demás viene de sus sitios y repositorios (consultados el 28 de diciembre de 2026).",
    comparison: {
      heading: "Qué funciona en Windows y Linux",
      label: "Alternativas a cmux para Windows y Linux, comparadas",
      names: ["Veynode", "Herdr", "wmux", "El propio cmux"],
      rows: [
        [
          "Windows",
          "Windows 11",
          ["Sí, x64", HERDR],
          ["Windows 10 y 11", WMUX],
          ["Todavía no; hay lista de espera", CMUX_LINUX],
        ],
        [
          "Linux",
          "Sí, x64 y ARM64",
          ["Sí, x64 y ARM64", HERDR],
          ["Versiones experimentales", WMUX],
          ["npx cmux, en la terminal; la app, en lista de espera", CMUX_TUI],
        ],
        [
          "Cómo se trabaja",
          "Chats, con terminales, Git, archivos y páginas web en pestañas",
          ["Cada agente en su propia terminal", HERDR],
          ["Terminales en paneles, con un worktree de Git por tarea", WMUX],
          ["Terminales, chats y pestañas de navegador", CMUX_SITE],
        ],
        [
          "Desde el móvil",
          "En cualquier navegador",
          ["Apps para iPhone y Android", HERDR_MOBILE],
          ["App para iPhone", WMUX],
          ["App para iPhone, conectada a tu Mac", CMUX_IOS],
        ],
        ["Licencia", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
      ],
    },
    setup: {
      heading: "Cómo hacerlo con Veynode",
      command: SHELL_LINE,
      steps: [
        "Instala la CLI de Claude Code o de Codex e inicia sesión.",
        "En Windows 11, instala Veynode desde Microsoft Store. En Linux, ejecuta el comando de arriba.",
        "Crea una cuenta gratuita en app.veynode.com. En Linux, ejecuta después vn login; en Windows, inicia sesión en la app.",
        "Pulsa New y elige ordenador, carpeta y agente. En el móvil, abre la misma dirección y sigue.",
      ],
      outro:
        "Las pestañas se pueden dividir: caben hasta cuatro paneles junto al chat. Cuando un agente te necesita, llega un aviso al ordenador y al móvil.",
      picture: { shows: "home", says: "Chats de Windows, Linux y Mac en una lista" },
    },
    more: [
      {
        heading: "cmux en la terminal de Linux",
        intro: "cmux publica en npm una versión para la terminal, para Linux en x64 y ARM64. Necesitas Node.js:",
        command: "npx cmux",
        items: [
          ["Ver los atajos.", "Pulsa Ctrl+B y luego el signo de interrogación."],
          ["Salir sin cerrar.", "Pulsa Ctrl+B y luego D."],
          [
            "cmux Browser es otra cosa.",
            "Lo que hay en cmux.com/linux es un navegador con agentes, en versión nightly experimental. No es la app de Mac llevada a Linux.",
          ],
        ],
      },
      {
        heading: "Cuál elegir",
        intro: "",
        items: [
          [
            "Herdr:",
            "lo más parecido a cmux. Terminales de verdad, todos los agentes en una barra lateral y los tres sistemas.",
          ],
          [
            "wmux:",
            "usas sobre todo Windows y quieres varias tareas a la vez, cada una en su worktree, para quedarte con los cambios que elijas.",
          ],
          [
            "tmux o psmux:",
            "solo necesitas dividir la pantalla y que todo siga al desconectarte. psmux es un tmux nativo para Windows.",
          ],
          ["cmux:", "también tienes un Mac. Puede abrir espacios de trabajo en máquinas Linux por SSH."],
          [
            "Veynode:",
            "prefieres chats a terminales, tienes varios ordenadores con sistemas distintos o trabajas mucho desde el móvil.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Límites de Veynode",
      items: [
        "No es un emulador de terminal: no lee la configuración de Ghostty ni se maneja con comandos como cmux.",
        "Necesita Windows 11, o Linux con glibc. En Alpine no funciona.",
        "Es una app web: no está en App Store ni en Google Play.",
      ],
    },
    moreLinks: [
      ["/es/claude-code-linux-app", "Claude Code y Codex en Linux"],
      ["/es/claude-code-codex-on-server", "Claude Code y Codex en un servidor"],
      ["/es/several-computers", "Seguir un chat en otro ordenador"],
    ],
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        asks: "¿Hay cmux para Windows?",
        answer:
          "A 28 de diciembre de 2026, no. En cmux.com puedes apuntarte a la lista de espera. La petición en GitHub, la número 1012, sigue abierta y no hay fecha.",
      },
      {
        asks: "¿Funciona cmux en Linux?",
        answer:
          "La app de Mac, no. La versión para la terminal sí, con npx cmux, en x64 y ARM64. La app de Mac también puede conectarse a máquinas Linux por SSH.",
      },
      {
        asks: "¿Puedo usar cmux en WSL?",
        answer:
          "Dentro de WSL hay un Linux, así que puedes probar npx cmux. cmux no menciona WSL entre los sistemas compatibles y nosotros no lo hemos probado.",
      },
      {
        asks: "¿Puede Veynode sustituir a cmux?",
        answer:
          "Depende. Si quieres llevar varios agentes a la vez, recibir avisos y tener al lado terminales y páginas web, sí. Si buscas una terminal nativa y rápida, elige Herdr o wmux.",
      },
    ],
    cta: CTA,
  },
};
