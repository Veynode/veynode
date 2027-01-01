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

const CTA = { openApp: "Ouvrir app.veynode.com", installGuide: "Guide étape par étape (Mac / Windows / Linux)" };

export const FR_PAGES: LocalizedPages = {
  "remote-desktop": {
    title: "Contrôler son PC ou Mac à distance depuis son téléphone · Veynode",
    description:
      "Contrôlez votre PC ou Mac à distance depuis un iPhone, un iPad ou un téléphone Android : tout s'ouvre dans le navigateur, sans application ni port à ouvrir. Pavé tactile sous l'écran, touches Esc et Ctrl, chiffrement de bout en bout.",
    headline: "Contrôlez votre PC ou Mac depuis votre téléphone",
    lead: "Ouvrez le bureau de votre Mac, Windows ou Linux dans le navigateur de votre téléphone et utilisez-le à distance. Veynode place un pavé tactile sous l'écran, avec Esc, Ctrl et les flèches. Tout est chiffré de bout en bout, et Claude Code ou Codex sont juste à côté. Testez-le en direct.",
    hero: "desktop",
    facts: [
      { title: "Sans app à installer", text: "Ouvrez Safari ou Chrome sur téléphone et touchez votre ordinateur." },
      {
        title: "Pavé tactile et touches",
        text: "Votre doigt ne cache rien. Esc, Ctrl, flèches et zoom sont intégrés.",
      },
      { title: "Reprenez la main", text: "Si un agent utilise l'écran, touchez le pavé tactile : il se met en pause." },
      {
        title: "Chiffré & auto-hébergé",
        text: "Sans télémétrie ni VPN — passerelle auto-hébergeable en une commande.",
      },
    ],
    gestures: {
      heading: "Pourquoi un pavé tactile est plus pratique sur téléphone",
      intro:
        "Veynode place l'écran en haut et le pavé tactile en bas : votre doigt ne masque jamais les petits boutons. Les touches absentes du clavier mobile (Esc, Ctrl, flèches) se trouvent juste dessous.",
      items: [
        ["Déplacer le curseur", "Un doigt sur le pavé tactile (plus vite = plus loin)"],
        ["Clic", "Touchez directement l'écran ou le pavé tactile"],
        ["Clic droit", "Touchez avec deux doigts"],
        ["Défiler", "Deux doigts ou maintenez la boule et poussez"],
        ["Glisser", "Touchez et déplacez aussitôt"],
        ["Zoomer", "Pincez l'écran"],
        ["Changer d'espace sur Mac", "Trois doigts vers le haut ou sur le côté"],
      ],
      foot: "Depuis un autre ordinateur, votre souris et votre clavier fonctionnent normalement, y compris en plein écran.",
    },
    comparison: {
      heading: "Comparé aux autres bureaux à distance",
      label: "Veynode comparé à Chrome Remote Desktop, RustDesk et VNC",
      names: ["Veynode", "Chrome Remote Desktop", "RustDesk", "VNC / Partage d'écran"],
      rows: [
        [
          "Sur téléphone",
          "Web app dans le navigateur avec pavé tactile, sans app store",
          ["App mobile avec mode pavé tactile", CHROME],
          ["App mobile", RUSTDESK],
          "Client VNC",
        ],
        [
          "Agents de code à côté de l'écran",
          "Oui : Claude Code, Codex, terminaux, Git et localhost",
          "Non",
          "Non",
          "Non",
        ],
        ["Reprise en main immédiate", "Oui : touchez et l'agent attend", "Non", "Non", "Non"],
        [
          "Réseau et relais",
          "Passerelle E2EE incluse ou auto-hébergée en 1 commande",
          "Relais Google",
          "Relais public ou propre",
          "Souvent VPN type Tailscale",
        ],
        ["Open source et télémétrie", "AGPL-3.0, sans télémétrie", "Propriétaire", "AGPL-3.0", "Variable"],
      ],
    },
    setup: {
      heading: "Configurer en 3 étapes",
      command: SHELL_LINE,
      steps: [
        "Créez un compte gratuit sur app.veynode.com et collez la commande ci-dessus sur Mac ou Linux (Windows 11 via le Microsoft Store).",
        "Une seule fois sur l'ordinateur : sur Mac, autorisez Accessibilité et Enregistrement de l'écran dans Veynode → Settings → Computers. Rien à ajouter sous Windows ; X11 / Xorg sous Linux.",
        "Ouvrez app.veynode.com sur votre téléphone, connectez-vous et touchez votre ordinateur.",
      ],
      outro:
        "Veynode ne collecte aucune donnée d'usage ni rapport de plantage. L'image, les touches et les chats sont chiffrés de bout en bout.",
    },
    limits: {
      heading: "Limites actuelles",
      items: [
        "Après un redémarrage, il faut se connecter localement une première fois (l'écran de session et FileVault ne sont pas affichés).",
        "Sous Windows, les boîtes d'administration (UAC) ne s'affichent pas à distance.",
        "Linux Wayland n'est pas encore géré (utilisez X11 / Xorg ; terminaux et agents fonctionnent sans bureau).",
        "Uniquement Mac Apple silicon (macOS 13+), pas de Mac Intel ; Linux requiert glibc (pas Alpine).",
        "Pour utiliser le micro sur Mac ou Windows, il faut d'abord installer un pilote depuis Settings.",
      ],
    },
    moreLinks: [
      ["/fr/agent-remote-desktop", "Bureau à distance pour agents de code"],
      ["/fr/claude-code-on-phone", "Utiliser Claude Code sur téléphone"],
      ["/fr/mac-mini-server", "Mac mini headless pour Claude Code"],
      ["/self-hosting", "Auto-héberger la passerelle en une commande"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
      ["/privacy", "Confidentialité (sans télémétrie)"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Pourquoi un pavé tactile sous l'écran plutôt que toucher directement ?",
        answer:
          "Les boutons de bureau sont trop petits pour un doigt et restent masqués au toucher. Avec le pavé tactile de Veynode, tout l'écran reste visible et Esc, Ctrl et les flèches sont juste dessous.",
      },
      {
        asks: "Est-ce sécurisé sans application dédiée ?",
        answer:
          "Oui. Tout est chiffré de bout en bout entre vos appareils : la passerelle ne peut ni lire vos chats ni voir l'écran. Vous pouvez aussi l'auto-héberger en une commande.",
      },
      {
        asks: "Faut-il ouvrir un port ou configurer Tailscale ?",
        answer:
          "Non. Chaque ordinateur se connecte vers l'extérieur à la passerelle chiffrée, sans redirection de port ni VPN.",
      },
      {
        asks: "Que se passe-t-il si l'ordinateur est verrouillé ou en veille ?",
        answer:
          "Un Mac verrouillé peut être déverrouillé depuis le téléphone. Un PC Windows aussi, si vous l'activez d'abord dans Settings, mais pas avec la version du Microsoft Store. Un ordinateur en veille est injoignable ; pendant qu'un agent travaille, Veynode empêche la mise en veille.",
      },
    ],
    cta: CTA,
  },
  "agent-remote-desktop": {
    title: "Bureau à distance pour agents de code (Claude Code & Codex) · Veynode",
    description:
      "Quand Claude Code ou Codex bloque sur un login OAuth, une popup système ou une app native, Veynode ouvre le bureau directement sur votre téléphone — ou laisse l'agent piloter un autre ordinateur avec @.",
    headline: "Bureau à distance pour agents de code",
    lead: "Lorsque Claude Code ou Codex rencontre une connexion OAuth, une boîte système ou une application graphique native, Veynode vous fait basculer sur le bureau depuis votre téléphone — ou mentionner un autre ordinateur avec @ et suivre l'agent en direct. Essayez ci-dessous.",
    hero: "across",
    tryLabel: "Essayez un bouton ou tapez @ dans le champ :",
    walls: {
      heading: "Quand le chat et SSH ne suffisent plus",
      intro:
        "Lire des messages sur téléphone est simple ; tout se complique dès qu'une interface graphique intervient :",
      items: [
        ["Connexions OAuth, 2FA et CAPTCHA :", "quand l'agent ouvre un navigateur et attend votre action humaine."],
        ["Fenêtres système macOS / Windows :", "une demande d'autorisation ou de trousseau bloque la suite."],
        ["Oubli de lancer la session distante :", "Claude Code tourne à la maison sans /remote-control."],
        ["Apps natives et simulateurs :", "un tunnel localhost couvre le web, pas SwiftUI, Electron ou Unity."],
        ["Relais pendant le computer use :", "observer l'agent et reprendre la main au pavé tactile s'il dérape."],
      ],
    },
    comparison: {
      heading: "Trois façons de gérer les tâches graphiques",
      label: "Veynode comparé à Remote Control plus Chrome Remote Desktop et SSH plus VNC",
      names: ["Veynode", "Remote Control + Chrome Remote Desktop", "SSH + VNC"],
      rows: [
        ["Apps ouvertes sur téléphone", "1 web app dans le navigateur", "2 apps distinctes", "Client SSH + client VNC"],
        [
          "En cas de login ou popup",
          "Touchez l'alerte, onglet bureau à côté du chat",
          "Changer d'app et chercher la fenêtre",
          "Ouvrir VPN puis VNC",
        ],
        ["Passage de relais partagé", "Oui : toucher met l'agent en pause", "Non", "Non"],
        ["Piloter un autre PC avec @", "Oui : demande la permission avant", "Non", "Non"],
        [
          "Si vous avez oublié le mode distant",
          "Veynode tourne déjà en arrière-plan",
          "Se connecter d'abord en bureau distant",
          "Se connecter d'abord en SSH",
        ],
        ["Réseau", "Passerelle E2EE incluse ou auto-hébergée", "Relais éditeur", "VPN type Tailscale requis"],
      ],
    },
    setup: {
      heading: "Mise en place",
      steps: [
        "Créez un compte gratuit sur app.veynode.com et ajoutez vos ordinateurs (nombre illimité).",
        "Sur chaque Mac, autorisez Accessibilité et Enregistrement de l'écran dans Settings → Computers (rien à ajouter sur Windows ni Linux X11).",
        "Ouvrez app.veynode.com sur téléphone, iPad ou ordinateur : utilisez l'onglet bureau pour reprendre la main ou tapez @ dans le chat.",
      ],
      outro:
        "Un agent ne pilote jamais un autre ordinateur sans demander d'abord. Vous voyez son curseur en direct à côté du chat et pouvez l'arrêter à tout moment.",
      picture: { shows: "desk", says: "Le bureau complet à côté du chat de l'agent" },
    },
    limits: {
      heading: "Limites actuelles",
      items: [
        "Connexion locale requise une première fois après un redémarrage.",
        "Les dialogues administrateur (UAC) Windows ne s'affichent pas.",
        "Linux Wayland n'est pas encore supporté (utilisez X11 / Xorg).",
        "Mac Intel non supportés (Apple silicon requis).",
      ],
    },
    moreLinks: [
      ["/fr/remote-desktop", "Tester le pavé tactile en direct"],
      ["/fr/mac-mini-server", "Mac mini headless avec Claude Code"],
      ["/ios-simulator-remote", "Simulateur iOS dans le navigateur"],
      ["/fr/claude-code-on-phone", "Utiliser Claude Code sur téléphone"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Comment terminer un login OAuth ou passkey à distance ?",
        answer:
          "Ouvrez l'onglet bureau dans Veynode sur votre téléphone, utilisez le pavé tactile pour vous connecter dans le navigateur, puis revenez au chat.",
      },
      {
        asks: "Et si j'ai oublié de lancer /remote-control avant de partir ?",
        answer:
          "Veynode tourne déjà en arrière-plan : ouvrez le bureau, démarrez un nouveau chat ou reprenez une session locale quand vous voulez.",
      },
      {
        asks: "Un agent agit-il sur un autre ordinateur sans accord ?",
        answer: "Non. Avec @ il demande toujours votre confirmation, et s'arrête dès que vous intervenez.",
      },
      {
        asks: "Puis-je afficher seulement le simulateur iOS Xcode ?",
        answer: "Oui, via la MCP App iOS Simulator depuis le Marketplace de Veynode.",
      },
    ],
    cta: CTA,
  },
  "claude-code-on-phone": {
    title: "Piloter Claude Code à distance depuis son téléphone · Veynode",
    description:
      "Trois façons d'utiliser Claude Code à distance depuis un téléphone : Remote Control, SSH avec tmux ou Veynode. Ce qu'il faut, comment l'installer, si une clé API suffit et ce qui se passe quand le terminal se ferme. iPhone et Android.",
    headline: "Pilotez Claude Code à distance depuis votre téléphone",
    lead: "Claude Code continue de tourner sur votre ordinateur. Depuis le téléphone, vous suivez son travail, validez ses actions et lui donnez des consignes. Trois solutions : Remote Control avec un abonnement Claude et un seul ordinateur, SSH et tmux si vous aimez le terminal, ou Veynode pour plusieurs machines, Codex, une clé API, l'aperçu localhost et le bureau complet.",
    disclosure:
      "Nous créons Veynode. Les informations sur Remote Control et Codex proviennent de leur documentation officielle (décembre 2026).",
    comparison: {
      heading: "Les trois méthodes comparées",
      label: "Trois façons d'utiliser Claude Code sur téléphone",
      names: ["Veynode", "Remote Control", "SSH et tmux"],
      rows: [
        ["Ce que vous voyez", "Chat avec localhost, Git, terminaux et bureau", "Le chat seul", "Un terminal"],
        ["Agents", "Claude Code, Codex, OpenCode et plus", "Claude Code seul", "Tout agent CLI"],
        [
          "Prérequis",
          "Veynode et compte gratuit (clés API incluses)",
          ["Pro, Max, Ultra, Team ou Enterprise (pas de clé API)", REMOTE_CONTROL],
          "Serveur SSH, client SSH et VPN type Tailscale",
        ],
        [
          "Fermeture du terminal",
          "Les agents continuent",
          ["La session passe hors ligne", `${REMOTE_CONTROL}#limitations`],
          "Continue dans tmux",
        ],
        [
          "Notifications d'attente",
          "Oui (sur l'écran d'accueil)",
          ["Oui", `${REMOTE_CONTROL}#mobile-push-notifications`],
          "Pas intégré",
        ],
        ["Bureau complet", "Oui (avec pavé tactile)", "Non", "Non"],
        [
          "Plusieurs ordinateurs",
          "Tous dans une seule liste",
          "Nom de la machine par session",
          "Une connexion par machine",
        ],
      ],
    },
    setup: {
      heading: "Installer avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Créez un compte gratuit sur app.veynode.com.",
        "Exécutez la commande ci-dessus sur Mac ou Linux puis vn login (Windows 11 via le Microsoft Store).",
        "Ouvrez app.veynode.com sur votre téléphone et ajoutez-le à l'écran d'accueil.",
        "Activez Settings → Notifications pour être prévenu quand un agent attend.",
        "Appuyez sur New, choisissez la machine, le dossier et Claude Code ou Codex.",
      ],
      outro:
        "Votre code reste sur votre ordinateur. Veynode consomme environ 87 Mo (macOS, décembre 2026), sans télémétrie et avec chiffrement de bout en bout.",
      picture: { shows: "publish", says: "Approuvez les actions de Claude Code depuis votre téléphone" },
    },
    limits: {
      heading: "Limites à connaître",
      items: [
        "L'ordinateur doit rester allumé (fermer le capot d'un portable le met en veille).",
        "Pas d'app sur l'App Store ni Google Play : c'est une web app (PWA).",
        "Les longs diffs restent plus lisibles sur grand écran ; le mobile excelle pour valider et ajuster.",
      ],
    },
    moreLinks: [
      ["/fr/codex-from-phone", "Codex depuis un téléphone : 3 solutions"],
      ["/fr/remote-desktop", "Tester le bureau à distance avec pavé tactile"],
      ["/fr/agent-remote-desktop", "Reprendre la main sur un agent bloqué"],
      ["/fr/mac-mini-server", "Mac mini headless pour Claude Code"],
      ["/localhost-on-phone", "5 façons d'ouvrir localhost sur téléphone"],
      ["/happy-coder-alternative", "Veynode vs Happy Coder vs VibeTunnel"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Est-ce compatible avec les clés API ?",
        answer: "Oui. Veynode pilote le CLI Claude Code déjà installé avec votre abonnement ou votre clé API.",
      },
      {
        asks: "Puis-je aussi utiliser Codex ?",
        answer: "Oui. Claude Code, Codex et OpenCode apparaissent dans la même liste avec les mêmes alertes.",
      },
      {
        asks: "Est-ce adapté à l'iPad ?",
        answer:
          "Oui. Ajouté à l'écran d'accueil depuis Safari, Veynode affiche chat et onglets côte à côte et prend en charge les claviers externes.",
      },
      {
        asks: "Puis-je reprendre une session commencée dans le terminal ?",
        answer: "Oui via New → Continue an earlier chat (fermez-la d'abord dans le terminal).",
      },
    ],
    cta: CTA,
  },
  "codex-from-phone": {
    title: "Utiliser Codex depuis son téléphone : Mac, Windows, Linux · Veynode",
    description:
      "Trois façons de piloter Codex à distance depuis un téléphone : l'app ChatGPT, SSH avec tmux ou Veynode. Ordinateurs pris en charge, serveurs Linux compris, connexion pas à pas et que vérifier si ça ne marche pas.",
    headline: "Pilotez Codex depuis votre téléphone",
    lead: "Codex continue de tourner sur votre ordinateur. Depuis le téléphone, vous suivez son travail, validez ses actions et lui donnez des consignes. Avec l'app de bureau ChatGPT sur Mac ou Windows, l'app ChatGPT est la solution la plus simple. Pour joindre directement un serveur Linux, n'utiliser que le CLI de Codex ou avoir aussi Claude Code, prenez Veynode. Si vous aimez le terminal, SSH avec tmux.",
    disclosure:
      "Nous créons Veynode. Les informations sur l'app ChatGPT viennent de la documentation d'OpenAI (lue le 28 décembre 2026).",
    comparison: {
      heading: "Les trois solutions comparées",
      label: "Trois façons d'utiliser Codex depuis un téléphone",
      names: ["Veynode", "App ChatGPT", "SSH + tmux"],
      rows: [
        [
          "Ordinateurs",
          "Mac (Apple silicon), Windows 11 et Linux, même sans écran",
          ["Mac et Windows avec l'app de bureau ChatGPT", CODEX],
          "Tout ordinateur accessible en SSH",
        ],
        [
          "À installer sur l'ordinateur",
          "Veynode et le CLI de Codex",
          ["L'app de bureau ChatGPT ; le CLI seul ne suffit pas", CODEX],
          "Serveur SSH, tmux et le CLI de Codex",
        ],
        [
          "Ce qui doit rester ouvert",
          "L'ordinateur seulement ; Veynode tourne en arrière-plan",
          ["L'ordinateur connecté et l'app de bureau", CODEX],
          "L'ordinateur et la session tmux",
        ],
        ["Vous prévient quand il attend", "Oui", ["Oui", CODEX], "Pas tout seul"],
        [
          "Autres agents",
          "Claude Code, OpenCode et d'autres dans la même liste",
          "Codex seulement",
          "Tous ceux du terminal",
        ],
      ],
    },
    setup: {
      heading: "Connecter Codex avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Installez le CLI de Codex sur l'ordinateur et connectez-vous.",
        "Créez un compte gratuit sur app.veynode.com.",
        "Sur Mac ou Linux, lancez la commande ci-dessus, puis vn login. Sur Windows 11, installez Veynode depuis le Microsoft Store et connectez-vous.",
        "Ouvrez app.veynode.com sur le téléphone, connectez-vous et ajoutez-le à l'écran d'accueil.",
        "Activez les notifications dans Settings → Notifications, puis New : choisissez l'ordinateur, le dossier et Codex.",
      ],
      outro:
        "Codex reste celui que vous avez installé, avec sa propre connexion. Le code reste sur votre ordinateur et les échanges sont chiffrés de bout en bout.",
      picture: { shows: "home", says: "Les chats Codex et Claude Code de tous vos ordinateurs dans une liste" },
    },
    limits: {
      heading: "Limites",
      items: [
        "L'ordinateur doit être allumé. Veynode empêche la mise en veille pendant qu'un agent travaille, mais un portable fermé s'endort.",
        "Veynode est une web app : elle n'est ni sur l'App Store ni sur Google Play.",
        "Les Mac à processeur Intel ne sont pas pris en charge.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-codex-on-server", "Claude Code et Codex sur un serveur"],
      ["/fr/claude-code-on-phone", "Piloter Claude Code à distance"],
      ["/fr/remote-desktop", "Contrôler son PC ou Mac depuis son téléphone"],
      ["/fr/mac-mini-server", "Contrôler un Mac mini à distance"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Peut-on piloter Codex sur un serveur Linux depuis un téléphone ?",
        answer:
          "Avec Veynode, oui : installez le CLI de Codex et Veynode sur le serveur, et le téléphone s'y connecte directement, sans environnement de bureau. Le guide d'OpenAI ne cite comme ordinateurs pilotables que les Mac et PC Windows avec l'app de bureau ChatGPT ; un Linux peut y être ajouté comme hôte SSH.",
      },
      {
        asks: "Que faire si le téléphone ne se connecte pas à Codex ?",
        answer:
          "Avec l'app ChatGPT, vérifiez que l'ordinateur est éveillé et en ligne, que l'app de bureau est ouverte, que « Allow other devices to connect » est activé et que le compte et l'espace de travail sont les mêmes. Sinon, refaites l'association avec le code QR.",
      },
      {
        asks: "Faut-il ouvrir un port ou installer un VPN ?",
        answer:
          "Pas avec Veynode. Vos appareils passent par une passerelle chiffrée, que vous pouvez aussi héberger vous-même.",
      },
      {
        asks: "Puis-je aussi utiliser Claude Code ?",
        answer: "Oui. Codex et Claude Code sont dans la même liste, avec les mêmes notifications et validations.",
      },
    ],
    cta: CTA,
  },
  "mac-mini-server": {
    title: "Contrôler un Mac mini à distance depuis un iPhone ou PC · Veynode",
    description:
      "Contrôlez à distance un Mac mini sans écran depuis le navigateur d'un iPhone, d'un iPad ou d'un PC, et laissez-y tourner Claude Code et Codex 24h/24. Mise en veille, autorisations, adaptateur HDMI et trois solutions comparées.",
    headline: "Contrôlez votre Mac mini à distance",
    lead: "Même sans écran, un Mac mini se contrôle depuis le navigateur d'un iPhone, d'un iPad ou d'un autre ordinateur : son bureau, Claude Code et Codex, les pages localhost et le simulateur iOS. Avec Veynode, pas de VPN ni de port à ouvrir. Voici trois solutions comparées, puis l'installation étape par étape.",
    disclosure:
      "Nous créons Veynode. Les détails sur Remote Control proviennent de la documentation Anthropic (décembre 2026).",
    comparison: {
      heading: "Trois façons d'accéder au Mac mini",
      label: "Trois façons d'exécuter des agents sur un Mac mini headless",
      names: ["Veynode", "Tailscale, SSH et tmux", "Remote Control"],
      rows: [
        ["Agents", "Claude Code, Codex, OpenCode et plus", "Tout agent CLI", ["Claude Code seul", REMOTE_CONTROL]],
        [
          "Interface",
          "Chats, terminaux, Git, localhost, simulateur iOS et bureau",
          "Terminal seul",
          ["Chat seul", REMOTE_CONTROL],
        ],
        ["Réseau", "Passerelle E2EE incluse / auto-hébergée", "Tailscale et SSH", "Aucun"],
        [
          "Portable fermé",
          "Continue sur le Mac mini",
          "Continue dans tmux",
          ["Continue tant que le terminal reste ouvert", REMOTE_CONTROL],
        ],
        ["Bureau macOS complet", "Oui (pavé tactile mobile)", "Non (ajouter VNC)", "Non"],
        ["Notifications", "Oui", "Non intégré", ["Oui", `${REMOTE_CONTROL}#mobile-push-notifications`]],
      ],
    },
    setup: {
      heading: "Préparer le Mac mini",
      command: "sudo pmset -a sleep 0 displaysleep 10",
      steps: [
        "Désactivez la veille dans Réglages Système → Énergie ou avec la commande ci-dessus.",
        "Installez Claude Code, Codex CLI et Xcode si nécessaire.",
        "Installez Veynode : curl -fsSL https://app.veynode.com/install.sh | sh (service d'arrière-plan).",
        "Créez un compte gratuit sur app.veynode.com et lancez vn login sur le Mac mini.",
        "Pour le bureau à distance, autorisez Accessibilité et Enregistrement de l'écran dans Settings → Computers.",
      ],
      outro: "Sans télémétrie, chiffré de bout en bout et auto-hébergeable en une commande (`vn start --gateway`).",
      picture: { shows: "desk", says: "Votre Mac mini headless accessible depuis votre téléphone" },
    },
    limits: {
      heading: "Limites",
      items: [
        "Apple silicon et macOS 13+ requis (Mac mini Intel non supporté).",
        "Connexion locale requise une fois après chaque redémarrage.",
        "Les tâches planifiées s'exécutent une fois qu'une personne a ouvert sa session macOS. Pour un script qui doit tourner avant, utilisez launchd.",
      ],
    },
    moreLinks: [
      ["/fr/remote-desktop", "Tester le pavé tactile à distance"],
      ["/fr/agent-remote-desktop", "Reprendre la main sur un agent bloqué"],
      ["/ios-simulator-remote", "Simulateur iOS depuis le navigateur"],
      ["/fr/claude-code-on-phone", "Utiliser Claude Code sur téléphone"],
      ["/self-hosting", "Auto-héberger la passerelle"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Comment contrôler un Mac mini depuis un iPhone ou un iPad ?",
        answer:
          "Installez Veynode sur le Mac mini et connectez-vous, autorisez Accessibilité et Enregistrement de l'écran dans Settings → Computers, puis ouvrez app.veynode.com dans le navigateur de l'iPhone ou de l'iPad. Choisissez le Mac mini : son bureau s'affiche. Après un redémarrage, il faut ouvrir une session macOS une fois.",
      },
      {
        asks: "Pourquoi utiliser un Mac mini plutôt que mon ordinateur portable ?",
        answer:
          "Les tâches longues continuent portable fermé, vos fichiers personnels restent isolés et macOS offre Xcode et le simulateur iOS en local.",
      },
      {
        asks: "Faut-il un dongle HDMI dummy ?",
        answer:
          "Pas pour les agents, terminaux, Git ou localhost. Utile parfois pour garder une résolution de bureau actif sans écran.",
      },
      {
        asks: "Puis-je gérer mon Mac mini et mon portable ensemble ?",
        answer: "Oui, dans une même liste gratuite, et avec @ pour laisser un agent accéder à l'autre machine.",
      },
      {
        asks: "Puis-je piloter le simulateur iOS depuis Windows ou un iPad ?",
        answer: "Oui, via la MCP App iOS Simulator ouverte à côté du chat.",
      },
    ],
    cta: CTA,
  },
  "claude-code-auto-resume-after-limit": {
    title: "Limite d'utilisation Claude Code et Codex : reprise automatique",
    description:
      "Claude Code peut reprendre seul quand la limite d'utilisation se réinitialise. Comment l'activer, pourquoi il ne reprend pas toujours, le cas de la limite hebdomadaire, la solution pour Codex et le réglage depuis un téléphone.",
    headline: "Reprendre Claude Code et Codex après la limite d'utilisation",
    lead: "Claude Code sait le faire seul : depuis la version 2.1.234, il attend dans le terminal ouvert et reprend quand la limite se réinitialise. Dans Codex, nous n'avons pas trouvé cette option. Dans Veynode, c'est un seul interrupteur pour les deux, accessible aussi depuis le téléphone, sans fenêtre à garder ouverte.",
    disclosure:
      "Nous développons Veynode. Les informations sur Claude Code et Codex viennent de leur documentation officielle (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Ce qui reprend tout seul",
      label: "Ce qui reprend tout seul après une limite d'utilisation",
      names: ["Veynode", "Claude Code dans le terminal", "Claude Desktop", "Codex CLI"],
      rows: [
        [
          "Reprise après la réinitialisation",
          "Oui, une fois activée dans la conversation",
          ["Oui, par défaut depuis la 2.1.234", WAIT],
          ["Oui, avec une case à cocher sur la carte", LIMIT],
          ["Option introuvable ; elle est demandée", CODEX_ASKED],
        ],
        [
          "Réinitialisation dans plusieurs jours",
          "Le même interrupteur",
          ["Seulement si vous lancez l'attente", WAIT],
          "La documentation ne le dit pas",
          "–",
        ],
        [
          "Si vous fermez la fenêtre",
          "L'attente continue en arrière-plan",
          ["L'attente s'arrête avec Claude Code", WAIT],
          "La documentation ne le dit pas",
          "–",
        ],
        [
          "Si l'ordinateur était en veille",
          "Reprise au réveil",
          ["Après environ 30 minutes de veille, il faut appuyer sur Entrée", WAIT],
          "La documentation ne le dit pas",
          "–",
        ],
        ["Combien de fois de suite", "Trois", ["Trois", WAIT], "La documentation ne le dit pas", "–"],
        [
          "Réglage depuis le téléphone",
          "Oui",
          ["Pas avec Remote Control, seulement dans le terminal", WAIT],
          "La documentation ne le dit pas",
          "–",
        ],
      ],
    },
    setup: {
      heading: "Avec Veynode",
      steps: [
        "Installez Veynode sur l'ordinateur où se trouve Claude Code ou Codex, puis ouvrez une conversation.",
        "Quand l'agent atteint sa limite, une carte indique l'heure de réinitialisation. Activez l'interrupteur de la carte ; il est désactivé au départ.",
        "Pour envoyer une autre consigne, écrivez-la puis choisissez Send later → When the limit resets dans le menu +.",
        "Vous pouvez fermer la page. Veynode attend en arrière-plan et l'envoie à l'heure prévue.",
      ],
      outro: "Sur le téléphone, la même carte s'affiche et s'utilise de la même façon.",
      picture: {
        shows: "home",
        says: "Les conversations Claude Code et Codex de tous vos ordinateurs, dans une seule liste",
      },
    },
    more: [
      {
        heading: "Pourquoi Claude Code ne reprend pas",
        intro:
          "Vérifiez que claude --version indique au moins 2.1.234 et que « Continue automatically at usage limit » est activé dans /config. Sinon, la cause est souvent l'une de celles-ci :",
        items: [
          [
            "Le terminal a été fermé.",
            "L'attente ne recommence pas avec claude --resume. Envoyez un message pour reprendre.",
          ],
          ["C'est une session en arrière-plan ou claude -p.", "L'attente n'y existe pas."],
          [
            "Vous passez par Remote Control.",
            "Quelqu'un doit lancer /rate-limit-options dans le terminal de cet ordinateur.",
          ],
          [
            "C'est la limite hebdomadaire.",
            "À plus de 24 heures de la réinitialisation, lancez /rate-limit-options et choisissez « Wait here, then continue automatically ».",
          ],
          [
            "Il attend une autorisation.",
            "Claude Code pose ses questions comme d'habitude et s'arrête jusqu'à votre réponse.",
          ],
          [
            "Vous utilisez une clé API.",
            "La facturation se fait à l'usage : il n'y a pas de réinitialisation à attendre.",
          ],
        ],
      },
      {
        heading: "Dans Codex, sans Veynode",
        intro:
          "Regardez l'heure de réinitialisation avec /status, puis lancez codex resume --last à ce moment-là. Vous pouvez aussi laisser une commande patienter. Celle-ci, pour Mac, attend trois heures puis reprend la dernière session de ce dossier.",
        command: "caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'",
        items: [
          [
            "Attention aux droits.",
            "Elle s'exécute sans rien demander, avec les droits de codex exec dans vos réglages.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "L'interrupteur n'apparaît que si l'agent indique l'heure de réinitialisation. Tous ne le font pas.",
        "L'ordinateur doit être allumé et éveillé à ce moment-là. Sinon, la reprise se fait au réveil.",
        "Si l'agent demande une autorisation la nuit, il attend votre réponse.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-laptop-closed", "Claude Code continue-t-il si le PC portable est fermé ?"],
      ["/fr/claude-code-on-phone", "Claude Code depuis un téléphone"],
      ["/fr/codex-from-phone", "Codex depuis un téléphone"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Claude Code reprend-il automatiquement après la limite ?",
        answer:
          "Oui, depuis la version 2.1.234, dans une session de terminal ouverte avec un abonnement claude.ai. Pas dans les sessions en arrière-plan, ni avec claude -p ou une clé API. À plus de 24 heures de la réinitialisation, lancez l'attente avec /rate-limit-options.",
      },
      {
        asks: "Codex reprend-il automatiquement après la limite ?",
        answer:
          "Au 28 décembre 2026, nous n'avons pas trouvé cette option dans la documentation d'OpenAI, et la demande sur GitHub est toujours ouverte. Vous pouvez reprendre à la main avec codex resume, ou activer l'interrupteur dans Veynode.",
      },
      {
        asks: "Est-ce un moyen de contourner la limite ?",
        answer:
          "Non, cela ne donne pas plus d'utilisation. L'agent attend la réinitialisation, puis consomme le nouveau quota, même pendant votre sommeil.",
      },
      {
        asks: "Comment le désactiver dans Claude Code ?",
        answer:
          "Appuyez sur Échap dans un champ vide pour annuler une attente. Pour le désactiver complètement, ouvrez /config et désactivez « Continue automatically at usage limit ».",
      },
    ],
    cta: CTA,
  },
  "claude-code-laptop-closed": {
    title: "Claude Code continue-t-il quand le PC portable est fermé ?",
    description:
      "Capot fermé, l'ordinateur se met en veille, et Claude Code comme Codex s'arrêtent. Ce qui se passe quand on ferme le terminal, le capot ou l'ordinateur, et trois façons de les laisser tourner, même 24/7.",
    headline: "Claude Code continue-t-il si le PC portable est fermé ?",
    lead: "Sur ce portable, non. Sans réglage particulier, il se met en veille quand on ferme le capot, et Claude Code ou Codex reste à l'arrêt jusqu'au réveil. Pour que le travail continue, lancez l'agent là où rien ne se met en veille : dans le cloud, ou sur un autre ordinateur à vous qui reste allumé, accessible depuis le portable et le téléphone.",
    disclosure:
      "Nous développons Veynode, qui sert à la deuxième solution. Les informations sur les autres outils viennent de leur documentation officielle (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Ce qui se passe selon ce que vous fermez",
      label: "Ce que fait l'agent quand on ferme le terminal, le capot ou l'ordinateur",
      names: ["Veynode", "claude dans le terminal", "claude --bg", "Claude Code dans le cloud"],
      rows: [
        [
          "Vous fermez le terminal ou la page",
          "Continue",
          ["S'arrête", AGENTS],
          ["Continue", AGENTS],
          ["Continue", CLOUD],
        ],
        [
          "Vous fermez le portable",
          "En pause jusqu'au réveil",
          "En pause jusqu'au réveil",
          ["En pause jusqu'au réveil", AGENTS],
          ["Continue", CLOUD],
        ],
        [
          "Vous éteignez l'ordinateur",
          "S'arrête ; la conversation est conservée",
          "S'arrête",
          ["S'arrête", AGENTS],
          ["Continue", CLOUD],
        ],
        [
          "Où il travaille",
          "Sur votre ordinateur, avec ses fichiers et ses programmes",
          "Sur votre ordinateur",
          "Sur votre ordinateur",
          ["Sur les serveurs d'Anthropic, avec une copie depuis GitHub", CLOUD],
        ],
        ["Agents", "Claude Code, Codex, OpenCode et d'autres", "Claude Code", "Claude Code", "Claude Code"],
      ],
      note: "Codex a aussi un cloud : selon OpenAI, une tâche peut y continuer pendant que votre ordinateur est en veille.",
    },
    setup: {
      heading: "Sur un ordinateur qui reste allumé, avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Prenez un ordinateur qui peut rester allumé : un Mac mini, un vieux PC sous Linux ou un serveur loué. Installez-y Claude Code ou Codex et connectez-vous.",
        "Sur Mac ou Linux, y compris en SSH, lancez la commande ci-dessus, puis vn login. Sur Windows 11, installez Veynode depuis le Microsoft Store.",
        "Ouvrez app.veynode.com sur le portable et démarrez une conversation sur cet ordinateur.",
        "Fermez le portable. L'agent continue, et vous retrouvez la même conversation sur le téléphone.",
      ],
      outro:
        "Tant qu'un agent travaille, Veynode empêche la mise en veille automatique de cet ordinateur. Dans Settings → Computers, Prevent sleep peut aussi être réglé sur Always.",
      picture: { shows: "home", says: "Les conversations de tous vos ordinateurs, y compris celui qui reste allumé" },
    },
    more: [
      {
        heading: "Si vous n'avez que ce portable",
        intro: "Empêchez sa mise en veille. Laissez-le sur un bureau et non dans un sac, car il chauffe.",
        items: [
          [
            "Capot ouvert et branché.",
            "Veynode empêche la veille tant qu'un agent travaille. Dans un simple terminal sur Mac, lancez caffeinate -i claude.",
          ],
          ["MacBook fermé.", "Branchez-le sur secteur, avec un écran externe, un clavier et une souris."],
          [
            "PC portable Windows fermé.",
            "Panneau de configuration → Options d'alimentation → Choisir l'action qui suit la fermeture du capot : réglez « Sur secteur » sur « Ne rien faire ».",
          ],
          [
            "PC portable Linux fermé.",
            "Mettez HandleLidSwitch=ignore dans logind.conf et redémarrez. GNOME ou KDE peuvent avoir leur propre réglage en plus.",
          ],
        ],
      },
      {
        heading: "Tâches à heure fixe",
        intro: "Là aussi, tout dépend de l'ordinateur éveillé à ce moment-là.",
        items: [
          [
            "Claude Desktop :",
            "une tâche locale ne s'exécute que si l'application est ouverte et l'ordinateur éveillé ; une tâche dans le cloud, même ordinateur éteint.",
          ],
          ["Codex :", "une tâche qui utilise des fichiers locaux exige l'ordinateur allumé et l'application ouverte."],
          [
            "Veynode :",
            "dans Scheduled, vous choisissez l'ordinateur, le dossier et l'agent. Une exécution manquée pendant la veille est rattrapée une fois au réveil.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "Veynode ne peut ni garder éveillé un portable fermé, ni réveiller un ordinateur en veille.",
        "Si l'agent demande une autorisation, il attend votre réponse. Le téléphone peut vous prévenir.",
        "Après le redémarrage d'un Mac, quelqu'un doit ouvrir sa session une fois avant que Veynode se relance.",
      ],
    },
    moreLinks: [
      ["/fr/mac-mini-server", "Contrôler un Mac mini à distance"],
      ["/fr/claude-code-auto-resume-after-limit", "Reprise automatique après la limite"],
      ["/fr/claude-code-on-phone", "Claude Code depuis un téléphone"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Claude Code continue-t-il si je ferme mon PC portable ?",
        answer:
          "Pas sur ce portable : il se met en veille et Claude Code s'arrête jusqu'au réveil. Une session dans le cloud continue, tout comme Claude Code sur un autre ordinateur qui reste allumé.",
      },
      {
        asks: "Codex continue-t-il si je ferme mon PC portable ?",
        answer:
          "En local, non, pour la même raison. Selon OpenAI, une tâche dans le cloud peut continuer pendant la veille. La CLI Codex sur un ordinateur qui reste allumé continue aussi.",
      },
      {
        asks: "caffeinate fonctionne-t-il capot fermé ?",
        answer:
          "Non. caffeinate -i empêche la veille due à l'inactivité. Fermer le capot met quand même le Mac en veille.",
      },
      {
        asks: "Et si je verrouille seulement l'écran ?",
        answer:
          "Tout continue tant que l'ordinateur n'est pas en veille. Un écran verrouillé ou éteint n'arrête pas un agent.",
      },
      {
        asks: "Comment faire tourner Claude Code 24/7 ?",
        answer:
          "Sur un ordinateur toujours allumé, comme un Mac mini, un vieux PC sous Linux ou un serveur loué, que vous retrouvez depuis le portable ou le téléphone. Les limites de votre abonnement ne changent pas.",
      },
    ],
    cta: CTA,
  },
  "antigravity-from-phone": {
    title: "Contrôler Google Antigravity depuis un mobile, même en France",
    description:
      "Trois façons de contrôler Antigravity depuis un téléphone : l'application de Google, indisponible dans l'UE et en Suisse, Remote Control dans le navigateur, ou Veynode. Ce qu'il faut pour chacune, et que faire si l'ordinateur n'apparaît pas.",
    headline: "Contrôler Google Antigravity depuis un téléphone",
    lead: "Google a une application, Antigravity Mobile, mais ne la propose pas dans l'UE, au Royaume-Uni ni en Suisse. Depuis la France, utilisez son Remote Control dans le navigateur du téléphone. Choisissez Veynode pour réunir Antigravity, Claude Code et Codex dans une seule liste, et voir tout l'écran de l'ordinateur sur le téléphone.",
    disclosure:
      "Nous développons Veynode. Les informations sur Antigravity viennent de la documentation de Google (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Les trois méthodes comparées",
      label: "Trois façons de contrôler Antigravity depuis un téléphone",
      names: ["Veynode", "Antigravity Mobile", "Remote Control dans le navigateur"],
      rows: [
        [
          "Téléphones",
          "iPhone et Android, dans le navigateur",
          ["Android 14 ou iOS 26, ou plus récent", AG_MOBILE],
          ["Tous ceux qui ont un navigateur", AG_REMOTE],
        ],
        [
          "Dans l'UE, au Royaume-Uni, en Suisse",
          "Oui",
          ["L'application n'y est pas proposée", AG_MOBILE],
          ["Google indique que le web y est pris en charge", AG_MOBILE],
        ],
        [
          "Sur l'ordinateur",
          "Veynode et la CLI Antigravity",
          ["L'application ou la CLI Antigravity, avec Remote Control activé", AG_REMOTE],
          ["Idem", AG_REMOTE],
        ],
        [
          "Ce qui doit rester ouvert",
          "Rien : Veynode tourne en arrière-plan",
          ["L'application ou le terminal ; rien avec agy remote-control start", AG_REMOTE],
          ["Idem", AG_REMOTE],
        ],
        [
          "Vous prévient quand il attend",
          "Oui, depuis l'écran d'accueil",
          ["Oui", AG_REMOTE],
          ["Oui, depuis l'écran d'accueil", AG_REMOTE],
        ],
        [
          "Autres agents",
          "Claude Code, Codex, OpenCode et d'autres, dans la même liste",
          "Antigravity seulement",
          "Antigravity seulement",
        ],
        ["Agents dans le cloud", "Non", ["Oui, Remote Agents", AG_CLOUD], ["Oui, Remote Agents", AG_CLOUD]],
        ["Tout l'écran de l'ordinateur", "Oui", "La documentation ne le dit pas", "La documentation ne le dit pas"],
      ],
    },
    setup: {
      heading: "Avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Installez la CLI Antigravity sur l'ordinateur et connectez-vous avec agy login.",
        "Créez un compte gratuit sur app.veynode.com.",
        "Sur Mac ou Linux, lancez la commande ci-dessus, puis vn login. Sur Windows 11, installez Veynode depuis le Microsoft Store et connectez-vous.",
        "Ouvrez app.veynode.com sur le téléphone, connectez-vous et ajoutez-le à l'écran d'accueil.",
        "Appuyez sur New, puis choisissez l'ordinateur, le dossier et Antigravity.",
      ],
      outro: "Le code reste sur votre ordinateur, et les échanges entre vos appareils sont chiffrés de bout en bout.",
      picture: { shows: "home", says: "Les agents de tous vos ordinateurs, dans une seule liste" },
    },
    more: [
      {
        heading: "Avec Remote Control de Google",
        intro: "Antigravity suffit, sans rien installer d'autre.",
        items: [
          [
            "Dans l'application de bureau :",
            "ouvrez Settings → Environments et activez Enable Remote Control. Avec Antigravity Mobile, scannez le QR code affiché.",
          ],
          [
            "Sans l'application mobile :",
            "ouvrez le tableau de bord Remote Control de Google dans le navigateur du téléphone, avec le même compte Google.",
          ],
          [
            "Avec la CLI seule :",
            "tapez /remote-control dans une session. Pour joindre l'ordinateur sans terminal ouvert, lancez une fois agy remote-control start.",
          ],
        ],
      },
      {
        heading: "Si l'ordinateur n'apparaît pas",
        intro: "Selon Google, vérifiez ces points :",
        items: [
          ["Réglage.", "Enable Remote Control est activé sur l'ordinateur."],
          ["Réseau et veille.", "L'ordinateur est connecté à Internet et n'est pas en veille."],
          ["Compte.", "Le téléphone et l'ordinateur utilisent le même compte Google."],
          [
            "Terminal.",
            "La connexion ouverte par /remote-control se ferme avec le terminal ; celle d'agy remote-control start reste active.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "Veynode utilise la CLI Antigravity, pas l'application ni l'éditeur. Les Remote Agents du cloud de Google n'y sont pas.",
        "L'ordinateur doit être allumé et éveillé. Un portable fermé se met en veille.",
        "Veynode est une application web, absente de l'App Store et de Google Play.",
        "Les Mac à processeur Intel ne sont pas pris en charge.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-on-phone", "Claude Code depuis un téléphone"],
      ["/fr/codex-from-phone", "Codex depuis un téléphone"],
      ["/fr/remote-desktop", "Contrôler un PC ou un Mac depuis un téléphone"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Existe-t-il une application mobile Antigravity ?",
        answer:
          "Oui, Antigravity Mobile, depuis décembre 2026, à partir d'Android 14 ou d'iOS 26. Google ne la propose pas dans l'Espace économique européen, au Royaume-Uni ni en Suisse.",
      },
      {
        asks: "Comment utiliser Antigravity sur mobile en France ?",
        answer:
          "Dans le navigateur : activez Remote Control sur l'ordinateur et ouvrez le tableau de bord de Google sur le téléphone, ou utilisez la CLI Antigravity dans Veynode. Aucune des deux solutions ne demande d'application à télécharger.",
      },
      {
        asks: "Peut-on contrôler Antigravity sur un serveur Linux ?",
        answer:
          "Oui. Google propose agy remote-control start, qui démarre avec le système sous Linux. Avec Veynode, installez la CLI Antigravity et Veynode sur le serveur. Aucun environnement de bureau n'est nécessaire.",
      },
      {
        asks: "Veynode utilise-t-il mon forfait Google ?",
        answer:
          "Oui. Il lance la CLI Antigravity que vous avez installée, avec sa propre connexion. Les limites de votre forfait ne changent pas.",
      },
    ],
    cta: CTA,
  },
  "claude-code-linux-app": {
    title: "Claude Code et Codex sous Linux : applis pour Ubuntu, Fedora, Arch",
    description:
      "Existe-t-il une application de bureau Claude Code ou Codex pour Linux ? Les distributions prises en charge par Claude Desktop, l'application ChatGPT et Veynode, ce qui manque sous Linux, et la solution pour un serveur sans écran.",
    headline: "Claude Code et Codex sous Linux, avec une interface graphique",
    lead: "Les deux ont désormais une application officielle pour Linux. Pour Claude sous Ubuntu ou Debian, prenez Claude Desktop, en bêta. Pour Codex sous Ubuntu, Debian, Fedora ou Arch, l'application ChatGPT, en préversion. Prenez Veynode pour Claude Code sous Fedora ou Arch, pour réunir les deux agents, ou pour un serveur sans écran.",
    disclosure:
      "Nous développons Veynode. Les informations sur Claude Desktop et ChatGPT viennent de leur documentation officielle (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Les trois applications comparées",
      label: "Trois applications pour les agents de code sous Linux",
      names: ["Veynode", "Claude Desktop", "ChatGPT"],
      rows: [
        [
          "Distributions",
          "Celles qui ont glibc, comme Ubuntu, Debian, Fedora et Arch",
          ["Ubuntu 22.04 et Debian 12 ou plus récent ; ni Fedora ni Arch", CLAUDE_LINUX],
          ["Ubuntu 24.04 et 26.04, Debian 13, Fedora 43 et 44, Arch", CHATGPT_LINUX],
        ],
        ["Agents", "Claude Code, Codex, OpenCode, Antigravity et d'autres", "Claude Code", "Codex"],
        [
          "Ce que c'est",
          "Une page dans le navigateur, ou une fenêtre à part",
          ["Application de bureau, en bêta", CLAUDE_LINUX],
          ["Application de bureau, en préversion", CHATGPT_LINUX],
        ],
        [
          "Serveur sans écran",
          "S'installe dessus et s'ouvre de partout",
          ["En SSH, depuis l'application d'un autre ordinateur", CLAUDE_SSH],
          ["En SSH, depuis l'application d'un autre ordinateur", CHATGPT_REMOTE],
        ],
        [
          "Les agents utilisent d'autres logiciels",
          "Oui, avec X11",
          ["Pas encore sous Linux", CLAUDE_LINUX],
          ["Pas encore sous Linux", CHATGPT_LINUX],
        ],
        [
          "Depuis un téléphone",
          "Oui",
          ["Claude Code, avec Remote Control", REMOTE_CONTROL],
          ["Le guide d'OpenAI cite Mac et Windows", CHATGPT_REMOTE],
        ],
      ],
    },
    setup: {
      heading: "Installer Veynode sous Linux",
      command: SHELL_LINE,
      steps: [
        "Installez la CLI de Claude Code ou de Codex et connectez-vous.",
        "Lancez la commande ci-dessus. C'est la même pour toutes les distributions, en x64 et arm64.",
        "Ouvrez l'adresse affichée. Pour une fenêtre à part, lancez vn desktop.",
        "Cliquez sur New, puis choisissez le dossier et l'agent.",
        "Pour y accéder depuis d'autres appareils, créez un compte gratuit sur app.veynode.com et lancez vn login.",
      ],
      outro:
        "Sur un seul ordinateur, aucun compte n'est nécessaire. À côté de chaque conversation : Git, terminaux, fichiers et pages web créées par l'agent.",
      picture: { shows: "desk", says: "Tout le bureau d'un ordinateur sur le téléphone" },
    },
    more: [
      {
        heading: "Quelle application pour votre distribution",
        intro: "",
        items: [
          ["Ubuntu et Debian.", "Les trois, avec une version récente."],
          ["Linux Mint.", "Absente des listes officielles, mais basée sur Ubuntu."],
          ["Fedora.", "L'application ChatGPT pour Codex. Pour Claude Code, la CLI ou Veynode."],
          ["Arch et CachyOS.", "L'application ChatGPT prend en charge Arch. Pour Claude Code, la CLI ou Veynode."],
          ["Alpine.", "Aucune des trois : Veynode a besoin de glibc et Alpine utilise musl."],
        ],
      },
      {
        heading: "Sur un serveur sans écran",
        intro: "Tout se fait en SSH.",
        items: [
          [
            "Installation.",
            "Lancez la même commande, puis vn login. Ouvrez la page indiquée sur n'importe quel appareil pour ajouter le serveur à votre compte.",
          ],
          [
            "Utilisation.",
            "Démarrez des conversations depuis le portable ou le téléphone. Elles continuent après la déconnexion.",
          ],
          [
            "Après la fermeture de session.",
            "Si Veynode prévient qu'il s'arrêtera, lancez une fois la commande loginctl qu'il affiche.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "Voir tout l'écran depuis un autre appareil demande X11. Les versions récentes de GNOME, comme dans Fedora 43 et Ubuntu 26.04, n'ont plus de session X11.",
        "À partir d'Ubuntu 24.04, le navigateur fourni avec Veynode peut demander une autorisation, une seule fois. Veynode affiche la commande.",
        "Les distributions sans glibc ne sont pas prises en charge.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-on-phone", "Claude Code depuis un téléphone"],
      ["/fr/codex-from-phone", "Codex depuis un téléphone"],
      ["/fr/claude-code-laptop-closed", "Claude Code continue-t-il si le PC portable est fermé ?"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Claude Desktop existe-t-il pour Linux ?",
        answer:
          "Oui, en bêta, à partir d'Ubuntu 22.04 et de Debian 12, avec Claude Code intégré. Pour Fedora, Arch et les autres, Anthropic renvoie vers la CLI.",
      },
      {
        asks: "Existe-t-il une application Codex pour Linux ?",
        answer:
          "Oui. Codex se trouve dans l'application de bureau ChatGPT, en préversion pour Ubuntu 24.04 et 26.04, Debian 13, Fedora 43 et 44, et Arch.",
      },
      {
        asks: "Peut-on installer Claude Desktop sous Fedora ou Arch ?",
        answer:
          "Au 28 décembre 2026, Anthropic ne prend en charge que les distributions basées sur Debian ; les autres paquets viennent de tiers. Vous pouvez aussi utiliser la CLI Claude Code, seule ou dans Veynode.",
      },
      {
        asks: "Est-ce que cela fonctionne avec Wayland ?",
        answer:
          "Les conversations, les terminaux, Git et les pages web de Veynode, oui. Seuls l'affichage et le contrôle de tout l'écran depuis un autre appareil demandent X11.",
      },
    ],
    cta: CTA,
  },
  "claude-code-codex-on-server": {
    title: "Claude Code et Codex sur un serveur : SSH, VPS, téléphone",
    description:
      "Utilisez Claude Code et Codex sur un VPS ou votre serveur, depuis un portable ou un téléphone : tmux, Remote Control, l'application ChatGPT et Veynode comparés, avec des solutions pour SSH, les images à coller et Codex qui ne se connecte pas.",
    headline: "Claude Code et Codex sur un serveur, depuis un portable ou un téléphone",
    lead: "Si vous aimez le terminal, SSH et tmux suffisent. Pour Claude Code seul, Remote Control d'Anthropic marche aussi sur un serveur. Pour Codex, l'application mobile d'OpenAI passe par un Mac ou un PC Windows. Veynode s'installe sur le serveur même, avec les deux agents, et s'ouvre dans n'importe quel navigateur.",
    disclosure:
      "Nous développons Veynode. Les informations sur les autres viennent de la documentation d'Anthropic et d'OpenAI (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Les quatre méthodes comparées",
      label: "Quatre façons d'utiliser des agents de code sur un serveur",
      names: ["Veynode", "SSH et tmux", "Claude Code seul", "Application ChatGPT en SSH"],
      rows: [
        [
          "Agents",
          "Claude Code, Codex, OpenCode et d'autres, dans une liste",
          "Tous ceux qui marchent dans un terminal",
          "Claude Code",
          "Codex",
        ],
        [
          "Depuis un téléphone",
          "Oui, dans le navigateur",
          "Avec une application SSH, dans un terminal",
          ["Oui, avec Remote Control", RC],
          ["Seulement via un Mac ou un PC Windows où l'application ChatGPT est ouverte", CHATGPT_REMOTE],
        ],
        [
          "Quand vous vous déconnectez",
          "Il continue",
          "Il continue, dans tmux",
          ["Il continue ; lancez Remote Control dans tmux", RC_LIMITS],
          "Le guide ne le dit pas",
        ],
        [
          "Ports et VPN",
          "Rien à ouvrir",
          "Le serveur doit être joignable en SSH",
          ["Rien pour Remote Control ; SSH pour Claude Desktop", RC],
          ["Le serveur doit être joignable en SSH", CHATGPT_SSH],
        ],
        [
          "Coller une image",
          "Oui, dans le message",
          "Échoue souvent : le serveur n'a pas votre presse-papiers",
          "Oui, dans l'application Claude",
          "Le guide ne le dit pas",
        ],
      ],
    },
    setup: {
      heading: "Avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Sur le serveur, installez la CLI de Claude Code ou de Codex et connectez-vous. Pour Codex sans navigateur : codex login --device-auth.",
        "Toujours en SSH, lancez la commande ci-dessus.",
        "Lancez ensuite vn login. Il affiche une page à ouvrir sur n'importe quel appareil, pour créer un compte gratuit et ajouter le serveur.",
        "Ouvrez app.veynode.com sur le portable ou le téléphone, appuyez sur New, puis choisissez le serveur, le dossier et l'agent.",
      ],
      outro:
        "Vous pouvez fermer la connexion SSH. Si Veynode prévient qu'il s'arrêtera à la fermeture de session, lancez une fois la commande loginctl qu'il affiche.",
      picture: { shows: "home", says: "Un serveur et d'autres ordinateurs dans une seule liste" },
    },
    more: [
      {
        heading: "Avec SSH et tmux",
        intro: "Connectez-vous au serveur et ouvrez une session qui reste active :",
        command: "tmux new -s work",
        items: [
          ["Démarrer.", "Lancez-y claude ou codex."],
          ["Quitter.", "Appuyez sur Ctrl+B, puis sur D. Le travail continue."],
          ["Revenir.", "Lancez tmux attach -t work, aussi depuis une application SSH sur le téléphone."],
          ["Dans l'application Claude.", "Lancez claude remote-control dans cette session tmux."],
        ],
      },
      {
        heading: "Si coller une image en SSH ne marche pas",
        intro:
          "Ctrl+V lit le presse-papiers de l'ordinateur où tourne Claude Code. En SSH, c'est le serveur, alors que votre capture est sur le portable.",
        items: [
          [
            "Copier le fichier.",
            "Lancez scp shot.png you@server:/tmp/ sur le portable, puis écrivez /tmp/shot.png dans le message.",
          ],
          [
            "Écrire depuis un navigateur ou une application.",
            "Dans Veynode, collez l'image dans le message : elle part avec lui sur le serveur. Depuis le téléphone, vous pouvez ajouter une photo.",
          ],
        ],
      },
      {
        heading: "Si Codex ne se connecte pas en SSH",
        intro: "Quand l'application ChatGPT n'atteint pas le serveur, vérifiez dans l'ordre, selon le guide d'OpenAI :",
        items: [
          ["SSH.", "La commande ssh doit marcher dans un terminal de l'ordinateur qui a l'application."],
          [
            "La configuration.",
            "Le serveur doit avoir sa propre entrée dans ~/.ssh/config. Les entrées avec des jokers sont ignorées.",
          ],
          [
            "Codex sur le serveur.",
            "Il doit être installé et connecté, et codex doit être dans le PATH du shell de connexion.",
          ],
        ],
      },
      {
        heading: "Avant de laisser un agent seul",
        intro: "",
        items: [
          ["Utilisateur.", "Donnez-lui le sien, pas root, avec les seules clés utiles."],
          ["SSH.", "N'acceptez que les clés, pas les mots de passe."],
          ["Git.", "Poussez souvent : c'est votre retour en arrière."],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "Veynode a besoin d'un Linux avec glibc, comme Ubuntu, Debian ou Fedora. Alpine ne convient pas.",
        "Un serveur sans bureau n'a pas d'écran à montrer. Conversations, terminaux, Git et pages web fonctionnent.",
        "Veynode est une application web, absente de l'App Store et de Google Play.",
      ],
    },
    moreLinks: [
      ["/fr/several-computers", "Continuer une conversation sur un autre ordinateur"],
      ["/fr/codex-from-phone", "Codex depuis un téléphone"],
      ["/fr/claude-code-laptop-closed", "Claude Code continue-t-il si le PC portable est fermé ?"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Peut-on utiliser Codex sur un serveur Linux depuis un téléphone, sans Mac ni PC au milieu ?",
        answer:
          "Avec Veynode, oui : il tourne sur le serveur et s'ouvre dans le navigateur du téléphone. L'application mobile ChatGPT se connecte à un Mac ou à un PC Windows, qui joint le serveur en SSH. Le support d'OpenAI a confirmé en octobre 2026 qu'il n'y a pas de connexion directe.",
      },
      {
        asks: "Combien de mémoire faut-il ?",
        answer:
          "Anthropic demande au moins 4 Go pour Claude Code, en x64 ou ARM64. Ajoutez ce qu'il faut pour vos builds et vos tests.",
      },
      {
        asks: "Claude Code s'arrête-t-il si SSH se coupe ?",
        answer:
          "Dans une session SSH ordinaire, oui : il se termine avec le terminal. Lancez-le dans tmux ou screen, ou dans Veynode, qui tourne en arrière-plan.",
      },
      {
        asks: "Comment se connecter sur un serveur sans navigateur ?",
        answer:
          "Claude Code affiche une adresse à ouvrir sur n'importe quel appareil, puis demande le code obtenu. Pour Codex, lancez codex login --device-auth, après avoir activé les codes d'appareil dans la sécurité de votre compte ChatGPT.",
      },
      {
        asks: "Faut-il un VPS ?",
        answer: "Non. Tout ordinateur qui reste allumé convient, comme un vieux portable sous Linux ou un Mac mini.",
      },
    ],
    cta: CTA,
  },
  "several-computers": {
    title: "Continuer Claude Code et Codex sur un autre ordinateur",
    description:
      "Comment reprendre une conversation Claude Code ou Codex sur un autre ordinateur ? Remote Control, Hand off de Codex, outils de synchronisation et Veynode comparés, avec les étapes pour déplacer une session à la main.",
    headline: "Continuer une conversation Claude Code ou Codex sur un autre ordinateur",
    lead: "Une conversation reste sur l'ordinateur où elle a commencé. Le plus simple pour la reprendre ailleurs est de l'ouvrir à distance, pas de la copier. Claude Code et Codex le font chacun pour leurs propres conversations. Veynode le fait pour les deux, avec tous vos ordinateurs dans une seule liste. Il peut aussi déplacer une conversation vers un autre ordinateur, avec vos modifications non commitées.",
    disclosure:
      "Nous développons Veynode. Les informations sur les autres viennent de la documentation d'Anthropic et d'OpenAI (consultée le 28 décembre 2026).",
    comparison: {
      heading: "Les quatre méthodes comparées",
      label: "Quatre façons de continuer une conversation sur un autre ordinateur",
      names: ["Veynode", "Claude Code", "Codex dans ChatGPT", "Outils de synchronisation"],
      rows: [
        [
          "Comment continuer",
          "Vous l'ouvrez depuis l'autre ordinateur, ou Continue on la déplace",
          ["Idem, avec Remote Control", RC],
          ["Idem, ou Hand off la déplace", HAND_OFF],
          "Ses fichiers sont copiés",
        ],
        [
          "Le premier ordinateur doit être allumé",
          "Oui ; plus après Continue on",
          ["Oui", RC],
          ["Oui ; plus après Hand off", CHATGPT_REMOTE],
          "Plus après la copie",
        ],
        [
          "Le code sur le second",
          "Pour Continue on seulement : un dépôt Git. S'il n'y est pas encore, il est apporté aussi",
          "Inutile",
          ["Pour Hand off seulement : le même dépôt Git", HAND_OFF],
          "Nécessaire, de préférence au même chemin",
        ],
        ["Agents", "Claude Code, Codex, OpenCode et d'autres, dans une liste", "Claude Code", "Codex", "Selon l'outil"],
        [
          "Ordinateurs",
          "Mac (Apple silicon), Windows 11, Linux",
          "Mac, Windows, Linux",
          ["Mac et Windows, les autres en SSH", CHATGPT_REMOTE],
          "Selon l'outil",
        ],
        ["Aussi depuis un téléphone", "Oui", ["Oui", RC], ["Oui", CHATGPT_REMOTE], "Non"],
      ],
    },
    setup: {
      heading: "Avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Créez un compte gratuit sur app.veynode.com, pour autant d'ordinateurs que vous voulez.",
        "Sur le premier, sous Mac ou Linux, lancez la commande ci-dessus, puis vn login. Sur Windows 11, installez Veynode depuis le Microsoft Store et connectez-vous.",
        "Faites de même sur les autres. Un serveur sans bureau convient aussi.",
        "Commencez une conversation sur un ordinateur, puis ouvrez la même sur un autre ou sur le téléphone.",
      ],
      outro:
        "L'agent continue là où se trouve le code, avec le forfait et les connexions de cet ordinateur. Les échanges entre vos appareils sont chiffrés de bout en bout.",
      picture: { shows: "home", says: "Les conversations de trois ordinateurs dans une liste" },
    },
    more: [
      {
        heading: "Déplacer une conversation avec Veynode",
        intro:
          "Quand vous voulez fermer le premier ordinateur ou continuer sur un autre. La conversation doit être dans un dépôt Git.",
        items: [
          [
            "Choisissez l'ordinateur.",
            "Dans le menu de la conversation, appuyez sur Continue on. Les deux doivent être allumés et en ligne pendant le déplacement.",
          ],
          [
            "Choisissez le dossier et l'agent.",
            "Ou gardez ceux qui sont proposés. Si le projet n'est pas encore sur cet ordinateur, il est apporté aussi.",
          ],
          [
            "Appuyez sur Move chat.",
            "Si l'agent travaille encore, le bouton indique Move when done et la conversation part d'elle-même ensuite.",
          ],
          [
            "Continuez là-bas.",
            "Vous retrouvez la conversation et vos modifications non commitées, et le premier ordinateur peut être éteint. Le même menu permet de la ramener. La fenêtre indique ce qui reste sur place, comme les très gros fichiers.",
          ],
        ],
      },
      {
        heading: "Déplacer une session Claude Code à la main",
        intro:
          "Sans Veynode, quand le premier ordinateur sera éteint ou remplacé. Trouvez-y le fichier de la session :",
        command: "ls -t ~/.claude/projects/*/*.jsonl",
        items: [
          ["Terminez d'abord la session.", "Apportez le code avec Git : le fichier ne le contient pas."],
          ["Gardez la même version.", "Le format du fichier change d'une version de Claude Code à l'autre."],
          [
            "Copiez et reprenez.",
            "Copiez le fichier, puis lancez claude --resume dans le dossier du projet, suivi du chemin complet du fichier.",
          ],
          ["Ne le publiez pas.", "Il contient tout ce qui a été dit et lu dans la session : pas de dépôt public."],
        ],
      },
      {
        heading: "Ce que vous avez aussi de chaque ordinateur",
        intro: "",
        items: [
          ["Des onglets à côté de la conversation.", "Terminaux, Git, fichiers et pages web de son localhost."],
          ["Tout son bureau.", "À voir et à utiliser, s'il en a un."],
          [
            "Ses logiciels, pour un agent d'un autre ordinateur.",
            "Nommez-le avec @ dans la conversation. L'agent vous demande d'abord.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Limites",
      items: [
        "Veynode ne synchronise en continu ni les conversations ni le code. Une conversation est sur un seul ordinateur à la fois, et si elle a changé des deux côtés, rien n'est fusionné.",
        "Un ordinateur doit être allumé et en ligne pour ouvrir ses conversations.",
        "Les Mac à processeur Intel et les Linux sans glibc, comme Alpine, ne sont pas pris en charge.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-codex-on-server", "Claude Code et Codex sur un serveur"],
      ["/fr/claude-code-laptop-closed", "Claude Code continue-t-il si le PC portable est fermé ?"],
      ["/fr/claude-code-on-phone", "Claude Code depuis un téléphone"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "Peut-on déplacer une conversation avec des modifications non commitées ?",
        answer:
          "Oui, avec Veynode, si la conversation est dans un dépôt Git. Dans son menu, appuyez sur Continue on, puis choisissez l'ordinateur. Les deux doivent être allumés pendant le déplacement ; ensuite, le premier peut être éteint.",
      },
      {
        asks: "Claude Code synchronise-t-il les sessions entre ordinateurs ?",
        answer:
          "Pas les sessions locales : elles restent dans le dossier .claude de l'ordinateur. Avec Remote Control, vous les ouvrez depuis un autre appareil tant que le premier est allumé. Les sessions cloud sont sur les serveurs d'Anthropic, donc sur tous vos appareils.",
      },
      {
        asks: "Codex synchronise-t-il les conversations entre ordinateurs ?",
        answer:
          "Une conversation locale reste sur son ordinateur. Dans l'application ChatGPT, vous pouvez l'ouvrir depuis un autre appareil, ou la déplacer avec Hand off vers un ordinateur connecté qui a le même dépôt Git.",
      },
      {
        asks: "Peut-on reprendre une session Claude Code commencée dans le terminal ?",
        answer:
          "Oui. Dans Veynode, appuyez sur New, puis sur Continue an earlier chat, et choisissez-la. Vous pourrez ensuite l'ouvrir sur vos autres appareils. Fermez-la d'abord dans le terminal, pour ne pas écrire à deux dedans.",
      },
      {
        asks: "Faut-il ouvrir un port ou installer un VPN ?",
        answer:
          "Pas avec Veynode. Chaque ordinateur se connecte lui-même à la passerelle, qui ne peut pas lire ce qu'elle transmet.",
      },
    ],
    cta: CTA,
  },
  "cmux-windows-linux": {
    title: "cmux sur Windows et Linux : état des lieux et alternatives",
    description:
      "L'application cmux n'existe que pour macOS. Windows a une liste d'attente, et Linux a npx cmux dans le terminal. Herdr, wmux et Veynode comparés : des alternatives qui marchent aujourd'hui sur Windows et Linux.",
    headline: "cmux sur Windows et Linux : ce qui existe et les alternatives",
    lead: "L'application de bureau cmux n'existe que pour macOS. Pour Windows, il n'y a encore rien à installer, seulement une liste d'attente. Sur Linux, vous pouvez lancer npx cmux, une version qui s'utilise dans le terminal. Le plus proche de cmux est Herdr ; si vous êtes surtout sur Windows, regardez aussi wmux. Si vous préférez des discussions, à reprendre dans le navigateur du téléphone, prenez Veynode.",
    disclosure:
      "Nous développons Veynode. Les informations sur les autres viennent de leurs sites et de leurs dépôts (consultés le 28 décembre 2026).",
    comparison: {
      heading: "Ce qui marche sur Windows et Linux",
      label: "Alternatives à cmux pour Windows et Linux, comparées",
      names: ["Veynode", "Herdr", "wmux", "cmux lui-même"],
      rows: [
        [
          "Windows",
          "Windows 11",
          ["Oui, x64", HERDR],
          ["Windows 10 et 11", WMUX],
          ["Pas encore ; il y a une liste d'attente", CMUX_LINUX],
        ],
        [
          "Linux",
          "Oui, x64 et ARM64",
          ["Oui, x64 et ARM64", HERDR],
          ["Versions expérimentales", WMUX],
          ["npx cmux, dans le terminal ; liste d'attente pour l'application", CMUX_TUI],
        ],
        [
          "Comment on travaille",
          "Des discussions, avec terminaux, Git, fichiers et pages web en onglets",
          ["Chaque agent dans son propre terminal", HERDR],
          ["Des terminaux côte à côte, avec un worktree Git par tâche", WMUX],
          ["Terminaux, discussions et onglets de navigateur", CMUX_SITE],
        ],
        [
          "Depuis un téléphone",
          "Dans n'importe quel navigateur",
          ["Applications iPhone et Android", HERDR_MOBILE],
          ["Application iPhone", WMUX],
          ["Application iPhone, reliée à votre Mac", CMUX_IOS],
        ],
        ["Licence", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
      ],
    },
    setup: {
      heading: "Avec Veynode",
      command: SHELL_LINE,
      steps: [
        "Installez la CLI de Claude Code ou de Codex et connectez-vous.",
        "Sur Windows 11, installez Veynode depuis le Microsoft Store. Sur Linux, lancez la commande ci-dessus.",
        "Créez un compte gratuit sur app.veynode.com. Sur Linux, lancez ensuite vn login ; sur Windows, connectez-vous dans l'application.",
        "Appuyez sur New, puis choisissez l'ordinateur, le dossier et l'agent. Sur le téléphone, ouvrez la même adresse et continuez.",
      ],
      outro:
        "Les onglets peuvent être divisés : jusqu'à quatre volets à côté de la discussion. Quand un agent a besoin de vous, une notification arrive sur l'ordinateur et sur le téléphone.",
      picture: { shows: "home", says: "Des discussions de Windows, Linux et Mac dans une seule liste" },
    },
    more: [
      {
        heading: "cmux dans le terminal sous Linux",
        intro: "cmux publie sur npm une version pour le terminal, pour Linux en x64 et ARM64. Il faut Node.js :",
        command: "npx cmux",
        items: [
          ["Voir les raccourcis.", "Appuyez sur Ctrl+B, puis sur le point d'interrogation."],
          ["Quitter sans arrêter.", "Appuyez sur Ctrl+B, puis sur D."],
          [
            "cmux Browser est autre chose.",
            "Sur cmux.com/linux, il s'agit d'un navigateur avec des agents, en version nightly expérimentale. Ce n'est pas l'application Mac portée sur Linux.",
          ],
        ],
      },
      {
        heading: "Lequel choisir",
        intro: "",
        items: [
          [
            "Herdr :",
            "le plus proche de cmux. De vrais terminaux, tous les agents dans une barre latérale, sur les trois systèmes.",
          ],
          [
            "wmux :",
            "vous êtes surtout sur Windows et voulez mener plusieurs tâches de front, chacune dans son worktree, puis choisir les modifications à garder.",
          ],
          [
            "tmux ou psmux :",
            "il vous faut seulement diviser l'écran et retrouver vos sessions après une déconnexion. psmux est un tmux natif pour Windows.",
          ],
          ["cmux :", "vous avez aussi un Mac. Il peut ouvrir des espaces de travail sur des machines Linux en SSH."],
          [
            "Veynode :",
            "vous préférez les discussions au terminal, avez plusieurs ordinateurs sous des systèmes différents ou travaillez souvent au téléphone.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Les limites de Veynode",
      items: [
        "Ce n'est pas un émulateur de terminal : il ne lit pas la configuration de Ghostty et ne se pilote pas par commandes comme cmux.",
        "Il lui faut Windows 11, ou un Linux avec glibc. Alpine ne marche pas.",
        "C'est une application web, absente de l'App Store et de Google Play.",
      ],
    },
    moreLinks: [
      ["/fr/claude-code-linux-app", "Claude Code et Codex sous Linux"],
      ["/fr/claude-code-codex-on-server", "Claude Code et Codex sur un serveur"],
      ["/fr/several-computers", "Reprendre une discussion sur un autre ordinateur"],
    ],
    faqHeading: "Questions fréquentes",
    faqs: [
      {
        asks: "cmux existe-t-il pour Windows ?",
        answer:
          "Au 28 décembre 2026, non. Vous pouvez vous inscrire sur la liste d'attente de cmux.com. La demande sur GitHub, la numéro 1012, est toujours ouverte, sans date annoncée.",
      },
      {
        asks: "cmux marche-t-il sous Linux ?",
        answer:
          "L'application Mac, non. La version pour le terminal, oui, avec npx cmux, en x64 et ARM64. L'application Mac peut aussi se connecter à des machines Linux en SSH.",
      },
      {
        asks: "Peut-on utiliser cmux dans WSL ?",
        answer:
          "WSL contient un Linux : vous pouvez donc essayer npx cmux. cmux ne cite pas WSL parmi les systèmes pris en charge, et nous ne l'avons pas testé.",
      },
      {
        asks: "Veynode peut-il remplacer cmux ?",
        answer:
          "Cela dépend. Pour mener plusieurs agents à la fois, recevoir des notifications et garder terminaux et pages web à côté, oui. Si vous cherchez un terminal natif et rapide, prenez Herdr ou wmux.",
      },
    ],
    cta: CTA,
  },
};
