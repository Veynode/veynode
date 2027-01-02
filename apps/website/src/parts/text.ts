import { useLocation } from "@tanstack/react-router";

import { BEFORE, GITHUB, NPM, X, YOUTUBE } from "../links";
import type { Faq } from "./FaqList";
import type { FilesDemoText } from "./FilesDemo";
import type { StickerName } from "./Sticker";

type Link = readonly [href: string, name: string];
type Titled = { title: string; text: string };

/** What the home page says, with the header, the footer and the buttons that other pages have too. */
export type Text = {
  /** The home page in this language, and in the other one. */
  home: string;
  other: { href: string; hreflang: string; name: string };
  open: string;
  copy: string;
  store: string;
  header: { label: string; theme: string; pages: readonly Link[] };
  hero: { title: readonly [string, string]; lead: string; free: string; install: string };
  bench: {
    title: string;
    lead: string;
    tabs: string;
    app: string;
    simulator: string;
    computer: string;
    phone: string;
    try: string;
    trySmall: string;
    /** The app of the demo is in English, and so is what it is asked. */
    asks: readonly [says: string, asks: string][];
    facts: readonly Titled[];
    more: Link;
  };
  desktop: { title: string; lead: string; label: string; facts: readonly Titled[]; more: Link };
  computers: { title: string; lead: string; more: Link; label: string };
  files: { title: string; lead: string; more: Link; demo: FilesDemoText };
  /** Not on the home page but on the one about several computers. */
  across: { title: string; lead: string; label: string; try: string; asks: readonly [says: string, asks: string][] };
  away: {
    title: readonly [string, string];
    lead: string;
    /** `text` goes around the word `localhost`, where it has it. */
    steps: readonly Titled[];
    more: Link;
  };
  further: { title: string; pages: readonly (Titled & { href: string; sticker: StickerName })[] };
  questions: { title: string; all: readonly Faq[] };
  end: { title: string; more: string; here: readonly [href: string, name: string, sticker: StickerName][] };
  footer: { free: string; columns: readonly { title: string; links: readonly Link[] }[] };
};

const EN: Text = {
  home: "/",
  other: { href: "/zh", hreflang: "zh-Hans", name: "中文" },
  open: "Open Veynode",
  copy: "Copy",
  store: "Get it from the Microsoft Store",
  header: {
    label: "Main",
    theme: "Switch between light and dark",
    pages: [
      ["/install", "Install"],
      ["/mcp-apps", "Apps"],
      ["/self-hosting", "Self-hosting"],
      ["/compare", "Compare"],
    ],
  },
  hero: {
    title: ["Every computer,", "in your hand"],
    lead: "Claude Code and Codex work on your computers. You watch and carry on from your phone or any browser, with the desktops, terminals and files at hand.",
    free: "Free and open source.",
    install: "How to install it, step by step",
  },
  bench: {
    title: "See what the agent does, right beside the chat.",
    lead: "Every chat has tabs beside it: web pages, Git, simulators, terminals, files, whole desktops. The agent sees what you see there, and what you do on the laptop is on the phone as well.",
    tabs: "What is open beside the chat",
    app: "Your app",
    simulator: "simulator",
    computer: "Veynode on a computer",
    phone: "Veynode on a phone",
    try: "The app itself, with a made-up project. Click anything, or ask:",
    trySmall: "The app itself. Tap it, or ask for a change:",
    asks: [
      ["Make the heading blue", "Make the heading blue"],
      ["A larger button", "A larger button, please"],
    ],
    facts: [
      {
        title: "Several at once",
        text: "Claude Code, Codex and others work side by side. The list shows which one is busy, and which one waits for you.",
      },
      {
        title: "Say yes from your phone",
        text: "When an agent needs your permission, the question is on your phone too. You choose how much it asks.",
      },
      {
        title: "Every change in Git",
        text: "Read what it changed line by line in the tab beside the chat, and commit it there.",
      },
      {
        title: "On after the limit",
        text: "Your plan's limit is reached? Tick the box on the card, and the chat goes on when it resets.",
      },
    ],
    more: ["/several-computers#across", "With an @, an agent also uses the apps on another computer"],
  },
  desktop: {
    title: "Your computer stays at home. Its desktop comes with you.",
    lead: "The whole screen on your phone, with a trackpad under it. This one is live: move the pointer, and watch the computer.",
    label: "The desktop of the Mac mini on a phone",
    facts: [
      {
        title: "Nothing to install",
        text: "On the phone it is a page in Safari or Chrome. Tap the picture of a computer, and you are on it.",
      },
      {
        title: "A trackpad and keys",
        text: "Your finger covers nothing. Esc, Ctrl and the arrows are there too, and a pinch looks closer.",
      },
      {
        title: "Step in at any time",
        text: "Your agents use the same desktop. Touch it, and they keep off until you are done.",
      },
      {
        title: "Mac, Windows and Linux",
        text: "No port to open and no VPN. All that goes between them is encrypted from end to end.",
      },
    ],
    more: ["/remote-desktop", "How the remote desktop works, and what it needs"],
  },
  computers: {
    title: "The laptop, the Linux box and the Mac mini in one list",
    lead: "Veynode runs on each computer, and your code and logins stay there. Open one of them, and its whole desktop is yours.",
    more: ["/several-computers", "How to put them together"],
    label: "The overview of three computers",
  },
  files: {
    title: "Drag a file from any computer to any other",
    lead: "The folders of all your computers are in one window. Drag a file from your desktop to the Linux box, or out of the Mac mini's screen.",
    more: ["/files", "What else you can do with files"],
    demo: {
      says: "The desktop of a computer with Veynode open on it: the files of a Linux box beside the screen of a Mac mini",
      yours: "Your computer",
      places: ["Your computer", "Files", "Remote desktop"],
      hint: "Try it yourself: drag files between the desktop, the Linux box and the Mac mini's screen, in any direction. You can also drop some in from your real computer. This is an example, and your files are not uploaded.",
      hintSmall:
        "Try it: tap the circle beside a file, then Send to…, and copy it to the Mac mini. This is an example.",
    },
  },
  across: {
    title: "Type @ and name another computer",
    lead: "The agent on your MacBook can use the apps on your Linux box or your Mac mini. It asks you first, and you watch its pointer at work beside the chat.",
    label: "A chat on one computer that uses another",
    try: "Take one from the list, or ask right away:",
    asks: [
      ["Try it on @Linux box too", "Try it on @Linux box too"],
      ["And on the @Mac mini", "And on the @Mac mini"],
    ],
  },
  away: {
    title: ["Leave the desk.", "Keep working."],
    lead: "Reading a chat on a phone is the easy part. This is the rest of the work, and the phone here is live: use it.",
    steps: [
      { title: "Point at what is wrong", text: "Open the page from localhost, tap an element and say what to change." },
      {
        title: "A simulator in your pocket",
        text: "The iPhone or Android simulator runs on your computer. You touch it from here.",
      },
      { title: "Every tab came along", text: "Terminal, Git, files and Apps stand as you left them at the desk." },
    ],
    more: ["/claude-code-on-phone", "Claude Code on a phone, step by step"],
  },
  further: {
    title: "And a page for everything else",
    pages: [
      {
        href: "/web-app",
        sticker: "tabs",
        title: "An app without the app store",
        text: "Add it to the Home Screen or the Dock. It opens at once and can call you.",
      },
      {
        href: "/mcp-apps",
        sticker: "cards",
        title: "Answers you can use",
        text: "MCP Apps bring 3D scenes, sheet music and simulators into a tab.",
      },
      {
        href: "/self-hosting",
        sticker: "server",
        title: "Host all of it yourself",
        text: "Your own gateway with one command. Encrypted from end to end either way.",
      },
      {
        href: "/web-app#light",
        sticker: "config",
        title: "87 MB in the background",
        text: "No browser packed into it, and no changed settings in your agents.",
      },
      {
        href: "/compare",
        sticker: "table",
        title: "Next to Orca and T3 Code",
        text: "Where they differ, with sources, and when to take which.",
      },
      {
        href: "/privacy",
        sticker: "lock",
        title: "No usage data",
        text: "No analytics and no crash reports in the program. What we do see, in full.",
      },
    ],
  },
  questions: {
    title: "Before you install",
    all: [
      {
        asks: "What does it cost?",
        answer:
          "Veynode is free and open source, under the AGPL-3.0 licence. You pay for your agents as before, with the plans and accounts you already have.",
      },
      {
        asks: "Does it work on iPhone and Android?",
        answer:
          "Yes, in the browser, with nothing from an app store. You chat with your agents, open their web pages and terminals, and use the whole desktop of your computers. Added to the Home Screen, it also tells you when an agent waits for you or is done. The agents themselves run on your computers, not on the phone.",
      },
      {
        asks: "Which agents can I use?",
        answer:
          "Claude Code, Codex, OpenCode and Antigravity, with their own sign-in, and more from the public registry of agents that speak ACP.",
      },
      {
        asks: "Is there a GUI for Claude Code and Codex on Linux?",
        answer:
          "Yes. Veynode runs on Linux, on x64 and arm64 with glibc, and shows both in the browser, with Git, terminals and web pages beside the chat. On a server without a screen, you open it from another computer or your phone. See veynode.com/claude-code-linux-app.",
      },
      {
        asks: "Does it replace the Claude Code or Codex CLI?",
        answer:
          "No. It runs the agents on your computer, with your plan or your key and their own sign-in. You can go on using them in a terminal as well.",
      },
      {
        asks: "Does it run on Windows?",
        answer:
          "Yes, on Windows 11, with a processor from Intel, AMD or ARM. It is the newest of the three systems. The others are macOS 13 or later with Apple silicon, and Linux. On Windows you get it from the Microsoft Store, and veynode.com/install shows each step for all three.",
      },
      {
        asks: "What does Veynode learn about me?",
        answer:
          "Nothing about how you use it: the program has no analytics and no crash reports. With an account we see your email address and which devices connect, but never your chats or your code. All of it is at veynode.com/privacy.",
      },
      {
        asks: "Do I need an account?",
        answer:
          "Not on one computer. To reach it from elsewhere, or to connect several, you make one at veynode.com or on a gateway of your own.",
      },
      {
        asks: "Is this the same as veynode.app?",
        answer:
          "No. Veynode, at veynode.com, is the open-source app for the coding agents on your own computers. veynode.app hosts websites for clients, and Veynod is another product again. We have nothing to do with either.",
      },
    ],
  },
  end: {
    title: "Start with the computer in front of you",
    more: "More",
    here: [
      ["#computers", "Your computers", "laptop"],
      ["#away", "On the phone", "phone"],
      ["/mcp-apps", "Apps", "cards"],
      ["/self-hosting", "Self-hosting", "server"],
      ["/compare", "Compare", "table"],
    ],
  },
  footer: {
    free: "Free and open source.",
    columns: [
      {
        title: "Veynode",
        links: [
          ["/install", "Install"],
          ["/web-app", "Web app"],
          ["/mcp-apps", "MCP Apps"],
          ["/self-hosting", "Self-hosting"],
          ["/remote-desktop", "Remote desktop"],
          ["/agent-remote-desktop", "Agent remote desktop"],
          ["/files", "Files"],
        ],
      },
      {
        title: "On a phone",
        links: [
          ["/claude-code-on-phone", "Claude Code"],
          ["/codex-from-phone", "Codex"],
          ["/antigravity-from-phone", "Antigravity"],
          ["/localhost-on-phone", "localhost"],
          ["/foldable-phones", "iPhone Duo & foldables"],
          ["/ios-simulator-remote", "iOS Simulator"],
        ],
      },
      {
        title: "Read",
        links: [
          ["/claude-code-linux-app", "Claude Code on Linux"],
          ["/claude-code-codex-on-server", "On a server"],
          ["/mac-mini-server", "Mac mini from anywhere"],
          ["/claude-code-laptop-closed", "With the laptop closed"],
          ["/claude-code-auto-resume-after-limit", "After a usage limit"],
          ["/several-computers", "On another computer"],
          ["/compare", "vs Orca & T3 Code"],
          ["/happy-coder-alternative", "vs Happy Coder & VibeTunnel"],
          ["/cmux-windows-linux", "cmux on Windows & Linux"],
        ],
      },
      {
        title: "Project",
        links: [
          [GITHUB, "GitHub"],
          [NPM, "npm"],
          [X, "X"],
          [YOUTUBE, "YouTube"],
          ["/keyboard", "Keyboard for the web"],
          ["/react-virtual-list-chat", "React lists for chats"],
          ["/privacy", "Privacy"],
          [BEFORE, "Previous Veynode"],
          ["/credits.txt", "Credits"],
        ],
      },
    ],
  },
};

const ZH: Text = {
  home: "/zh",
  other: { href: "/", hreflang: "en", name: "English" },
  open: "打开 Veynode",
  copy: "复制",
  store: "从 Microsoft Store 获取",
  header: {
    label: "主导航",
    theme: "切换浅色和深色",
    pages: [
      ["/zh/claude-code-on-phone", "手机使用"],
      ["/zh/remote-desktop", "远程桌面"],
      ["/zh/several-computers", "多台电脑"],
      ["/install", "安装"],
    ],
  },
  hero: {
    title: ["每台电脑，", "一手掌握。"],
    lead: "Claude Code 和 Codex 在你的电脑上干活，你在手机或任何浏览器里看着、接着做。桌面、终端和文件，也都在手边。",
    free: "免费，而且开源。",
    install: "了解如何安装（英文）",
  },
  bench: {
    title: "Agent 干活，你看得见。",
    lead: "网页、Git、模拟器、终端，乃至整个桌面，都在聊天旁边。你看得到的，Agent 也看得到。",
    tabs: "聊天旁边打开的标签",
    app: "你的应用",
    simulator: "模拟器",
    computer: "电脑上的 Veynode",
    phone: "手机上的 Veynode",
    try: "这就是 Veynode，项目是虚构的。点一点，或者让它：",
    trySmall: "点一点，或者让它：",
    asks: [
      ["把标题改成蓝色", "Make the heading blue"],
      ["按钮大一点", "A larger button, please"],
    ],
    facts: [
      { title: "几个 Agent，同时开工", text: "谁在忙，谁在等你，列表里一眼看清。" },
      { title: "要你点头，手机上就能点", text: "问得多还是少，由你来定。" },
      { title: "改了什么，Git 里都有", text: "逐行看过，就在聊天旁边提交。" },
      { title: "额度用完，重置后接着干", text: "在提示卡片上勾一下就行。" },
    ],
    more: ["/zh/several-computers#across", "@ 一下，还能用另一台电脑上的 app"],
  },
  desktop: {
    title: "电脑在家。桌面在手。",
    lead: "眼前这台就能上手。移动指针，电脑随你而动。",
    label: "手机上的 Mac mini 桌面",
    facts: [
      {
        title: "不用装，打开就用",
        text: "用 Safari 或 Chrome 即可。",
      },
      {
        title: "有触控板，更有分寸",
        text: "Esc、Ctrl 和方向键，一应俱全。",
      },
      { title: "你一出手，它就让手", text: "等你忙完，Agent 再继续。" },
      { title: "Mac、Windows 和 Linux", text: "不用 VPN，全程端到端加密。" },
    ],
    more: ["/zh/remote-desktop", "进一步了解远程桌面"],
  },
  computers: {
    title: "电脑有几台，列表就一个。",
    lead: "轻点一台，整个桌面任你使用。代码始终留在原处。",
    more: ["/zh/several-computers", "了解如何连接多台电脑"],
    label: "三台电脑的总览",
  },
  files: {
    title: "文件在哪台，都能直接拖。",
    lead: "每台电脑的文件夹，都在一个窗口里。从桌面拖到 Linux，从远程桌面拖回来，都行。",
    more: ["/zh/files", "进一步了解文件管理"],
    demo: {
      says: "一台电脑的桌面，上面开着 Veynode：左边是 Linux 电脑的文件，右边是 Mac mini 的屏幕",
      yours: "你的电脑",
      places: ["你的电脑", "文件", "远程桌面"],
      hint: "可以自己拖：桌面、Linux 电脑的文件和 Mac mini 的屏幕，互相都能拖。也可以从你真正的电脑拖几个文件进来。这是演示，你的文件不会上传。",
      hintSmall: "可以直接试：点文件右边的圆圈选中它，再点 Send to…，把它复制到 Mac mini。这是演示。",
    },
  },
  across: {
    title: "@ 一下，另一台电脑就位。",
    lead: "MacBook 上的 Agent，也能用 Mac mini 上的 app。动手之前，先问过你。",
    label: "一台电脑上的聊天，正在使用另一台电脑",
    try: "从列表里选一台，或者直接说：",
    asks: [
      ["在 @Linux box 上也试一下", "Try it on @Linux box too"],
      ["@Mac mini 上也来一遍", "And on the @Mac mini"],
    ],
  },
  away: {
    title: ["人离开书桌，", "工作不离手。"],
    lead: "眼前这部手机就能用，来试试。",
    steps: [
      { title: "哪里不对，点哪里", text: "轻点 localhost 上的网页，说说想怎么改。" },
      { title: "模拟器，装进口袋", text: "iPhone 和 Android，都在指尖。" },
      { title: "标签页，一路跟随", text: "离开书桌时什么样，现在还是什么样。" },
    ],
    more: ["/zh/claude-code-on-phone", "了解如何在手机上使用 Claude Code"],
  },
  further: {
    title: "精彩，不止一面。",
    pages: [
      {
        href: "/zh/codex-from-phone",
        sticker: "phone",
        title: "Codex 手机版",
        text: "几种方法，一次看懂。",
      },
      {
        href: "/zh/mac-mini-server",
        sticker: "mini",
        title: "Mac mini，全天在线",
        text: "不接显示器，也能 24 小时运行。",
      },
      {
        href: "/zh/claude-code-auto-resume-after-limit",
        sticker: "hourglass",
        title: "额度一重置，自动继续",
        text: "Claude Code 和 Codex 都可以。",
      },
      {
        href: "/zh/claude-code-laptop-closed",
        sticker: "laptop",
        title: "合上笔记本，然后呢？",
        text: "Claude Code 何时继续，何时停下。",
      },
      {
        href: "/zh/claude-code-codex-on-server",
        sticker: "server",
        title: "服务器上，也在行",
        text: "在 VPS 上运行，在手机上掌控。",
      },
      {
        href: "/zh/claude-code-linux-app",
        sticker: "linux",
        title: "Linux，也有图形界面",
        text: "支持 Ubuntu、Fedora 和 Arch。",
      },
    ],
  },
  questions: {
    title: "安装之前，你可能想问。",
    all: [
      {
        asks: "Veynode 收费吗？",
        answer: "不收费。Veynode 免费且开源，采用 AGPL-3.0 许可证。Agent 继续使用你现有的套餐和账号，费用照旧。",
      },
      {
        asks: "iPhone 和安卓手机能用吗？",
        answer:
          "可以。用浏览器打开即可，无需前往应用商店。你可以和 Agent 聊天，打开它们的网页和终端，还能使用电脑的整个桌面。添加到主屏幕后，Agent 需要你或完成工作时，你会收到通知。Agent 始终在你的电脑上运行，而不是在手机上。",
      },
      {
        asks: "支持哪些 Agent？",
        answer:
          "Claude Code、Codex、OpenCode 和 Antigravity，都使用各自的登录方式。你还可以从公开的 ACP 注册表中添加更多 Agent。",
      },
      {
        asks: "Linux 上有 Claude Code 和 Codex 的图形界面吗？",
        answer:
          "有。Veynode 支持 x64 和 arm64 的 Linux（需要 glibc），两个 Agent 都在浏览器中显示，聊天旁边还有 Git、终端和网页。服务器没有屏幕也没关系，从另一台电脑或手机打开即可。详见 veynode.com/zh/claude-code-linux-app。",
      },
      {
        asks: "它会取代 Claude Code 或 Codex 的命令行吗？",
        answer:
          "不会。Veynode 在你的电脑上运行这些 Agent，使用你自己的套餐或 API Key，以及它们各自的登录方式。你依然可以在终端里使用它们。",
      },
      {
        asks: "支持 Windows 吗？",
        answer:
          "支持。Veynode 可在搭载 Intel、AMD 或 ARM 处理器的 Windows 11 电脑上运行，从 Microsoft Store 即可获取。Windows 是三个系统中最新加入的一个，另外两个是 macOS 13 或更高版本（需配备 Apple 芯片）和 Linux。各系统的安装步骤，请见 veynode.com/install（英文）。",
      },
      {
        asks: "Veynode 会收集我的什么信息？",
        answer:
          "你怎么用，我们无从知晓：程序里没有统计分析，也没有崩溃报告。如果你注册了账号，我们能看到你的电子邮件地址和连接的设备，但看不到你的聊天和代码。完整说明，请见 veynode.com/privacy（英文）。",
      },
      {
        asks: "一定要注册账号吗？",
        answer:
          "只在一台电脑上使用，无需账号。如果想从别处访问，或连接多台电脑，可以在 veynode.com 或你自建的网关上注册。",
      },
      {
        asks: "Veynode 和 veynode.app 是一回事吗？",
        answer:
          "不是。veynode.com 上的 Veynode 是一款开源 app，供你使用自己电脑上的编程 Agent。veynode.app 提供客户网站托管服务，Veynod 则是另一款产品。我们与两者均无关联。",
      },
    ],
  },
  end: {
    title: "就从眼前这台开始。",
    more: "更多",
    here: [
      ["#computers", "你的电脑", "laptop"],
      ["#away", "手机上", "phone"],
      ["/zh/remote-desktop", "远程桌面", "monitor"],
      ["/zh/claude-code-codex-on-server", "服务器", "server"],
      ["/zh/claude-code-linux-app", "Linux", "linux"],
    ],
  },
  footer: {
    free: "免费，而且开源。",
    columns: [
      {
        title: "远程使用",
        links: [
          ["/zh/remote-desktop", "手机远程控制电脑"],
          ["/zh/agent-remote-desktop", "Agent 远程桌面"],
          ["/zh/files", "管理电脑文件"],
          ["/zh/claude-code-on-phone", "手机用 Claude Code"],
          ["/zh/codex-from-phone", "Codex 手机版"],
          ["/zh/antigravity-from-phone", "手机用 Antigravity"],
          ["/zh/mac-mini-server", "远程控制 Mac mini"],
          ["/zh/foldable-phones", "iPhone Duo 和折叠屏"],
        ],
      },
      {
        title: "指南",
        links: [
          ["/zh/several-computers", "换电脑接着聊"],
          ["/zh/claude-code-codex-on-server", "在服务器上运行"],
          ["/zh/claude-code-linux-app", "Linux 桌面版"],
          ["/zh/claude-code-laptop-closed", "合上笔记本以后"],
          ["/zh/claude-code-auto-resume-after-limit", "额度重置后继续"],
          ["/zh/cmux-windows-linux", "cmux 替代工具"],
        ],
      },
      {
        title: "英文页面",
        links: [
          ["/install", "安装"],
          ["/web-app", "网页应用"],
          ["/mcp-apps", "MCP Apps"],
          ["/self-hosting", "自建网关"],
          ["/compare", "与 Orca、T3 Code 对比"],
          ["/keyboard", "网页键盘适配（英文）"],
          ["/react-virtual-list-chat", "React 聊天列表对比（英文）"],
          ["/privacy", "隐私"],
        ],
      },
      {
        title: "项目",
        links: [
          [GITHUB, "GitHub"],
          [NPM, "npm"],
          [X, "X"],
          [YOUTUBE, "YouTube"],
          [BEFORE, "旧版 Veynode"],
          ["/credits.txt", "致谢"],
        ],
      },
    ],
  },
};

export const TEXTS = { en: EN, zh: ZH };

/** In Chinese on the Chinese pages, in English on all others. */
export function useText(): Text {
  return useLocation().pathname.split("/")[1] === "zh" ? ZH : EN;
}
