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

const CTA = {
  openApp: "app.veynode.com öffnen",
  installGuide: "Schritt-für-Schritt-Anleitung (Mac / Windows / Linux)",
};

export const DE_PAGES: LocalizedPages = {
  "remote-desktop": {
    title: "PC oder Mac vom Handy steuern, ohne App · Veynode",
    description:
      "PC oder Mac vom Handy aus steuern: im Browser auf iPhone, iPad oder Android, ohne App und ohne Portfreigabe. Mit Touchpad unter dem Bild, Esc- und Strg-Taste und Ende-zu-Ende-Verschlüsselung, kostenlos und Open Source.",
    headline: "PC oder Mac vom Handy steuern",
    lead: "Öffne den Desktop deines Mac-, Windows- oder Linux-Rechners im Handy-Browser und steuere ihn von unterwegs. Unter dem Bild liegt bei Veynode ein Touchpad mit Esc, Strg und Pfeiltasten. Alles ist Ende-zu-Ende-verschlüsselt, und Claude Code oder Codex stehen direkt daneben. Teste es hier live.",
    hero: "desktop",
    facts: [
      { title: "Ohne App-Installation", text: "Einfach in Safari oder Chrome öffnen, Rechner antippen und loslegen." },
      {
        title: "Touchpad & Sondertasten",
        text: "Dein Finger verdeckt nichts. Esc, Ctrl, Pfeiltasten und Pinch-Zoom sind direkt dabei.",
      },
      {
        title: "Jederzeit übernehmen",
        text: "Nutzt ein Agent den Desktop, pausiert er sofort, sobald du das Touchpad berührst.",
      },
      {
        title: "E2EE & Self-Hosting",
        text: "Keine Telemetrie, kein VPN nötig — eigenes Gateway mit einem Befehl startbar.",
      },
    ],
    gestures: {
      heading: "Warum ein Touchpad auf dem Smartphone besser funktioniert",
      intro:
        "Veynode zeigt den Bildschirm oben und das Touchpad darunter. So verdeckt dein Finger niemals kleine Fenster-Schaltflächen. Unten liegen die fehlenden Tasten: Esc, Ctrl und Pfeile.",
      items: [
        ["Zeiger bewegen", "Ein Finger auf dem Touchpad — schnelleres Wischen bewegt weiter"],
        ["Klick", "Direkt aufs Bild tippen oder aufs Touchpad am Zeiger"],
        ["Rechtsklick", "Mit zwei Fingern tippen"],
        ["Scrollen", "Zwei Finger oder den Ball halten und schieben"],
        ["Ziehen", "Tippen und sofort bewegen"],
        ["Zoomen", "Mit zwei Fingern aufziehen"],
        ["Mac-Spaces wechseln", "Drei Finger nach oben oder zur Seite"],
      ],
      foot: "Auf einem anderen Rechner geht es noch direkter: normale Maus und Tastatur funktionieren auch im Vollbild.",
    },
    comparison: {
      heading: "Im Vergleich mit anderen Remote-Desktop-Tools",
      label: "Veynode im Vergleich zu Chrome Remote Desktop, RustDesk und VNC",
      names: ["Veynode", "Chrome Remote Desktop", "RustDesk", "VNC / Bildschirmfreigabe"],
      rows: [
        [
          "Auf dem Smartphone",
          "Browser-Web-App mit Touchpad darunter, kein App Store",
          ["Mobile App mit Touchpad-Modus", CHROME],
          ["Mobile App", RUSTDESK],
          "VNC-Client-App",
        ],
        ["Coding-Agents neben dem Bild", "Ja: Claude Code, Codex, Terminals, Git & localhost", "Nein", "Nein", "Nein"],
        ["Übernahme bei Agent-Nutzung", "Ja: Touchpad berühren und der Agent pausiert", "Nein", "Nein", "Nein"],
        [
          "Netzwerk & Relay",
          "E2EE-Gateway inklusive oder Self-Hosting mit 1 Befehl",
          "Google-Relay",
          "Öffentliches oder eigenes Relay",
          "Meist VPN wie Tailscale nötig",
        ],
        ["Open Source & Telemetrie", "AGPL-3.0, keine Telemetrie", "Proprietär", "AGPL-3.0", "Je nach Client"],
      ],
    },
    setup: {
      heading: "In 3 Schritten eingerichtet",
      command: SHELL_LINE,
      steps: [
        "Erstelle ein kostenloses Konto auf app.veynode.com und führe den Befehl oben auf Mac oder Linux aus (Windows 11 über den Microsoft Store).",
        "Einmalig am Rechner: Auf Mac in Veynode → Settings → Computers Bedienungshilfen und Bildschirmaufnahme erlauben. Windows braucht nichts extra, Linux benötigt X11 / Xorg.",
        "Öffne app.veynode.com im Smartphone-Browser, melde dich an und tippe auf deinen Rechner.",
      ],
      outro:
        "Veynode sammelt keinerlei Nutzungsdaten oder Absturzberichte. Bild, Eingaben und Chats sind Ende-zu-Ende-verschlüsselt — das Gateway kann nichts mitlesen.",
    },
    limits: {
      heading: "Aktuelle Grenzen",
      items: [
        "Nach einem Neustart muss sich einmal lokal angemeldet werden (Login- und FileVault-Bildschirm werden nicht gezeigt).",
        "Unter Windows werden Administrator-Dialoge (UAC) remote nicht angezeigt.",
        "Linux Wayland wird noch nicht unterstützt (bitte X11 / Xorg wählen; Terminals und Agents laufen auch ohne Desktop).",
        "Nur Apple-silicon-Macs (macOS 13+), keine Intel-Macs; Linux benötigt glibc (kein Alpine).",
        "Für das Mikrofon muss auf Mac und Windows zuerst in Settings ein Treiber installiert werden.",
      ],
    },
    moreLinks: [
      ["/de/agent-remote-desktop", "Remote Desktop für Coding-Agents"],
      ["/de/claude-code-on-phone", "Claude Code auf dem Smartphone"],
      ["/de/mac-mini-server", "Headless Mac mini für Claude Code"],
      ["/self-hosting", "Gateway mit einem Befehl selbst hosten"],
      ["/compare", "Veynode vs. Orca vs. T3 Code"],
      ["/privacy", "Datenschutz (keine Telemetrie)"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Warum gibt es ein Touchpad unter dem Bildschirm statt nur Direkt-Touch?",
        answer:
          "Desktop-Buttons sind für Finger zu klein und werden beim Tippen verdeckt. Mit dem Touchpad darunter bleibt der gesamte Bildschirm sichtbar und Esc, Ctrl sowie Pfeiltasten sind direkt griffbereit.",
      },
      {
        asks: "Wie sicher ist der Zugriff über den Browser?",
        answer:
          "Bild, Tastatureingaben und Chats werden Ende-zu-Ende-verschlüsselt. Das Relay-Gateway sieht nur Verbindungsmetadaten, keine Inhalte. Mit einem Befehl lässt sich das Gateway zudem komplett selbst hosten.",
      },
      {
        asks: "Muss ich Ports öffnen oder Tailscale einrichten?",
        answer:
          "Nein. Jeder Rechner verbindet sich ausgehend mit dem verschlüsselten Gateway — ganz ohne Portweiterleitung oder VPN.",
      },
      {
        asks: "Was passiert bei gesperrtem oder schlafendem Rechner?",
        answer:
          "Ein gesperrter Mac lässt sich vom Smartphone entsperren. Ein Windows-PC auch, wenn du das vorher in Settings einschaltest, aber nicht mit der Version aus dem Microsoft Store. Schlafende Rechner sind nicht erreichbar; während ein Agent arbeitet, verhindert Veynode den Ruhezustand automatisch.",
      },
    ],
    cta: CTA,
  },
  "agent-remote-desktop": {
    title: "Remote Desktop für Coding-Agents (Claude Code & Codex) · Veynode",
    description:
      "Wenn Claude Code oder Codex an einem OAuth-Login, Systemdialog oder einer nativen App hängt, übernimmst du in Veynode direkt den Desktop im Browser — oder lässt Agents per @ Apps auf einem anderen Rechner bedienen.",
    headline: "Remote Desktop für Coding-Agents",
    lead: "Sobald Claude Code oder Codex auf einen OAuth-Login, ein System-Popup oder eine native GUI-App trifft, wechselst du in Veynode direkt auf den Desktop — oder nennst einen anderen Rechner mit @ und siehst dem Agent live zu. Unten kannst du es direkt testen.",
    hero: "across",
    tryLabel: "Befehl wählen oder @ im Eingabefeld tippen:",
    walls: {
      heading: "Wo reiner Chat und SSH nicht weiterkommen",
      intro: "Antworten unterwegs zu lesen ist einfach — schwierig wird es bei grafischen Oberflächen:",
      items: [
        ["OAuth-Logins, 2FA und CAPTCHAs:", "wenn der Agent einen Browser öffnet und du dich selbst anmelden musst."],
        ["macOS- und Windows-Dialoge:", "Berechtigungs- oder Schlüsselbundfenster blockieren den nächsten Schritt."],
        ["Remote-Modus vergessen:", "Claude Code läuft zu Hause ohne /remote-control im Terminal."],
        [
          "Native Desktop-Apps & Simulatoren:",
          "Ein localhost-Tunnel hilft bei Web, nicht bei SwiftUI, Electron oder Unity.",
        ],
        [
          "Übergabe bei Computer Use:",
          "Live zusehen und sofort über das Touchpad übernehmen, wenn ein Klick danebengeht.",
        ],
      ],
    },
    comparison: {
      heading: "Drei Wege für Desktop-Aufgaben unterwegs",
      label: "Veynode im Vergleich zu Remote Control mit Chrome Remote Desktop und SSH mit VNC",
      names: ["Veynode", "Remote Control + Chrome Remote Desktop", "SSH + VNC"],
      rows: [
        ["Apps auf dem Smartphone", "1 Browser-Web-App", "2 getrennte Apps", "SSH-App + VNC-App"],
        [
          "Bei Login oder Popup",
          "Benachrichtigung antippen, direkt im Desktop-Tab",
          "App wechseln und Fenster suchen",
          "VPN starten, VNC öffnen und suchen",
        ],
        ["Geteilte Steuerung mit Agents", "Ja: berühren pausiert den Agent automatisch", "Nein", "Nein"],
        ["Apps auf anderem Rechner per @", "Ja: fragt vorher um Erlaubnis", "Nein", "Nein"],
        [
          "Remote-Session vergessen",
          "Veynode läuft bereits im Hintergrund",
          "Erst per Remote Desktop starten",
          "Erst per SSH tmux starten",
        ],
        ["Netzwerk", "E2EE-Gateway inklusive oder Self-Hosting", "Anbieter-Relays", "VPN wie Tailscale nötig"],
      ],
    },
    setup: {
      heading: "Einrichtung",
      steps: [
        "Kostenloses Konto auf app.veynode.com anlegen und beliebig viele Rechner verbinden.",
        "Auf jedem Mac in Veynode → Settings → Computers Bedienungshilfen und Bildschirmaufnahme freigeben (Windows und Linux X11 brauchen nichts extra).",
        "Auf Smartphone, iPad oder Laptop app.veynode.com öffnen: Desktop-Tab zur Übernahme öffnen oder im Chat @ tippen, um einen anderen Rechner einzubinden.",
      ],
      outro:
        "Agents greifen nie ungefragt auf andere Rechner zu. Bei @ fragt der Agent zuerst um Erlaubnis, und du siehst seinen Zeiger live neben dem Chat.",
      picture: { shows: "desk", says: "Voller Desktop direkt neben dem Agent-Chat" },
    },
    limits: {
      heading: "Aktuelle Grenzen",
      items: [
        "Nach einem Neustart ist eine einmalige lokale Anmeldung nötig.",
        "Windows-UAC-Dialoge werden nicht remote angezeigt.",
        "Linux Wayland ist noch nicht unterstützt (X11 / Xorg nutzen).",
        "Intel-Macs werden nicht unterstützt (nur Apple silicon).",
      ],
    },
    moreLinks: [
      ["/de/remote-desktop", "Live-Touchpad im Browser testen"],
      ["/de/mac-mini-server", "Headless Mac mini mit Claude Code"],
      ["/ios-simulator-remote", "iOS-Simulator remote im Browser"],
      ["/de/claude-code-on-phone", "Claude Code auf dem Smartphone"],
      ["/compare", "Veynode vs. Orca vs. T3 Code"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Wie erledige ich unterwegs einen OAuth-Login oder Passkey-Prompt?",
        answer:
          "Öffne den Desktop-Tab in Veynode auf deinem Smartphone, melde dich über das Touchpad im Browser an und kehre anschließend in den Chat-Tab zurück.",
      },
      {
        asks: "Was, wenn ich /remote-control vor dem Losgehen vergessen habe?",
        answer:
          "Veynode läuft als Hintergrunddienst. Du kannst jederzeit den Desktop öffnen, einen neuen Chat starten oder eine lokale Sitzung fortsetzen.",
      },
      {
        asks: "Steuert ein Agent einen anderen Rechner ohne Nachfrage?",
        answer: "Nein. Bei @ fragt er vorher um Erlaubnis und pausiert sofort, sobald du eingreifst.",
      },
      {
        asks: "Geht das auch nur für den Xcode-iOS-Simulator?",
        answer:
          "Ja. Installiere die iOS-Simulator-MCP-App im Marketplace, um nur den Simulator neben dem Chat zu streamen.",
      },
    ],
    cta: CTA,
  },
  "claude-code-on-phone": {
    title: "Claude Code vom Handy steuern: 3 Wege im Vergleich · Veynode",
    description:
      "Claude Code vom Handy steuern: Remote Control, SSH mit tmux oder Veynode. Was jeder Weg braucht, wie du ihn einrichtest, ob er mit API-Key geht und was beim Schließen des Terminals passiert. Für iPhone und Android.",
    headline: "Claude Code vom Handy steuern",
    lead: "Claude Code läuft weiter auf deinem Rechner. Am Handy siehst du den Stand, gibst Aktionen frei und schreibst neue Anweisungen. Drei Wege gibt es: Remote Control für einen Rechner mit Claude-Abo, SSH mit tmux für Terminal-Fans, und Veynode für mehrere Rechner, Codex, API-Keys, die localhost-Vorschau und den ganzen Desktop.",
    disclosure:
      "Wir entwickeln Veynode. Angaben zu Remote Control und Codex stammen aus den offiziellen Dokumentationen (Stand Dezember 2026).",
    comparison: {
      heading: "Die drei Wege im Vergleich",
      label: "Drei Wege für Claude Code auf dem Smartphone",
      names: ["Veynode", "Remote Control", "SSH und tmux"],
      rows: [
        ["Was du siehst", "Chats mit localhost, Git, Terminals und Desktop", "Nur den Chat", "Ein Terminal"],
        ["Agents", "Claude Code, Codex, OpenCode u. a. in einer Liste", "Nur Claude Code", "Alle CLI-Agents"],
        [
          "Voraussetzung",
          "Veynode & kostenloses Konto (mit API-Key)",
          ["Pro/Max/Ultra/Team/Enterprise (kein API-Key)", REMOTE_CONTROL],
          "SSH-Server, SSH-App & VPN wie Tailscale",
        ],
        [
          "Beim Schließen des Terminals",
          "Agents laufen weiter",
          ["Session geht offline", `${REMOTE_CONTROL}#limitations`],
          "Läuft in tmux weiter",
        ],
        [
          "Push bei Warten auf Freigabe",
          "Ja (auf dem Home-Bildschirm)",
          ["Ja", `${REMOTE_CONTROL}#mobile-push-notifications`],
          "Nicht integriert",
        ],
        ["Kompletter Desktop", "Ja (mit Touchpad)", "Nein", "Nein"],
        ["Mehrere Rechner", "Alle in einer Liste", "Einzelne Sessions", "Eine Verbindung je Rechner"],
      ],
    },
    setup: {
      heading: "Mit Veynode einrichten",
      command: SHELL_LINE,
      steps: [
        "Kostenloses Konto auf app.veynode.com erstellen.",
        "Auf Mac oder Linux den Befehl oben ausführen und mit vn login verbinden (Windows 11 über den Microsoft Store).",
        "Auf dem Smartphone app.veynode.com öffnen, anmelden und zum Home-Bildschirm hinzufügen.",
        "Unter Settings → Notifications Push-Mitteilungen aktivieren.",
        "New antippen, Rechner, Ordner und Claude Code oder Codex auswählen.",
      ],
      outro:
        "Code und Zugangsdaten bleiben auf deinem Rechner. Veynode belegt nur rund 87 MB (macOS, Dezember 2026), verschlüsselt Ende-zu-Ende und sammelt keine Telemetrie.",
      picture: { shows: "publish", says: "Freigaben für Claude Code direkt unterwegs erteilen" },
    },
    limits: {
      heading: "Grenzen im Alltag",
      items: [
        "Der Rechner muss eingeschaltet bleiben (ein zugeklappter Laptop schläft trotzdem).",
        "Kein App-Store-Download — Veynode ist eine Web-App (PWA).",
        "Lange Code-Reviews sind am großen Bildschirm angenehmer; das Smartphone eignet sich ideal für Freigaben und kurze Korrekturen.",
      ],
    },
    moreLinks: [
      ["/de/codex-from-phone", "Codex vom Handy steuern: 3 Wege"],
      ["/de/remote-desktop", "Remote Desktop mit Touchpad live testen"],
      ["/de/agent-remote-desktop", "Logins und Popups von Agents übernehmen"],
      ["/de/mac-mini-server", "Headless Mac mini als Agent-Server"],
      ["/localhost-on-phone", "5 Wege für localhost auf dem Handy"],
      ["/happy-coder-alternative", "Veynode vs. Happy Coder vs. VibeTunnel"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Funktioniert Veynode auch mit API-Keys?",
        answer: "Ja. Veynode nutzt die lokal installierte Claude-Code-CLI mit deinem vorhandenen Abo oder API-Key.",
      },
      {
        asks: "Läuft Codex in derselben App?",
        answer:
          "Ja. Claude Code, Codex und OpenCode stehen in einer gemeinsamen Liste mit denselben Benachrichtigungen.",
      },
      {
        asks: "Funktioniert es auf dem iPad?",
        answer:
          "Ja. Vom Safari-Home-Bildschirm aus zeigt Veynode Chat und Tabs nebeneinander und unterstützt Hardware-Tastaturen.",
      },
      {
        asks: "Kann ich eine im Terminal begonnene Sitzung fortsetzen?",
        answer:
          "Ja. Über New → Continue an earlier chat wählst du gespeicherte lokale Sessions aus (vorher im Terminal beenden).",
      },
    ],
    cta: CTA,
  },
  "codex-from-phone": {
    title: "Codex vom Handy steuern: Mac, Windows und Linux · Veynode",
    description:
      "Codex vom Handy steuern: ChatGPT-App, SSH mit tmux oder Veynode. Welche Rechner jeder Weg unterstützt, auch Linux-Server, wie du dein Handy verbindest und was du prüfst, wenn es nicht klappt.",
    headline: "Codex vom Handy steuern",
    lead: "Codex läuft weiter auf deinem Rechner. Am Handy siehst du den Stand, gibst Aktionen frei und schreibst neue Anweisungen. Mit der ChatGPT-Desktop-App auf Mac oder Windows ist die ChatGPT-App der einfachste Weg. Willst du einen Linux-Server direkt erreichen, nur die Codex-CLI nutzen oder auch Claude Code dabeihaben, nimm Veynode. Für Terminal-Fans gibt es SSH mit tmux.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zur ChatGPT-App stammen aus der Dokumentation von OpenAI (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Die drei Wege im Vergleich",
      label: "Drei Wege, Codex vom Handy zu steuern",
      names: ["Veynode", "ChatGPT-App", "SSH + tmux"],
      rows: [
        [
          "Unterstützte Rechner",
          "Mac (Apple silicon), Windows 11 und Linux, auch ohne Monitor",
          ["Mac und Windows mit der ChatGPT-Desktop-App", CODEX],
          "Jeder Rechner mit SSH-Zugang",
        ],
        [
          "Was auf den Rechner muss",
          "Veynode und die Codex-CLI",
          ["Die ChatGPT-Desktop-App; die CLI allein reicht nicht", CODEX],
          "SSH-Server, tmux und die Codex-CLI",
        ],
        [
          "Was laufen muss",
          "Nur der Rechner; Veynode läuft im Hintergrund",
          ["Rechner mit Internet und die Desktop-App", CODEX],
          "Der Rechner und die tmux-Sitzung",
        ],
        ["Meldet sich, wenn es dich braucht", "Ja", ["Ja", CODEX], "Nicht von selbst"],
        ["Andere Agents", "Claude Code, OpenCode u. a. in derselben Liste", "Nur Codex", "Alle im Terminal"],
      ],
    },
    setup: {
      heading: "Codex mit dem Handy verbinden",
      command: SHELL_LINE,
      steps: [
        "Installiere die Codex-CLI auf dem Rechner und melde dich an.",
        "Erstelle ein kostenloses Konto auf app.veynode.com.",
        "Mac oder Linux: Führe den Befehl oben aus und danach vn login. Windows 11: Installiere Veynode aus dem Microsoft Store und melde dich an.",
        "Öffne app.veynode.com am Handy, melde dich an und füge es zum Home-Bildschirm hinzu.",
        "Schalte unter Settings → Notifications Mitteilungen ein, tippe auf New und wähle Rechner, Ordner und Codex.",
      ],
      outro:
        "Codex bleibt das, was du installiert hast, mit deiner Anmeldung. Der Code bleibt auf deinem Rechner, die Verbindung ist Ende-zu-Ende-verschlüsselt.",
      picture: { shows: "home", says: "Codex- und Claude-Code-Chats aller Rechner in einer Liste" },
    },
    limits: {
      heading: "Grenzen",
      items: [
        "Der Rechner muss an sein. Solange ein Agent arbeitet, verhindert Veynode den Ruhezustand, aber ein zugeklappter Laptop schläft trotzdem.",
        "Veynode ist eine Web-App und nicht im App Store oder bei Google Play.",
        "Macs mit Intel-Prozessor werden nicht unterstützt.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-codex-on-server", "Claude Code und Codex auf dem Server"],
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
      ["/de/remote-desktop", "PC oder Mac vom Handy steuern"],
      ["/de/mac-mini-server", "Mac mini fernsteuern"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Kann ich Codex auf einem Linux-Server vom Handy steuern?",
        answer:
          "Mit Veynode ja: Installiere die Codex-CLI und Veynode auf dem Server, dann verbindet sich das Handy direkt, auch ohne Desktop-Umgebung. OpenAI nennt als steuerbare Rechner nur Mac und Windows mit der ChatGPT-Desktop-App; Linux lässt sich dort als SSH-Host hinzufügen.",
      },
      {
        asks: "Was tun, wenn sich das Handy nicht mit Codex verbindet?",
        answer:
          "Prüfe bei der ChatGPT-App, ob der Rechner wach und online ist, die Desktop-App läuft, „Allow other devices to connect“ eingeschaltet ist und beide Geräte dasselbe Konto und denselben Workspace nutzen. Hilft das nicht, kopple sie per QR-Code neu.",
      },
      {
        asks: "Brauche ich eine Portfreigabe oder ein VPN?",
        answer:
          "Mit Veynode nicht. Deine Geräte treffen sich über ein Gateway, das nur Verschlüsseltes weitergibt und das du auch selbst hosten kannst.",
      },
      {
        asks: "Kann ich Claude Code mitbenutzen?",
        answer: "Ja. Codex und Claude Code stehen in einer Liste, mit denselben Mitteilungen und Freigaben.",
      },
    ],
    cta: CTA,
  },
  "mac-mini-server": {
    title: "Mac mini fernsteuern: vom iPhone, iPad oder PC · Veynode",
    description:
      "Mac mini ohne Monitor fernsteuern: Desktop im Browser auf iPhone, iPad, Android oder Windows-PC, dazu Claude Code und Codex rund um die Uhr. Mit Ruhezustand, Berechtigungen, HDMI-Dummy und drei Wegen im Vergleich.",
    headline: "Mac mini fernsteuern, mit Claude Code und Codex darauf",
    lead: "Auch ohne Monitor lässt sich ein Mac mini fernsteuern: Du öffnest seinen Desktop im Browser auf iPhone, iPad oder einem anderen Rechner und erreichst dort auch Claude Code, Codex, localhost und den iOS-Simulator. Mit Veynode brauchst du dafür weder VPN noch Portfreigabe. Hier sind drei Wege im Vergleich und die Einrichtung Schritt für Schritt.",
    disclosure:
      "Wir entwickeln Veynode. Infos zu Remote Control stammen aus der Anthropic-Dokumentation (Dezember 2026).",
    comparison: {
      heading: "Drei Wege zum Mac mini",
      label: "Drei Wege für Agents auf einem Headless Mac mini",
      names: ["Veynode", "Tailscale, SSH und tmux", "Remote Control"],
      rows: [
        ["Agents", "Claude Code, Codex, OpenCode u. a.", "Alle CLI-Agents", ["Nur Claude Code", REMOTE_CONTROL]],
        [
          "Ansicht",
          "Chats, Terminals, Git, localhost, iOS-Simulator & Desktop",
          "Nur Terminal",
          ["Nur Chat", REMOTE_CONTROL],
        ],
        ["Netzwerk", "E2EE-Gateway inklusive / Self-Hosting", "Tailscale & SSH einrichten", "Keines"],
        [
          "Wenn dein Laptop zu ist",
          "Läuft auf dem Mac mini weiter",
          "Läuft in tmux weiter",
          ["Läuft bei offenem Terminal weiter", REMOTE_CONTROL],
        ],
        ["Ganzer Mac-Desktop", "Ja (mit Smartphone-Touchpad)", "Nein (zusätzlich VNC)", "Nein"],
        ["Benachrichtigungen", "Ja", "Nicht integriert", ["Ja", `${REMOTE_CONTROL}#mobile-push-notifications`]],
      ],
    },
    setup: {
      heading: "Mac mini einrichten",
      command: "sudo pmset -a sleep 0 displaysleep 10",
      steps: [
        "Ruhezustand in den Systemeinstellungen → Energie oder mit dem Befehl oben deaktivieren.",
        "Claude Code, Codex CLI und ggf. Xcode auf dem Mac mini installieren.",
        "Veynode mit curl -fsSL https://app.veynode.com/install.sh | sh installieren (läuft dauerhaft im Hintergrund).",
        "Kostenloses Konto auf app.veynode.com anlegen und vn login auf dem Mac mini ausführen.",
        "Für Remote Desktop einmalig Bedienungshilfen und Bildschirmaufnahme unter Settings → Computers erlauben.",
      ],
      outro: "Ohne Telemetrie, Ende-zu-Ende-verschlüsselt und mit einem Befehl selbst hostbar (`vn start --gateway`).",
      picture: { shows: "desk", says: "Headless Mac mini und Agents von überall erreichbar" },
    },
    limits: {
      heading: "Grenzen",
      items: [
        "Nur Apple silicon und macOS 13+ (keine Intel-Mac-minis).",
        "Nach einem Neustart ist einmaliges lokales Anmelden nötig.",
        "Geplante Aufgaben laufen erst, wenn sich jemand bei macOS angemeldet hat. Für Skripte, die vorher laufen müssen, nimm launchd.",
      ],
    },
    moreLinks: [
      ["/de/remote-desktop", "Remote Desktop mit Touchpad live testen"],
      ["/de/agent-remote-desktop", "Desktop-Übergabe für Coding-Agents"],
      ["/ios-simulator-remote", "Xcode-iOS-Simulator im Browser"],
      ["/de/claude-code-on-phone", "Claude Code auf dem Smartphone"],
      ["/self-hosting", "Gateway selbst hosten"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Wie steuere ich einen Mac mini vom iPhone oder iPad?",
        answer:
          "Installiere Veynode auf dem Mac mini, melde dich an und erlaube unter Settings → Computers Bedienungshilfen und Bildschirmaufnahme. Öffne dann app.veynode.com im Browser auf iPhone oder iPad und wähle den Mac mini: Du siehst und steuerst seinen Desktop. Nach einem Neustart musst du dich einmal bei macOS anmelden.",
      },
      {
        asks: "Warum ein Mac mini statt meines Laptops?",
        answer:
          "Lange Läufe laufen weiter, wenn dein Laptop zugeklappt ist, persönliche Daten bleiben getrennt und Xcode samt iOS-Simulator sind lokal verfügbar.",
      },
      {
        asks: "Brauche ich einen HDMI-Dummy-Stecker?",
        answer:
          "Nicht für Agents, Terminals, Git oder localhost. Für Remote Desktop ohne Monitor hilft oft ein virtuelles Display oder Dummy-Plug.",
      },
      {
        asks: "Kann ich Mac mini und Laptop gemeinsam verwalten?",
        answer: "Ja. Beide erscheinen kostenlos in einer Liste und können per @ von Agents aufeinander zugreifen.",
      },
      {
        asks: "Kann ich den iOS-Simulator von Windows oder iPad steuern?",
        answer: "Ja, über die iOS-Simulator-MCP-App direkt in einem Tab neben dem Chat.",
      },
    ],
    cta: CTA,
  },
  "claude-code-auto-resume-after-limit": {
    title: "Claude Code und Codex nach dem Limit-Reset automatisch fortsetzen",
    description:
      "Claude Code kann nach dem Reset des Nutzungslimits von selbst weitermachen. So schaltest du es ein, darum klappt es manchmal nicht, und so geht es beim Wochenlimit, in Codex und vom Handy aus.",
    headline: "Claude Code und Codex nach dem Limit automatisch fortsetzen",
    lead: "Claude Code kann das selbst: Seit Version 2.1.234 wartet es im offenen Terminal und macht weiter, sobald das Limit zurückgesetzt ist. In Codex haben wir keine solche Option gefunden. In Veynode ist es ein Schalter für beide, auch vom Handy aus und ohne offenes Fenster.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu Claude Code und Codex stammen aus deren offizieller Dokumentation (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Was von selbst weitermacht",
      label: "Was nach einem Nutzungslimit von selbst weitermacht",
      names: ["Veynode", "Claude Code im Terminal", "Claude Desktop", "Codex CLI"],
      rows: [
        [
          "Macht nach dem Reset weiter",
          "Ja, sobald du es im Chat einschaltest",
          ["Ja, seit 2.1.234 standardmäßig", WAIT],
          ["Ja, per Häkchen auf der Limit-Karte", LIMIT],
          ["Keine Option gefunden; gewünscht wird sie", CODEX_ASKED],
        ],
        [
          "Reset erst in Tagen (Wochenlimit)",
          "Derselbe Schalter",
          ["Nur wenn du das Warten selbst startest", WAIT],
          "Steht nicht in der Doku",
          "–",
        ],
        [
          "Wenn du das Fenster schließt",
          "Wartet im Hintergrund weiter",
          ["Mit Claude Code endet auch das Warten", WAIT],
          "Steht nicht in der Doku",
          "–",
        ],
        [
          "Wenn der Rechner beim Reset schlief",
          "Macht nach dem Aufwachen weiter",
          ["Nach mehr als etwa 30 Minuten Schlaf musst du Enter drücken", WAIT],
          "Steht nicht in der Doku",
          "–",
        ],
        ["Wie oft hintereinander", "Dreimal", ["Dreimal", WAIT], "Steht nicht in der Doku", "–"],
        [
          "Vom Handy einschalten",
          "Ja",
          ["Nicht über Remote Control, nur am Terminal", WAIT],
          "Steht nicht in der Doku",
          "–",
        ],
      ],
    },
    setup: {
      heading: "So geht es mit Veynode",
      steps: [
        "Installiere Veynode auf dem Rechner mit Claude Code oder Codex und starte einen Chat.",
        "Ist das Limit erreicht, zeigt eine Karte im Chat, wann es zurückgesetzt wird. Schalte dort „Continue at …“ ein; anfangs ist es aus.",
        "Willst du etwas anderes schicken, schreib es und wähle im Menü + Send later → When the limit resets.",
        "Die Seite kannst du schließen. Veynode wartet im Hintergrund und schickt es zur richtigen Zeit.",
      ],
      outro: "Auf dem Handy siehst du dieselbe Karte und bedienst sie genauso.",
      picture: { shows: "home", says: "Claude-Code- und Codex-Chats aller Rechner in einer Liste" },
    },
    more: [
      {
        heading: "Warum Claude Code nicht weitermacht",
        intro:
          "Prüfe, ob claude --version mindestens 2.1.234 anzeigt und in /config „Continue automatically at usage limit“ eingeschaltet ist. Sonst liegt es meist an einem dieser Punkte:",
        items: [
          [
            "Das Terminal wurde geschlossen.",
            "Mit claude --resume beginnt das Warten nicht von neuem. Schick eine Nachricht, dann geht es weiter.",
          ],
          ["Es ist eine Hintergrundsitzung oder claude -p.", "Dort gibt es kein Warten."],
          ["Du nutzt Remote Control.", "Jemand muss am Terminal dieses Rechners /rate-limit-options ausführen."],
          [
            "Es ist das Wochenlimit.",
            "Liegt der Reset mehr als 24 Stunden entfernt, wähle in /rate-limit-options „Wait here, then continue automatically“.",
          ],
          [
            "Es wartet auf eine Freigabe.",
            "Claude Code fragt weiter wie gewohnt und bleibt stehen, bis du antwortest.",
          ],
          ["Du nutzt einen API-Schlüssel.", "Dort zahlst du pro Anfrage, einen Reset gibt es nicht."],
        ],
      },
      {
        heading: "In Codex, ohne Veynode",
        intro:
          "Sieh mit /status nach, wann das Limit zurückgesetzt wird, und führe dann codex resume --last aus. Oder lass einen Befehl warten. Dieser ist für den Mac: Er wartet drei Stunden und setzt dann die letzte Sitzung in diesem Ordner fort.",
        command: "caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'",
        items: [
          [
            "Achte auf die Rechte.",
            "Der Befehl läuft ohne Rückfragen, mit den Rechten, die codex exec in deinen Einstellungen hat.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Den Schalter gibt es nur, wenn der Agent sagt, wann sein Limit zurückgesetzt wird. Das tut nicht jeder.",
        "Der Rechner muss dann an und wach sein. Sonst geht es weiter, sobald er aufwacht.",
        "Fragt der Agent nachts nach einer Freigabe, wartet er auf dich.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-laptop-closed", "Läuft Claude Code bei zugeklapptem Laptop weiter?"],
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
      ["/de/codex-from-phone", "Codex vom Handy steuern"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Macht Claude Code nach dem Limit-Reset automatisch weiter?",
        answer:
          "Ja, seit Version 2.1.234, in einer offenen Terminal-Sitzung mit claude.ai-Abo. In Hintergrundsitzungen, mit claude -p oder einem API-Schlüssel nicht. Liegt der Reset mehr als 24 Stunden entfernt, startest du das Warten mit /rate-limit-options.",
      },
      {
        asks: "Macht Codex nach dem Limit-Reset automatisch weiter?",
        answer:
          "Am 28. Dezember 2026 haben wir in der Dokumentation von OpenAI keine solche Option gefunden, und der Wunsch danach ist auf GitHub noch offen. Du kannst mit codex resume von Hand weitermachen oder in Veynode den Schalter einschalten.",
      },
      {
        asks: "Lässt sich das Limit damit umgehen?",
        answer:
          "Nein, mehr Nutzung gibt es dadurch nicht. Der Agent wartet auf den Reset und verbraucht dann das neue Kontingent, auch während du schläfst.",
      },
      {
        asks: "Wie schalte ich es in Claude Code ab?",
        answer:
          "Esc im leeren Eingabefeld bricht ein einzelnes Warten ab. Dauerhaft geht es in /config: Schalte „Continue automatically at usage limit“ aus.",
      },
    ],
    cta: CTA,
  },
  "claude-code-laptop-closed": {
    title: "Läuft Claude Code weiter, wenn der Laptop zugeklappt ist?",
    description:
      "Zugeklappt schläft der Laptop, und Claude Code und Codex stehen still. Was beim Schließen des Terminals, beim Zuklappen und beim Ausschalten passiert, und drei Wege, sie weiterlaufen zu lassen, auch 24/7.",
    headline: "Läuft Claude Code bei zugeklapptem Laptop weiter?",
    lead: "Auf diesem Laptop nicht. Wenn du nichts umgestellt hast, geht er beim Zuklappen in den Ruhezustand, und Claude Code oder Codex steht still, bis er aufwacht. Soll die Arbeit weitergehen, lass den Agent dort laufen, wo nichts schläft: in der Cloud oder auf einem anderen Rechner von dir, der an bleibt und den du mit Laptop und Handy erreichst.",
    disclosure:
      "Wir entwickeln Veynode, das für den zweiten Weg gedacht ist. Die Angaben zu den anderen stammen aus deren offizieller Dokumentation (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Was passiert, wenn du was schließt",
      label: "Was der Agent tut, wenn Terminal, Laptop oder Rechner aus sind",
      names: ["Veynode", "claude im Terminal", "claude --bg", "Claude Code in der Cloud"],
      rows: [
        [
          "Terminal oder Seite schließen",
          "Läuft weiter",
          ["Endet", AGENTS],
          ["Läuft weiter", AGENTS],
          ["Läuft weiter", CLOUD],
        ],
        [
          "Laptop zuklappen",
          "Steht still bis zum Aufwachen",
          "Steht still bis zum Aufwachen",
          ["Steht still bis zum Aufwachen", AGENTS],
          ["Läuft weiter", CLOUD],
        ],
        ["Rechner ausschalten", "Stoppt; der Chat bleibt", "Endet", ["Stoppt", AGENTS], ["Läuft weiter", CLOUD]],
        [
          "Wo es arbeitet",
          "Auf deinem Rechner, mit seinen Dateien und Programmen",
          "Auf deinem Rechner",
          "Auf deinem Rechner",
          ["Auf Servern von Anthropic, mit einer Kopie von GitHub", CLOUD],
        ],
        ["Agents", "Claude Code, Codex, OpenCode u. a.", "Claude Code", "Claude Code", "Claude Code"],
      ],
      note: "Auch Codex hat eine Cloud: Laut OpenAI kann eine Aufgabe dort weiterlaufen, während dein Rechner schläft.",
    },
    setup: {
      heading: "Auf einem Rechner, der an bleibt, mit Veynode",
      command: SHELL_LINE,
      steps: [
        "Nimm einen Rechner, der an bleiben kann: einen Mac mini, einen alten PC mit Linux oder einen gemieteten Server. Installiere dort Claude Code oder Codex und melde dich an.",
        "Mac oder Linux, auch über SSH: Führe den Befehl oben aus und danach vn login. Windows 11: Installiere Veynode aus dem Microsoft Store.",
        "Öffne app.veynode.com auf dem Laptop und starte einen Chat auf diesem Rechner.",
        "Klapp den Laptop zu. Der Agent arbeitet weiter, und derselbe Chat ist auf dem Handy.",
      ],
      outro:
        "Solange ein Agent arbeitet, verhindert Veynode dort den automatischen Ruhezustand. Unter Settings → Computers lässt sich Prevent sleep auch auf Always stellen.",
      picture: { shows: "home", says: "Die Chats aller Rechner, auch von dem, der an bleibt" },
    },
    more: [
      {
        heading: "Wenn du nur diesen Laptop hast",
        intro: "Dann halte ihn wach. Lass ihn auf dem Tisch und nicht in der Tasche, denn er wird warm.",
        items: [
          [
            "Aufgeklappt und am Strom.",
            "Veynode verhindert den Ruhezustand, solange ein Agent arbeitet. Nur im Terminal startest du auf dem Mac mit caffeinate -i claude.",
          ],
          ["MacBook zugeklappt.", "Schließ Strom, einen externen Monitor, Tastatur und Maus an."],
          [
            "Windows-Laptop zugeklappt.",
            "Systemsteuerung → Energieoptionen → Auswählen, was beim Zuklappen des Computers geschehen soll: „Netzbetrieb“ auf „Nichts unternehmen“ stellen.",
          ],
          [
            "Linux-Laptop zugeklappt.",
            "Setze HandleLidSwitch=ignore in logind.conf und starte neu. GNOME oder KDE können dazu eine eigene Einstellung haben.",
          ],
        ],
      },
      {
        heading: "Aufgaben zu festen Zeiten",
        intro: "Auch hier zählt, welcher Rechner dann wach ist.",
        items: [
          [
            "Claude Desktop:",
            "Eine lokale Aufgabe läuft nur, wenn die App offen und der Rechner wach ist, eine in der Cloud auch bei ausgeschaltetem Rechner.",
          ],
          ["Codex:", "Braucht eine Aufgabe lokale Dateien, müssen Rechner und App laufen."],
          [
            "Veynode:",
            "Unter Scheduled wählst du Rechner, Ordner und Agent. Was im Schlaf verpasst wurde, wird nach dem Aufwachen einmal nachgeholt.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Veynode kann einen zugeklappten Laptop nicht wach halten und keinen schlafenden Rechner wecken.",
        "Fragt ein Agent nach einer Freigabe, wartet er auf deine Antwort. Das Handy kann dich benachrichtigen.",
        "Nach dem Neustart eines Mac muss sich jemand einmal anmelden, bevor Veynode wieder läuft.",
      ],
    },
    moreLinks: [
      ["/de/mac-mini-server", "Mac mini fernsteuern"],
      ["/de/claude-code-auto-resume-after-limit", "Nach dem Limit automatisch fortsetzen"],
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Läuft Claude Code weiter, wenn ich den Laptop zuklappe?",
        answer:
          "Auf diesem Laptop nicht: Er schläft, und Claude Code steht still, bis er aufwacht. Eine Cloud-Sitzung läuft weiter, ebenso Claude Code auf einem anderen Rechner, der an bleibt.",
      },
      {
        asks: "Läuft Codex weiter, wenn ich den Laptop zuklappe?",
        answer:
          "Lokal aus demselben Grund nicht. Laut OpenAI kann eine Cloud-Aufgabe weiterlaufen, während der Rechner schläft. Die Codex-CLI auf einem Rechner, der an bleibt, läuft ebenfalls weiter.",
      },
      {
        asks: "Hilft caffeinate bei zugeklapptem MacBook?",
        answer:
          "Nein. caffeinate -i verhindert nur den Ruhezustand bei Untätigkeit. Beim Zuklappen schläft der Mac trotzdem.",
      },
      {
        asks: "Und wenn nur der Bildschirm gesperrt ist?",
        answer:
          "Dann läuft es weiter, solange der Rechner nicht schläft. Ein gesperrter oder dunkler Bildschirm hält keinen Agent an.",
      },
      {
        asks: "Wie lasse ich Claude Code 24/7 laufen?",
        answer:
          "Auf einem Rechner, der immer an ist, etwa einem Mac mini, einem alten PC mit Linux oder einem gemieteten Server. Du erreichst ihn mit Laptop oder Handy. Die Limits deines Abos bleiben gleich.",
      },
    ],
    cta: CTA,
  },
  "antigravity-from-phone": {
    title: "Google Antigravity vom Handy steuern, auch in Deutschland",
    description:
      "Drei Wege, Antigravity vom Handy zu steuern: die App von Google, die es in der EU und der Schweiz nicht gibt, Remote Control im Browser und Veynode. Was jeder Weg braucht und was hilft, wenn dein Rechner fehlt.",
    headline: "Google Antigravity vom Handy steuern",
    lead: "Google hat eine App dafür, Antigravity Mobile, bietet sie aber in der EU, in Großbritannien und in der Schweiz nicht an. Von dort nutzt du Googles Remote Control im Browser des Handys. Nimm Veynode, wenn Antigravity mit Claude Code und Codex in einer Liste stehen soll und du auch den ganzen Bildschirm des Rechners am Handy brauchst.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu Antigravity stammen aus der Dokumentation von Google (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Die drei Wege im Vergleich",
      label: "Drei Wege, Antigravity vom Handy zu steuern",
      names: ["Veynode", "Antigravity Mobile", "Remote Control im Browser"],
      rows: [
        [
          "Handys",
          "iPhone und Android, im Browser",
          ["Ab Android 14 oder iOS 26", AG_MOBILE],
          ["Jedes mit Browser", AG_REMOTE],
        ],
        [
          "In der EU, Großbritannien und der Schweiz",
          "Ja",
          ["Die App gibt es dort nicht", AG_MOBILE],
          ["Laut Google wird das Web dort unterstützt", AG_MOBILE],
        ],
        [
          "Was auf den Rechner muss",
          "Veynode und die Antigravity-CLI",
          ["Antigravity-App oder CLI, mit Remote Control", AG_REMOTE],
          ["Dasselbe", AG_REMOTE],
        ],
        [
          "Was offen bleiben muss",
          "Nichts, Veynode läuft im Hintergrund",
          ["App oder Terminal; mit agy remote-control start nichts", AG_REMOTE],
          ["Dasselbe", AG_REMOTE],
        ],
        [
          "Meldet sich, wenn es dich braucht",
          "Ja, vom Home-Bildschirm aus",
          ["Ja", AG_REMOTE],
          ["Ja, vom Home-Bildschirm aus", AG_REMOTE],
        ],
        [
          "Andere Agents",
          "Claude Code, Codex, OpenCode u. a. in derselben Liste",
          "Nur Antigravity",
          "Nur Antigravity",
        ],
        ["Agents in der Cloud", "Nein", ["Ja, Remote Agents", AG_CLOUD], ["Ja, Remote Agents", AG_CLOUD]],
        ["Der ganze Bildschirm des Rechners", "Ja", "Steht nicht in der Doku", "Steht nicht in der Doku"],
      ],
    },
    setup: {
      heading: "So geht es mit Veynode",
      command: SHELL_LINE,
      steps: [
        "Installiere die Antigravity-CLI auf dem Rechner und melde dich mit agy login an.",
        "Erstelle ein kostenloses Konto auf app.veynode.com.",
        "Mac oder Linux: Führe den Befehl oben aus und danach vn login. Windows 11: Installiere Veynode aus dem Microsoft Store und melde dich an.",
        "Öffne app.veynode.com am Handy, melde dich an und füge es zum Home-Bildschirm hinzu.",
        "Tippe auf New und wähle Rechner, Ordner und Antigravity.",
      ],
      outro:
        "Der Code bleibt auf deinem Rechner, und die Verbindung zwischen deinen Geräten ist Ende-zu-Ende-verschlüsselt.",
      picture: { shows: "home", says: "Die Agents aller Rechner in einer Liste" },
    },
    more: [
      {
        heading: "Mit Remote Control von Google",
        intro: "Dafür brauchst du nur Antigravity.",
        items: [
          [
            "In der Desktop-App:",
            "Öffne Settings → Environments und schalte Enable Remote Control ein. Mit Antigravity Mobile scannst du dort den QR-Code.",
          ],
          [
            "Ohne Handy-App:",
            "Öffne Googles Remote-Control-Dashboard im Browser des Handys, mit demselben Google-Konto.",
          ],
          [
            "Nur mit der CLI:",
            "Gib in einer Sitzung /remote-control ein. Soll der Rechner auch ohne offenes Terminal erreichbar sein, führe einmal agy remote-control start aus.",
          ],
        ],
      },
      {
        heading: "Wenn dein Rechner nicht erscheint",
        intro: "Laut Google solltest du das hier prüfen:",
        items: [
          ["Schalter.", "Enable Remote Control ist auf dem Rechner eingeschaltet."],
          ["Netz und Ruhezustand.", "Der Rechner ist online und schläft nicht."],
          ["Konto.", "Handy und Rechner nutzen dasselbe Google-Konto."],
          [
            "Terminal.",
            "Eine Verbindung über /remote-control endet mit dem Terminal, die über agy remote-control start bleibt.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Veynode nutzt die Antigravity-CLI, nicht die App oder den Editor. Remote Agents in Googles Cloud sind nicht dabei.",
        "Der Rechner muss an und wach sein. Ein zugeklappter Laptop schläft.",
        "Veynode ist eine Web-App und nicht im App Store oder bei Google Play.",
        "Macs mit Intel-Prozessor werden nicht unterstützt.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
      ["/de/codex-from-phone", "Codex vom Handy steuern"],
      ["/de/remote-desktop", "PC oder Mac vom Handy steuern"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Gibt es eine Antigravity-App fürs Handy?",
        answer:
          "Ja, Antigravity Mobile, seit Dezember 2026, ab Android 14 oder iOS 26. Im Europäischen Wirtschaftsraum, in Großbritannien und in der Schweiz bietet Google sie nicht an.",
      },
      {
        asks: "Wie nutze ich Antigravity in Deutschland vom Handy?",
        answer:
          "Im Browser: Schalte am Rechner Remote Control ein und öffne Googles Dashboard am Handy, oder nutze die Antigravity-CLI in Veynode. Für beides brauchst du keine App aus einem Store.",
      },
      {
        asks: "Geht das auch mit einem Linux-Server?",
        answer:
          "Ja. Google hat dafür agy remote-control start, das unter Linux beim Hochfahren startet. Mit Veynode installierst du die Antigravity-CLI und Veynode auf dem Server. Eine Desktop-Umgebung braucht keiner der beiden Wege.",
      },
      {
        asks: "Nutzt Veynode mein Google-Abo?",
        answer:
          "Ja. Veynode startet die Antigravity-CLI, die du installiert hast, mit deren Anmeldung. Die Limits deines Abos bleiben gleich.",
      },
    ],
    cta: CTA,
  },
  "claude-code-linux-app": {
    title: "Claude Code und Codex unter Linux: Apps für Ubuntu, Fedora, Arch",
    description:
      "Gibt es eine Desktop-App für Claude Code oder Codex unter Linux? Welche Distributionen Claude Desktop, die ChatGPT-App und Veynode unterstützen, was unter Linux fehlt und wie es auf einem Server ohne Monitor geht.",
    headline: "Claude Code und Codex unter Linux mit grafischer Oberfläche",
    lead: "Für beide gibt es inzwischen eine offizielle Linux-App. Für Claude unter Ubuntu oder Debian nimm Claude Desktop, eine Beta. Für Codex unter Ubuntu, Debian, Fedora oder Arch nimm die ChatGPT-App, eine Vorschau. Veynode passt, wenn du Claude Code unter Fedora oder Arch, beide Agents an einem Ort oder einen Server ohne Monitor nutzen willst.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu Claude Desktop und ChatGPT stammen aus deren offizieller Dokumentation (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Die drei Apps im Vergleich",
      label: "Drei Apps für Coding-Agents unter Linux",
      names: ["Veynode", "Claude Desktop", "ChatGPT"],
      rows: [
        [
          "Distributionen",
          "Alle mit glibc, etwa Ubuntu, Debian, Fedora und Arch",
          ["Ab Ubuntu 22.04 und Debian 12; nicht Fedora oder Arch", CLAUDE_LINUX],
          ["Ubuntu 24.04 und 26.04, Debian 13, Fedora 43 und 44, Arch", CHATGPT_LINUX],
        ],
        ["Agents", "Claude Code, Codex, OpenCode, Antigravity und mehr", "Claude Code", "Codex"],
        [
          "Was es ist",
          "Eine Seite im Browser oder ein eigenes Fenster",
          ["Desktop-App, Beta", CLAUDE_LINUX],
          ["Desktop-App, Vorschau", CHATGPT_LINUX],
        ],
        [
          "Server ohne Monitor",
          "Läuft dort und lässt sich von überall öffnen",
          ["Per SSH, aus der App auf einem anderen Rechner", CLAUDE_SSH],
          ["Per SSH, aus der App auf einem anderen Rechner", CHATGPT_REMOTE],
        ],
        [
          "Agents bedienen andere Programme",
          "Ja, mit X11",
          ["Unter Linux noch nicht", CLAUDE_LINUX],
          ["Unter Linux noch nicht", CHATGPT_LINUX],
        ],
        [
          "Vom Handy",
          "Ja",
          ["Claude Code, mit Remote Control", REMOTE_CONTROL],
          ["OpenAIs Anleitung nennt Mac und Windows", CHATGPT_REMOTE],
        ],
      ],
    },
    setup: {
      heading: "Veynode unter Linux einrichten",
      command: SHELL_LINE,
      steps: [
        "Installiere die CLI von Claude Code oder Codex und melde dich an.",
        "Führe den Befehl oben aus. Er ist für alle Distributionen gleich, auf x64 und arm64.",
        "Öffne die Adresse, die er anzeigt. Für ein eigenes Fenster führe vn desktop aus.",
        "Klicke auf New und wähle Ordner und Agent.",
        "Für den Zugriff von anderen Geräten erstelle ein kostenloses Konto auf app.veynode.com und führe vn login aus.",
      ],
      outro:
        "Auf einem einzelnen Rechner brauchst du kein Konto. Neben jedem Chat sind Git, Terminals, Dateien und die Webseiten, die der Agent baut.",
      picture: { shows: "desk", says: "Der ganze Desktop eines Rechners am Handy" },
    },
    more: [
      {
        heading: "Welche App für welche Distribution",
        intro: "",
        items: [
          ["Ubuntu und Debian.", "Alle drei, mit einer aktuellen Version."],
          ["Linux Mint.", "Steht nicht auf den offiziellen Listen, basiert aber auf Ubuntu."],
          ["Fedora.", "Die ChatGPT-App für Codex. Für Claude Code die CLI oder Veynode."],
          ["Arch.", "Die ChatGPT-App für Codex. Für Claude Code die CLI oder Veynode."],
          ["Alpine.", "Keine der drei: Veynode braucht glibc, Alpine nutzt musl."],
        ],
      },
      {
        heading: "Auf einem Server ohne Monitor",
        intro: "Dafür reicht SSH.",
        items: [
          [
            "Einrichten.",
            "Führe denselben Befehl aus und danach vn login. Öffne die angezeigte Seite auf einem beliebigen Gerät, um den Server in dein Konto aufzunehmen.",
          ],
          ["Nutzen.", "Starte Chats vom Laptop oder Handy. Sie laufen weiter, wenn du die Verbindung trennst."],
          [
            "Nach dem Abmelden.",
            "Meldet Veynode, dass es beim Abmelden endet, führe den angezeigten loginctl-Befehl einmal aus.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Den ganzen Bildschirm siehst du von anderen Geräten nur mit X11. Neuere GNOME-Versionen, etwa in Fedora 43 und Ubuntu 26.04, haben keine X11-Sitzung mehr.",
        "Ab Ubuntu 24.04 braucht der mitgelieferte Browser von Veynode eventuell einmal eine Erlaubnis. Veynode zeigt den Befehl.",
        "Distributionen ohne glibc werden nicht unterstützt.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
      ["/de/codex-from-phone", "Codex vom Handy steuern"],
      ["/de/claude-code-laptop-closed", "Läuft Claude Code bei zugeklapptem Laptop weiter?"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Gibt es Claude Desktop für Linux?",
        answer:
          "Ja, als Beta, ab Ubuntu 22.04 und Debian 12, mit Claude Code darin. Für Fedora, Arch und andere verweist Anthropic auf die CLI.",
      },
      {
        asks: "Gibt es eine Codex-App für Linux?",
        answer:
          "Ja. Codex steckt in der ChatGPT-Desktop-App. Die Linux-Vorschau unterstützt Ubuntu 24.04 und 26.04, Debian 13, Fedora 43 und 44 sowie Arch.",
      },
      {
        asks: "Kann ich Claude Desktop unter Fedora oder Arch installieren?",
        answer:
          "Von Anthropic aus nicht: Am 28. Dezember 2026 werden nur Distributionen auf Debian-Basis unterstützt, andere Pakete stammen von Dritten. Du kannst auch die Claude-Code-CLI nutzen, allein oder in Veynode.",
      },
      {
        asks: "Funktioniert es mit Wayland?",
        answer:
          "Chats, Terminals, Git und Webseiten in Veynode ja. Nur um den ganzen Bildschirm von einem anderen Gerät zu sehen und zu bedienen, brauchst du X11.",
      },
    ],
    cta: CTA,
  },
  "claude-code-codex-on-server": {
    title: "Claude Code und Codex auf dem Server: SSH, VPS, vom Handy",
    description:
      "Claude Code und Codex auf einem VPS oder eigenen Server nutzen, vom Laptop oder Handy: tmux, Remote Control, ChatGPT-App und Veynode im Vergleich. Mit Hilfe bei SSH-Abbrüchen, beim Einfügen von Bildern und wenn Codex nicht verbindet.",
    headline: "Claude Code und Codex auf dem Server, vom Laptop oder Handy",
    lead: "Wer gern im Terminal arbeitet, kommt mit SSH und tmux aus. Nur für Claude Code geht auf dem Server auch Remote Control von Anthropic. Für Codex braucht die Handy-App von OpenAI einen Mac oder Windows-PC dazwischen. Veynode läuft direkt auf dem Server, mit beiden Agents, und öffnet sich in jedem Browser.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu den anderen stammen aus der Dokumentation von Anthropic und OpenAI (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Die vier Wege im Vergleich",
      label: "Vier Wege, Coding-Agents auf einem Server zu nutzen",
      names: ["Veynode", "SSH und tmux", "Claude Codes eigene Wege", "ChatGPT-App über SSH"],
      rows: [
        [
          "Agents",
          "Claude Code, Codex, OpenCode und mehr in einer Liste",
          "Alle, die im Terminal laufen",
          "Claude Code",
          "Codex",
        ],
        [
          "Vom Handy",
          "Ja, im Browser",
          "Mit einer SSH-App, im Terminal",
          ["Ja, mit Remote Control", RC],
          ["Nur über einen Mac oder Windows-PC mit offener ChatGPT-App", CHATGPT_REMOTE],
        ],
        [
          "Wenn du die Verbindung trennst",
          "Läuft weiter",
          "Läuft in tmux weiter",
          ["Läuft weiter; Remote Control in tmux starten", RC_LIMITS],
          "Steht nicht in der Anleitung",
        ],
        [
          "Ports und VPN",
          "Nichts zu öffnen",
          "Der Server muss per SSH erreichbar sein",
          ["Für Remote Control nichts; SSH für Claude Desktop", RC],
          ["Der Server muss per SSH erreichbar sein", CHATGPT_SSH],
        ],
        [
          "Ein Bild einfügen",
          "Ja, in die Nachricht",
          "Klappt oft nicht: Der Server kennt deine Zwischenablage nicht",
          "Ja, in der Claude-App",
          "Steht nicht in der Anleitung",
        ],
      ],
    },
    setup: {
      heading: "So geht es mit Veynode",
      command: SHELL_LINE,
      steps: [
        "Installiere auf dem Server die CLI von Claude Code oder Codex und melde dich an. Für Codex ohne Browser: codex login --device-auth.",
        "Führe, noch über SSH, den Befehl oben aus.",
        "Führe danach vn login aus. Es zeigt eine Seite, die du auf einem beliebigen Gerät öffnest, um ein kostenloses Konto zu erstellen und den Server hinzuzufügen.",
        "Öffne app.veynode.com am Laptop oder Handy, klicke auf New und wähle Server, Ordner und Agent.",
      ],
      outro:
        "Jetzt kannst du die SSH-Verbindung schließen. Meldet Veynode, dass es beim Abmelden endet, führe den angezeigten loginctl-Befehl einmal aus.",
      picture: { shows: "home", says: "Ein Server und andere Rechner in einer Liste" },
    },
    more: [
      {
        heading: "Mit SSH und tmux",
        intro: "Verbinde dich mit dem Server und öffne eine Sitzung, die bestehen bleibt:",
        command: "tmux new -s work",
        items: [
          ["Starten.", "Führe darin claude oder codex aus."],
          ["Verlassen.", "Drücke Strg+B und dann D. Die Arbeit läuft weiter."],
          ["Zurückkehren.", "Führe tmux attach -t work aus, auch in einer SSH-App am Handy."],
          ["In der Claude-App.", "Führe claude remote-control in dieser tmux-Sitzung aus."],
        ],
      },
      {
        heading: "Wenn sich über SSH kein Bild einfügen lässt",
        intro:
          "Strg+V liest die Zwischenablage des Rechners, auf dem Claude Code läuft. Über SSH ist das der Server, und dein Screenshot liegt auf dem Laptop.",
        items: [
          [
            "Datei hinüberkopieren.",
            "Führe am Laptop scp shot.png you@server:/tmp/ aus und schreibe /tmp/shot.png in die Nachricht.",
          ],
          [
            "Im Browser oder in einer App schreiben.",
            "In Veynode fügst du das Bild in die Nachricht ein, und es kommt mit auf den Server. Am Handy kannst du ein Foto hinzufügen.",
          ],
        ],
      },
      {
        heading: "Wenn Codex sich über SSH nicht verbindet",
        intro: "Erreicht die ChatGPT-App den Server nicht, prüfe laut OpenAIs Anleitung der Reihe nach:",
        items: [
          ["SSH.", "ssh muss im Terminal des Rechners mit der App funktionieren."],
          [
            "Die Konfiguration.",
            "Der Server braucht einen eigenen Eintrag in ~/.ssh/config. Einträge mit Platzhaltern werden ignoriert.",
          ],
          [
            "Codex auf dem Server.",
            "Es muss installiert und angemeldet sein, und codex muss im PATH der Login-Shell liegen.",
          ],
        ],
      },
      {
        heading: "Bevor du einen Agent allein lässt",
        intro: "",
        items: [
          ["Benutzer.", "Gib ihm einen eigenen, nicht root, und nur die Schlüssel, die er braucht."],
          ["SSH.", "Erlaube nur Schlüssel, keine Passwörter."],
          ["Git.", "Pushe oft, dann kommst du zurück, wenn etwas kaputtgeht."],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Veynode braucht Linux mit glibc, etwa Ubuntu, Debian oder Fedora. Alpine geht nicht.",
        "Ein Server ohne Desktop hat keinen Bildschirm zum Anzeigen. Chats, Terminals, Git und Webseiten funktionieren.",
        "Veynode ist eine Web-App und nicht im App Store oder bei Google Play.",
      ],
    },
    moreLinks: [
      ["/de/several-computers", "Einen Chat auf einem anderen Rechner fortsetzen"],
      ["/de/codex-from-phone", "Codex vom Handy steuern"],
      ["/de/claude-code-laptop-closed", "Läuft Claude Code bei zugeklapptem Laptop weiter?"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Kann ich Codex auf einem Linux-Server vom Handy nutzen, ohne Mac oder PC dazwischen?",
        answer:
          "Mit Veynode ja: Es läuft auf dem Server, und du öffnest es im Browser des Handys. Die ChatGPT-App am Handy verbindet sich mit einem Mac oder Windows-PC, der den Server per SSH erreicht. Der Support von OpenAI hat im Oktober 2026 bestätigt, dass es keine direkte Verbindung gibt.",
      },
      {
        asks: "Wie viel Arbeitsspeicher braucht der Server?",
        answer:
          "Anthropic verlangt für Claude Code mindestens 4 GB, auf x64 oder ARM64. Deine Builds und Tests kommen dazu.",
      },
      {
        asks: "Endet Claude Code, wenn SSH abbricht?",
        answer:
          "In einer normalen SSH-Sitzung ja, es endet mit dem Terminal. Starte es in tmux oder screen oder in Veynode, das im Hintergrund läuft.",
      },
      {
        asks: "Wie melde ich mich auf einem Server ohne Browser an?",
        answer:
          "Claude Code zeigt eine Adresse, die du auf einem beliebigen Gerät öffnest, und nimmt den Code von dort. Für Codex führe codex login --device-auth aus. Gerätecodes musst du vorher in den Sicherheitseinstellungen deines ChatGPT-Kontos einschalten.",
      },
      {
        asks: "Brauche ich einen VPS?",
        answer: "Nein. Jeder Rechner, der anbleibt, reicht, etwa ein alter Laptop mit Linux oder ein Mac mini.",
      },
    ],
    cta: CTA,
  },
  "several-computers": {
    title: "Claude Code und Codex auf mehreren Rechnern: Chats fortsetzen",
    description:
      "Wie setzt du einen Chat mit Claude Code oder Codex auf einem anderen Rechner fort? Remote Control, Hand off von Codex, Sync-Tools und Veynode im Vergleich, mit Anleitung, eine Claude-Code-Sitzung von Hand umzuziehen.",
    headline: "Chats mit Claude Code und Codex auf einem anderen Rechner fortsetzen",
    lead: "Ein Chat bleibt auf dem Rechner, auf dem er begonnen hat. Am einfachsten öffnest du ihn vom anderen Rechner aus der Ferne, statt ihn zu kopieren. Claude Code und Codex können das jeweils mit ihren eigenen Chats. Veynode kann es mit beiden und zeigt die Chats aller Rechner in einer Liste. Es kann einen Chat auch auf einen anderen Rechner umziehen, samt den Änderungen, die du noch nicht committet hast.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu den anderen stammen aus der Dokumentation von Anthropic und OpenAI (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Die vier Wege im Vergleich",
      label: "Vier Wege, einen Chat auf einem anderen Rechner fortzusetzen",
      names: ["Veynode", "Claude Code", "Codex in der ChatGPT-App", "Sync-Tools"],
      rows: [
        [
          "So geht der Chat weiter",
          "Du öffnest ihn vom anderen Rechner, oder Continue on zieht ihn um",
          ["Ebenso, mit Remote Control", RC],
          ["Ebenso, oder Hand off zieht ihn um", HAND_OFF],
          "Seine Dateien werden kopiert",
        ],
        [
          "Der erste Rechner muss an sein",
          "Ja; nach Continue on nicht",
          ["Ja", RC],
          ["Ja; nach Hand off nicht", CHATGPT_REMOTE],
          "Nach dem Kopieren nicht",
        ],
        [
          "Der Code auf dem zweiten Rechner",
          "Nur für Continue on: ein Git-Repository. Fehlt es dort noch, kommt es mit",
          "Nicht nötig",
          ["Nur für Hand off: dasselbe Git-Repository", HAND_OFF],
          "Nötig, am besten im selben Pfad",
        ],
        ["Agents", "Claude Code, Codex, OpenCode und mehr in einer Liste", "Claude Code", "Codex", "Je nach Tool"],
        [
          "Rechner",
          "Mac (Apple-Chip), Windows 11, Linux",
          "Mac, Windows, Linux",
          ["Mac und Windows, andere per SSH", CHATGPT_REMOTE],
          "Je nach Tool",
        ],
        ["Auch vom Handy", "Ja", ["Ja", RC], ["Ja", CHATGPT_REMOTE], "Nein"],
      ],
    },
    setup: {
      heading: "So geht es mit Veynode",
      command: SHELL_LINE,
      steps: [
        "Erstelle ein kostenloses Konto auf app.veynode.com, für beliebig viele Rechner.",
        "Auf dem ersten Rechner mit Mac oder Linux: Führe den Befehl oben aus und danach vn login. Windows 11: Installiere Veynode aus dem Microsoft Store und melde dich an.",
        "Mach dasselbe auf den anderen. Auch ein Server ohne Desktop geht.",
        "Beginne einen Chat auf einem Rechner und öffne denselben Chat auf einem anderen oder am Handy.",
      ],
      outro:
        "Der Agent arbeitet dort weiter, wo der Code liegt, mit Abo und Anmeldungen dieses Rechners. Die Verbindung zwischen deinen Geräten ist Ende-zu-Ende-verschlüsselt.",
      picture: { shows: "home", says: "Die Chats von drei Rechnern in einer Liste" },
    },
    more: [
      {
        heading: "Einen Chat mit Veynode umziehen",
        intro:
          "Wenn du den ersten Rechner zuklappen oder auf einem anderen weiterarbeiten willst. Der Chat muss in einem Git-Repository sein.",
        items: [
          [
            "Rechner wählen.",
            "Klicke im Menü des Chats auf Continue on. Beide Rechner müssen während des Umzugs an und online sein.",
          ],
          [
            "Ordner und Agent wählen.",
            "Oder lass sie, wie sie sind. Fehlt das Projekt auf dem Rechner noch, kommt es mit.",
          ],
          [
            "Auf Move chat klicken.",
            "Arbeitet der Agent noch, heißt der Knopf Move when done, und der Chat zieht danach von selbst um.",
          ],
          [
            "Dort weitermachen.",
            "Das Gespräch und deine Änderungen ohne Commit sind da, und der erste Rechner kann aus sein. Über dasselbe Menü holst du den Chat zurück. Das Fenster nennt, was nicht mitkommt, etwa sehr große Dateien.",
          ],
        ],
      },
      {
        heading: "Eine Claude-Code-Sitzung von Hand umziehen",
        intro:
          "Ohne Veynode, für den Fall, dass der erste Rechner aus sein wird oder ersetzt wird. Suche dort die Datei der Sitzung:",
        command: "ls -t ~/.claude/projects/*/*.jsonl",
        items: [
          ["Erst die Sitzung beenden.", "Bring den Code mit Git auf den neuen Rechner, er steckt nicht in der Datei."],
          ["Dieselbe Version nutzen.", "Das Format der Datei ändert sich zwischen Versionen von Claude Code."],
          [
            "Kopieren und fortsetzen.",
            "Kopiere die Datei und führe im Projektordner claude --resume aus, gefolgt vom vollständigen Pfad der Datei.",
          ],
          [
            "Nicht veröffentlichen.",
            "Die Datei enthält alles, was in der Sitzung gesagt und gelesen wurde. Sie gehört nicht in ein öffentliches Repository.",
          ],
        ],
      },
      {
        heading: "Was du sonst von jedem Rechner hast",
        intro: "",
        items: [
          ["Tabs neben dem Chat.", "Terminals, Git, Dateien und Webseiten von seinem localhost."],
          ["Den ganzen Desktop.", "Zum Ansehen und Bedienen, falls er einen hat."],
          [
            "Seine Programme, für einen Agent auf einem anderen Rechner.",
            "Nenne den Rechner im Chat mit @. Der Agent fragt dich vorher.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen",
      items: [
        "Veynode hält Chats und Code nicht laufend synchron. Ein Chat ist immer nur auf einem Rechner, und wenn er sich auf beiden geändert hat, wird nichts zusammengeführt.",
        "Ein Rechner muss an und online sein, damit du seine Chats öffnen kannst.",
        "Macs mit Intel-Prozessor und Linux ohne glibc, etwa Alpine, werden nicht unterstützt.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-codex-on-server", "Claude Code und Codex auf dem Server"],
      ["/de/claude-code-laptop-closed", "Läuft Claude Code bei zugeklapptem Laptop weiter?"],
      ["/de/claude-code-on-phone", "Claude Code vom Handy steuern"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Kann ich einen Chat mit Änderungen ohne Commit umziehen?",
        answer:
          "Ja, mit Veynode, wenn der Chat in einem Git-Repository ist. Klicke in seinem Menü auf Continue on und wähle den Rechner. Beide müssen während des Umzugs an sein, danach kann der erste aus sein.",
      },
      {
        asks: "Synchronisiert Claude Code Sitzungen zwischen Rechnern?",
        answer:
          "Lokale nicht, sie bleiben im Ordner .claude dieses Rechners. Mit Remote Control öffnest du sie von einem anderen Gerät, solange der erste Rechner an ist. Cloud-Sitzungen liegen auf den Servern von Anthropic und sind auf allen Geräten da.",
      },
      {
        asks: "Synchronisiert Codex Chats zwischen Rechnern?",
        answer:
          "Ein lokaler Chat bleibt auf seinem Rechner. In der ChatGPT-App kannst du ihn von einem anderen Gerät öffnen oder mit Hand off auf einen verbundenen Rechner umziehen, der dasselbe Git-Repository hat.",
      },
      {
        asks: "Kann ich eine im Terminal begonnene Claude-Code-Sitzung fortsetzen?",
        answer:
          "Ja. Klicke in Veynode auf New, dann auf Continue an earlier chat, und wähle sie aus. Danach öffnest du sie auch auf anderen Geräten. Beende sie vorher im Terminal, damit nicht zwei gleichzeitig hineinschreiben.",
      },
      {
        asks: "Muss ich Ports öffnen oder ein VPN einrichten?",
        answer:
          "Mit Veynode nicht. Jeder Rechner verbindet sich selbst mit dem Gateway, das nicht lesen kann, was es weitergibt.",
      },
    ],
    cta: CTA,
  },
  "cmux-windows-linux": {
    title: "cmux für Windows und Linux: Stand und Alternativen",
    description:
      "Die Desktop-App von cmux gibt es nur für macOS. Für Windows gibt es eine Warteliste, unter Linux läuft npx cmux im Terminal. Herdr, wmux und Veynode im Vergleich: Alternativen, die heute unter Windows und Linux laufen.",
    headline: "cmux für Windows und Linux: Stand und Alternativen",
    lead: "Die Desktop-App von cmux gibt es nur für macOS. Für Windows lässt sich noch nichts installieren, es gibt nur eine Warteliste. Unter Linux läuft npx cmux, eine Version fürs Terminal. Am nächsten an cmux ist Herdr; wer vor allem Windows nutzt, sollte sich auch wmux ansehen. Wer lieber in Chats arbeitet und im Handy-Browser weitermachen will, nimmt Veynode.",
    disclosure:
      "Wir entwickeln Veynode. Die Angaben zu den anderen stammen von ihren Websites und aus ihren Repositorys (gelesen am 28. Dezember 2026).",
    comparison: {
      heading: "Was unter Windows und Linux läuft",
      label: "Alternativen zu cmux für Windows und Linux im Vergleich",
      names: ["Veynode", "Herdr", "wmux", "cmux selbst"],
      rows: [
        [
          "Windows",
          "Windows 11",
          ["Ja, x64", HERDR],
          ["Windows 10 und 11", WMUX],
          ["Noch nicht, es gibt eine Warteliste", CMUX_LINUX],
        ],
        [
          "Linux",
          "Ja, x64 und ARM64",
          ["Ja, x64 und ARM64", HERDR],
          ["Experimentelle Versionen", WMUX],
          ["npx cmux im Terminal; für die App eine Warteliste", CMUX_TUI],
        ],
        [
          "So arbeitest du",
          "In Chats, mit Terminals, Git, Dateien und Webseiten in Tabs",
          ["Jeder Agent in seinem eigenen Terminal", HERDR],
          ["Geteilte Terminals, mit einem Git-Worktree pro Aufgabe", WMUX],
          ["Terminals, Chats und Browser-Tabs", CMUX_SITE],
        ],
        [
          "Vom Handy",
          "In jedem Browser",
          ["Apps für iPhone und Android", HERDR_MOBILE],
          ["App fürs iPhone", WMUX],
          ["App fürs iPhone, verbunden mit deinem Mac", CMUX_IOS],
        ],
        ["Lizenz", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
      ],
    },
    setup: {
      heading: "So geht es mit Veynode",
      command: SHELL_LINE,
      steps: [
        "Installiere die CLI von Claude Code oder Codex und melde dich an.",
        "Installiere Veynode unter Windows 11 aus dem Microsoft Store. Führe unter Linux den Befehl oben aus.",
        "Erstelle auf app.veynode.com ein kostenloses Konto. Führe unter Linux danach vn login aus; unter Windows meldest du dich in der App an.",
        "Klicke auf New und wähle Rechner, Ordner und Agent. Am Handy öffnest du dieselbe Adresse und machst weiter.",
      ],
      outro:
        "Tabs lassen sich teilen: Neben dem Chat haben bis zu vier Bereiche Platz. Braucht dich ein Agent, bekommst du am Rechner und am Handy eine Mitteilung.",
      picture: { shows: "home", says: "Chats von Windows, Linux und Mac in einer Liste" },
    },
    more: [
      {
        heading: "cmux im Linux-Terminal",
        intro:
          "cmux veröffentlicht auf npm eine Version fürs Terminal, für Linux auf x64 und ARM64. Du brauchst Node.js:",
        command: "npx cmux",
        items: [
          ["Tastenkürzel ansehen.", "Drücke Strg+B und dann das Fragezeichen."],
          ["Verlassen, ohne zu beenden.", "Drücke Strg+B und dann D."],
          [
            "cmux Browser ist etwas anderes.",
            "Auf cmux.com/linux gibt es einen Browser mit Agents als experimentelle Nightly-Version. Die Mac-App für Linux ist das nicht.",
          ],
        ],
      },
      {
        heading: "Was passt zu wem",
        intro: "",
        items: [
          ["Herdr:", "am nächsten an cmux. Echte Terminals, alle Agents in einer Seitenleiste, für alle drei Systeme."],
          [
            "wmux:",
            "du nutzt vor allem Windows, willst mehrere Aufgaben in eigenen Worktrees parallel laufen lassen und dann auswählen, welche Änderungen bleiben.",
          ],
          [
            "tmux oder psmux:",
            "du brauchst nur geteilte Fenster und Sitzungen, die nach dem Trennen weiterlaufen. psmux ist ein natives tmux für Windows.",
          ],
          ["cmux:", "du hast auch einen Mac. Es kann über SSH Arbeitsbereiche auf Linux-Rechnern öffnen."],
          [
            "Veynode:",
            "du arbeitest lieber in Chats als im Terminal, hast mehrere Rechner mit verschiedenen Systemen oder bist viel am Handy.",
          ],
        ],
      },
    ],
    limits: {
      heading: "Grenzen von Veynode",
      items: [
        "Es ist kein Terminal-Emulator: Es liest keine Ghostty-Konfiguration und lässt sich nicht wie cmux über Befehle steuern.",
        "Es braucht Windows 11 oder Linux mit glibc. Unter Alpine läuft es nicht.",
        "Es ist eine Web-App und weder im App Store noch bei Google Play.",
      ],
    },
    moreLinks: [
      ["/de/claude-code-linux-app", "Claude Code und Codex unter Linux"],
      ["/de/claude-code-codex-on-server", "Claude Code und Codex auf dem Server"],
      ["/de/several-computers", "Einen Chat an einem anderen Rechner fortsetzen"],
    ],
    faqHeading: "Häufige Fragen",
    faqs: [
      {
        asks: "Gibt es cmux für Windows?",
        answer:
          "Stand 28. Dezember 2026 nicht. Auf cmux.com kannst du dich auf die Warteliste setzen. Der Wunsch auf GitHub, Nummer 1012, ist noch offen, und ein Datum gibt es nicht.",
      },
      {
        asks: "Läuft cmux unter Linux?",
        answer:
          "Die Mac-App nicht. Die Terminal-Version läuft mit npx cmux, auf x64 und ARM64. Die Mac-App kann sich außerdem über SSH mit Linux-Rechnern verbinden.",
      },
      {
        asks: "Kann ich cmux in WSL nutzen?",
        answer:
          "In WSL läuft ein Linux, du kannst npx cmux also ausprobieren. cmux nennt WSL nicht als unterstütztes System, und wir haben es nicht getestet.",
      },
      {
        asks: "Kann Veynode cmux ersetzen?",
        answer:
          "Das kommt darauf an. Willst du mehrere Agents gleichzeitig führen, Mitteilungen bekommen und Terminals und Webseiten daneben haben, dann ja. Suchst du ein schnelles natives Terminal, nimm Herdr oder wmux.",
      },
    ],
    cta: CTA,
  },
};
