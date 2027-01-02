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
import { TEXTS } from "../../parts/text";
import type { LocalizedPages } from "./types";

const CHROME = "https://support.google.com/chrome/answer/1649523";
const RUSTDESK = "https://rustdesk.com/";
const CODEX = "https://learn.chatgpt.com/docs/remote-connections";
const REMOTE_CONTROL = "https://code.claude.com/docs/en/remote-control";

const CTA = { openApp: "打开 app.veynode.com", installGuide: "分步安装指南（Mac / Windows / Linux）" };

export const ZH_PAGES: LocalizedPages = {
  "remote-desktop": {
    title: "手机远程控制电脑：Mac、Windows、Linux，免装 App · Veynode",
    description:
      "用 iPhone、iPad 或安卓手机远程控制家里或公司的电脑：浏览器打开就能用，不用装 App、不用开端口。屏幕下方有触控板和 Esc/Ctrl 键，全程端到端加密，还能顺手管理 Claude Code 和 Codex。",
    headline: "用手机远程控制电脑",
    lead: "人在外面，也能用手机浏览器打开家里或公司的 Mac、Windows、Linux 电脑，看到完整桌面并直接操作。Veynode 在画面下方放了一块触控板和 Esc、Ctrl、方向键，全程端到端加密；Claude Code 和 Codex 也在同一页。下面就是实时演示：在手机触控板上滑动，看看电脑屏幕怎么联动。",
    hero: "desktop",
    facts: [
      { title: "免装客户端", text: "手机端打开 Safari 或 Chrome 就能用，点开电脑缩略图直接进桌面。" },
      { title: "触控板 + 快捷键", text: "手指不会挡住小按钮，底部配有 Esc、Ctrl 和方向键，双指缩放看细节。" },
      { title: "随时人工接管", text: "Coding Agent 共用同一个桌面，你一碰触控板它就会自动暂停让开。" },
      { title: "Mac / Windows / Linux", text: "不用开端口、不用配 VPN，全程端到端加密，也支持一条命令自建中继。" },
    ],
    gestures: {
      heading: "为什么手机远程桌面更适合触控板",
      intro:
        "Veynode 把电脑画面放在上半部分、触控板放在下半部分，手指永远不会挡住你要点的关闭按钮或菜单。最底部还有手机键盘没有的 Esc、Ctrl 和方向键。",
      items: [
        ["移动指针", "单指在触控板滑动，划得越快移得越远"],
        ["左键点击", "直接点屏幕对应位置，或在触控板上轻点指针所在处"],
        ["右键点击", "双指轻点"],
        ["滚动", "双指上下滑，或按住滚球推动"],
        ["拖拽窗口", "轻点后立刻移动"],
        ["放大画面", "双指捏合缩放"],
        ["Mac 切换桌面 / 调度中心", "三指上滑或左右滑"],
      ],
      foot: "在另一台电脑的浏览器里使用更简单：直接用你的鼠标和键盘，也支持全屏。",
    },
    comparison: {
      heading: "与其他远程桌面工具对比",
      label: "Veynode 与 Chrome Remote Desktop、RustDesk、VNC 对比",
      names: ["Veynode", "Chrome Remote Desktop", "RustDesk", "VNC / 屏幕共享"],
      rows: [
        [
          "手机端使用方式",
          "浏览器 Web App，自带下方触控板，免商店下载",
          ["需装 App（支持触控板模式）", CHROME],
          ["需装 App", RUSTDESK],
          "需装 VNC 客户端",
        ],
        ["同屏运行 Coding Agent", "支持：Claude Code、Codex、终端、Git 与 localhost", "不支持", "不支持", "不支持"],
        ["Agent 操作桌面时人工接管", "支持：一碰触控板 Agent 自动暂停", "不支持", "不支持", "不支持"],
        [
          "网络连接与中继",
          "内置端到端加密网关，支持一条命令自托管",
          "Google 账号中继",
          "官方或自建中继",
          "通常需要 Tailscale 等 VPN",
        ],
        ["开源与遥测", "AGPL-3.0，零遥测", "闭源", "AGPL-3.0", "视具体实现而定"],
      ],
    },
    setup: {
      heading: "三步开启浏览器远程桌面",
      command: SHELL_LINE,
      steps: [
        "在 app.veynode.com 免费注册账号，并在 Mac 或 Linux 终端粘贴上方命令（Windows 11 可直接从 Microsoft Store 安装并登录）。",
        "首次在电脑旁设置一次：Mac 需在 Veynode 设置 → Computers 中开启「辅助功能」和「屏幕录制」；Windows 无需额外设置；Linux 需使用 X11 / Xorg 会话。",
        "在手机浏览器打开 app.veynode.com 登录，点击电脑图标即可直接通过触控板操控桌面。",
      ],
      outro: "Veynode 不收集任何使用统计和崩溃报告，所有画面、按键和对话都在设备之间端到端加密，中继网关无法读取内容。",
    },
    limits: {
      heading: "当前限制（如实说明）",
      items: [
        "电脑重启后需先在本地登录系统一次，远程不显示登录界面和 FileVault 解锁界面。",
        "Windows 端远程不显示管理员权限确认（UAC）弹窗。",
        "Linux 暂不支持 Wayland 桌面远程（请改用 X11 / Xorg 会话；终端与 Agent 仍可在无桌面服务器上正常运行）。",
        "仅支持 Apple silicon（M 系列）Mac，不支持 Intel Mac；Linux 需要 glibc（不支持 Alpine）。",
        "在 Mac 和 Windows 上使用麦克风，需要先在 Settings 里安装驱动。",
      ],
    },
    moreLinks: [
      ["/zh/agent-remote-desktop", "AI 编程 Agent 远程桌面接管"],
      ["/zh/claude-code-on-phone", "手机远程使用 Claude Code"],
      ["/zh/mac-mini-server", "Mac mini 24小时跑 Claude Code"],
      ["/self-hosting", "一条命令自建中继网关"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
      ["/privacy", "隐私说明（零遥测）"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "为什么要在屏幕下面单独放一块触控板，而不是直接戳画面？",
        answer:
          "桌面软件的关闭按钮、菜单和输入框对手机手指来说太小，直接点还会挡住目标。Veynode 把触控板放在屏幕下方，单指精准移动指针时整块画面始终清晰可见，底部还有 Esc、Ctrl 和方向键方便输入快捷键。",
      },
      {
        asks: "不用装 App Store 应用，安全性怎么样？",
        answer:
          "Veynode 的画面、键盘输入和聊天内容在设备之间端到端加密，中继网关无法读取任何明文，只有你账号下的设备能接入。你也可以用一条命令自建网关，完全不经过官方中继。",
      },
      {
        asks: "需要配置路由器端口转发或 Tailscale 吗？",
        answer: "不需要。每台电脑主动连接端到端加密网关，开箱即可跨网络远程访问，无需公网 IP、端口映射或 VPN。",
      },
      {
        asks: "电脑锁屏或休眠了还能连上吗？",
        answer:
          "已锁屏的 Mac 可以从手机解锁；Windows 要先在 Settings 里开启，Microsoft Store 版不支持。电脑休眠后则无法连接，建议在系统设置中关闭自动休眠。Agent 正在执行任务时，Veynode 会自动阻止电脑空闲休眠。",
      },
    ],
    cta: CTA,
  },
  "agent-remote-desktop": {
    title: "AI 编程 Agent 远程桌面接管（Claude Code / Codex）· Veynode",
    description:
      "当 Claude Code 或 Codex 在家里卡在 OAuth 登录、2FA、系统弹窗或原生 GUI 应用时，Veynode 让你在手机浏览器直接切进桌面接管，还能在聊天里 @另一台电脑让 Agent 跨机操作软件。",
    headline: "专为 Coding Agent 设计的远程桌面",
    lead: "当 Claude Code 或 Codex 卡在 OAuth 登录、系统弹窗或原生桌面应用时，Veynode 让你在手机上直接切进同一台电脑的桌面接管操作——或者在聊天里用 @ 指定另一台电脑，看着 Agent 跨机操作那台机器上的软件。下面可直接体验。",
    hero: "across",
    tryLabel: "点击下方指令，或直接在输入框里试着输入 @：",
    walls: {
      heading: "什么时候纯聊天和 SSH 会彻底卡住",
      intro: "在手机上看 Agent 聊天很简单，但只要任务碰到图形界面，纯聊天工具和 SSH 就会让人卡壳：",
      items: [
        ["OAuth 登录、2FA 与人机验证：", "Agent 唤起浏览器登录或等待真人验证时，必须有人去点桌面。"],
        ["macOS / Windows 系统弹窗：", "权限请求、钥匙串或安装向导会直接堵住后续命令。"],
        ["出门前忘了开远程会话：", "Claude Code 还开在家里终端里没敲 /remote-control，纯聊天客户端连不上。"],
        ["调试原生桌面软件和模拟器：", "内网穿透只能转发 localhost 网页，看不了 SwiftUI、Electron、Unity 等桌面界面。"],
        ["Computer Use 中途需要接管：", "看着 Agent 操作屏幕，一旦点偏立刻用手机触控板接管。"],
      ],
    },
    comparison: {
      heading: "三种远程处理桌面任务的方案对比",
      label: "Veynode 与 Remote Control 加 Chrome Remote Desktop 及 SSH 加 VNC 对比",
      names: ["Veynode", "Remote Control + Chrome Remote Desktop", "SSH + VNC"],
      rows: [
        ["手机上要开几个应用", "1 个浏览器 Web App", "2 个 App 来回切", "SSH 客户端 + VNC 客户端"],
        ["Agent 卡在登录/弹窗时", "点通知直接切到聊天旁的桌面标签", "手动切 App 再翻窗口", "开 VPN 再连 VNC 找窗口"],
        ["与 Agent 共享控制权", "支持：你一碰触控板，Agent 自动等待", "不支持：远程桌面不知道 Agent 在干嘛", "不支持"],
        ["跨电脑 @ 控其他机器软件", "支持：聊天里输入 @电脑名，先询问再执行", "不支持", "不支持"],
        ["忘了提前开远程模式", "Veynode 后台常驻，随时能连", "必须先用远程桌面连上去启动", "必须先 SSH 上去开 tmux"],
        ["网络配置", "内置端到端加密网关或自建中继", "依赖厂商中继", "需要 Tailscale 等 VPN"],
      ],
    },
    setup: {
      heading: "快速上手",
      steps: [
        "在 app.veynode.com 免费创建账号，并把 Mac、Windows 或 Linux 电脑加入账号（免费不限台数）。",
        "在每台需要控屏或给 Agent 使用的 Mac 上，打开 Veynode 设置 → Computers 开启「辅助功能」和「屏幕录制」（Windows 与 Linux X11 无需额外授权）。",
        "在手机、iPad 或另一台电脑打开 app.veynode.com：需要人工处理时切到桌面标签，想跨机协作时在聊天里输入 @ 选择另一台电脑。",
      ],
      outro:
        "Veynode 不会未经许可就让 Agent 操作另一台电脑。输入 @ 后 Agent 会先征求你的同意，你也能在聊天旁边实时观看鼠标移动并随时中断。",
      picture: { shows: "desk", says: "聊天旁边就是完整桌面，手机触控板随时接管" },
    },
    limits: {
      heading: "当前限制",
      items: [
        "电脑重启后必须先在本地登录桌面一次，不显示系统登录界面。",
        "Windows 端不显示管理员 UAC 确认框。",
        "Linux 桌面端暂不支持 Wayland，需使用 X11 / Xorg。",
        "Mac 仅支持 Apple silicon（M 系列），不支持 Intel 芯片。",
      ],
    },
    moreLinks: [
      ["/zh/remote-desktop", "在线试玩手机触控板远程桌面"],
      ["/zh/mac-mini-server", "Mac mini 24小时跑 Claude Code"],
      ["/ios-simulator-remote", "浏览器/手机远程操作 Xcode iOS 模拟器"],
      ["/zh/claude-code-on-phone", "手机远程使用 Claude Code"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "出门在外遇到 OAuth 登录或 Passkey 弹窗怎么处理？",
        answer:
          "直接在手机上打开 Veynode 里的桌面标签，用下方触控板切到浏览器完成登录，再切回聊天标签让 Agent 继续执行即可。",
      },
      {
        asks: "忘记在电脑上运行 Claude Code remote-control 怎么办？",
        answer:
          "Veynode 作为后台守护进程开机自启，不用提前开任何远程开关，随时能从手机打开该电脑的桌面、新建对话或接续本地已有会话。",
      },
      {
        asks: "用 @ 让 Agent 控制另一台电脑安全吗？",
        answer:
          "Agent 在操作另一台电脑屏幕上的应用前会先弹窗询问你，确认后你能在聊天旁实时看到它的指针，随时触碰接管或中止。",
      },
      {
        asks: "只看 Xcode 的 iOS 模拟器或 Android 模拟器，可以不打开整个桌面吗？",
        answer:
          "可以。在 Veynode Marketplace 安装 iOS Simulator 或 Android Simulator MCP App，就能在聊天旁只串流模拟器画面并直接点击测试。",
      },
    ],
    cta: CTA,
  },
  "claude-code-on-phone": {
    title: "Claude Code 手机远程控制：3 种方法对比 · Veynode",
    description:
      "怎么用手机远程控制电脑上的 Claude Code？对比官方 Remote Control、SSH + tmux 和 Veynode 三种方法：各自需要什么、怎么设置、能不能用 API Key、关掉终端会不会断。iPhone 和安卓都适用。",
    headline: "用手机远程控制 Claude Code",
    lead: "Claude Code 继续在你的电脑上跑，手机负责看进度、批准操作和下指令。有三种方法：只有一台电脑、订阅了 Claude 套餐，用官方 Remote Control；习惯终端，用 SSH + tmux；有多台电脑、同时用 Codex、用 API Key，或者还想看网页预览和电脑桌面，用 Veynode。",
    disclosure: "我们开发了 Veynode。文中关于 Remote Control 和 Codex 的信息摘自各自官方文档（2026 年 12 月查阅）。",
    comparison: {
      heading: "三种方案横向对比",
      label: "手机远程使用 Claude Code 的三种方案对比",
      names: ["Veynode", "Remote Control", "SSH + tmux"],
      rows: [
        ["手机上看到的内容", "聊天 + 网页预览、Git Diff、终端、文件和完整桌面", "仅聊天", "仅终端"],
        ["支持的 Agent", "Claude Code、Codex、OpenCode 等统一列表", "仅 Claude Code", "任意 CLI Agent"],
        [
          "前置条件",
          "电脑安装 Veynode 与免费账号（支持 API Key）",
          ["需 Pro/Max/Ultra/Team/Enterprise，不支持 API Key", REMOTE_CONTROL],
          "SSH 服务、SSH 客户端与 Tailscale 等网络工具",
        ],
        [
          "关闭电脑终端窗口后",
          "Agent 继续在后台运行",
          ["会话离线，直到重新打开", `${REMOTE_CONTROL}#limitations`],
          "在 tmux 内继续运行",
        ],
        [
          "等待审批时推送通知",
          "支持（加到主屏幕后推送）",
          ["支持", `${REMOTE_CONTROL}#mobile-push-notifications`],
          "原生不支持",
        ],
        ["远程控制整机桌面", "支持（自带触控板）", "不支持", "不支持"],
        ["多台电脑统一管理", "所有电脑在一个列表里", "各会话分别显示电脑名", "每台机器单独建连接"],
      ],
    },
    setup: {
      heading: "用 Veynode 在手机上配置步骤",
      command: SHELL_LINE,
      steps: [
        "在 app.veynode.com 免费注册账号（不限电脑台数）。",
        "在运行 Claude Code 或 Codex 的 Mac / Linux 终端粘贴上方命令，并执行 vn login 绑定账号（Windows 11 直接在 Microsoft Store 安装登录）。",
        "手机打开 app.veynode.com 登录，通过 Safari「分享 → 添加到主屏幕」（或 Android 浏览器安装），获得全屏图标与推送能力。",
        "在 Settings → Notifications 开启通知：Agent 暂停等审批或完成任务时会第一时间提醒你。",
        "点击 New，选择电脑、项目目录和 Claude Code / Codex 即可随时对话与审批。",
      ],
      outro:
        "代码和登录凭据始终留在你自己的电脑里，Veynode 后台只占约 87 MB 内存（macOS，2026 年 12 月实测），设备间通信全程端到端加密。",
      picture: { shows: "publish", says: "Claude Code 等待执行命令时，直接在手机上查看并审批" },
    },
    limits: {
      heading: "限制与注意事项",
      items: [
        "电脑需要保持开机唤醒（Agent 工作时 Veynode 会防止空闲休眠，但合上笔记本盖子仍会休眠）。",
        "Veynode 没有 App Store / Google Play 原生应用，以 Web App（PWA）形态运行在主屏幕上。",
        "大段代码依然更适合在大屏阅读，手机最适合审批、查看预览、验收结果和小幅修改。",
      ],
    },
    moreLinks: [
      ["/zh/codex-from-phone", "手机远程控制 Codex 的 3 种方法"],
      ["/zh/remote-desktop", "手机触控板远程桌面（实时演示）"],
      ["/zh/agent-remote-desktop", "Agent 卡在弹窗/登录时如何桌面接管"],
      ["/zh/mac-mini-server", "用 Mac mini 24小时跑 Claude Code"],
      ["/localhost-on-phone", "在手机上打开电脑 localhost 的 5 种方法"],
      ["/happy-coder-alternative", "Veynode vs Happy Coder vs VibeTunnel"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "支持 API Key 吗，还是只能用 Claude 订阅套餐？",
        answer:
          "都支持。Veynode 直接驱动你电脑上已安装并配置好的 Claude Code CLI，无论你使用的是订阅账号还是 API Key。",
      },
      {
        asks: "能同时在手机上用 Codex 吗？",
        answer: "可以。Claude Code、Codex、OpenCode 等会出现在同一个会话列表里，通知推送和远程桌面操作方式完全一致。",
      },
      {
        asks: "支持 iPad 吗？",
        answer:
          "支持。在 iPad Safari 打开 app.veynode.com 添加到主屏幕后，会利用宽屏把聊天和终端/Git/预览标签并排显示，并支持妙控键盘和触控板。",
      },
      {
        asks: "能接续在电脑终端里已经开始的对话吗？",
        answer:
          "可以。点击 New → Continue an earlier chat 即可选择本地已有会话；先退出原终端窗口，避免两个进程同时写入。",
      },
      {
        asks: "iPhone 怎么开启推送通知？",
        answer:
          "iOS 要求 Web App 先通过 Safari「分享 → 添加到主屏幕」，从桌面图标打开后在 Settings → Notifications 中开启即可收到审批提醒。",
      },
    ],
    cta: CTA,
  },
  "codex-from-phone": {
    title: "Codex 手机版怎么用？手机端连接电脑远程控制 Codex",
    description:
      "Codex 有手机版吗？怎么用手机连接电脑上的 Codex？对比 ChatGPT App、SSH + tmux 和 Veynode 三种方法，iPhone 和安卓都能用，包括 Linux 服务器、连接不上的解决办法和一步步的设置。",
    headline: "Codex 手机版：用手机连接电脑，远程控制 Codex",
    lead: "Codex 没有单独的手机 App，手机端的入口在 ChatGPT App 里。用手机连接电脑后，Codex 继续在电脑上跑，你在手机上看进度、批准操作、下指令。电脑是 Mac 或 Windows，并且装了 ChatGPT 桌面版，用 ChatGPT App 最简单。想直接连 Linux 服务器、只装了 Codex CLI，或者还同时用 Claude Code，用 Veynode。习惯终端，用 SSH + tmux。",
    disclosure: "我们开发了 Veynode。ChatGPT App 的信息来自 OpenAI 官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "三种方法对比",
      label: "手机远程控制 Codex 的三种方法对比",
      names: ["Veynode", "ChatGPT App", "SSH + tmux"],
      rows: [
        [
          "支持的电脑",
          "Mac（Apple silicon）、Windows 11、Linux，不接显示器也行",
          ["装了 ChatGPT 桌面版的 Mac 和 Windows", CODEX],
          "任何能 SSH 登录的电脑",
        ],
        [
          "电脑上要装什么",
          "Veynode 和 Codex CLI",
          ["ChatGPT 桌面版，不能只从 CLI 设置", CODEX],
          "SSH 服务、tmux 和 Codex CLI",
        ],
        [
          "要一直开着什么",
          "电脑开机即可，Veynode 在后台运行",
          ["电脑开机联网，ChatGPT 桌面版不能退出", CODEX],
          "电脑开机，tmux 会话还在",
        ],
        ["需要你时通知手机", "支持", ["支持", CODEX], "本身不支持"],
        ["其他 Agent", "Claude Code、OpenCode 等在同一个列表", "只有 Codex", "任何终端 Agent"],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      command: SHELL_LINE,
      steps: [
        "先在电脑上装好 Codex CLI 并登录。",
        "在 app.veynode.com 免费注册账号。",
        "Mac 或 Linux：在终端运行上面的命令，再运行 vn login 绑定账号。Windows 11：从 Microsoft Store 安装并登录。",
        "手机浏览器打开 app.veynode.com 登录，再「添加到主屏幕」。",
        "在 Settings → Notifications 打开通知，然后点 New，选电脑、文件夹和 Codex。",
      ],
      outro: "Codex 还是你自己装的那个，用它原来的登录方式。代码留在你的电脑上，设备之间的通信端到端加密。",
      picture: { shows: "home", says: "所有电脑上的 Codex 和 Claude Code 对话在一个列表里" },
    },
    limits: {
      heading: "限制",
      items: [
        "电脑必须开机。Agent 工作时 Veynode 会防止自动休眠，但合上笔记本仍会休眠。",
        "Veynode 是网页应用，App Store 和 Google Play 里没有。",
        "不支持 Intel 芯片的 Mac。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-codex-on-server", "在服务器上跑 Claude Code 和 Codex"],
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
      ["/zh/remote-desktop", "用手机远程控制整台电脑"],
      ["/zh/mac-mini-server", "远程控制 Mac mini"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "Codex 有手机版吗？",
        answer:
          "没有单独的 Codex App。官方的手机端在 ChatGPT App 里，iPhone 和安卓都有，用来连接装了 ChatGPT 桌面版的 Mac 或 Windows 电脑。Veynode 是另一个办法：手机上用浏览器打开，不用装 App，也能连 Linux 电脑和服务器。",
      },
      {
        asks: "Linux 服务器上的 Codex 能用手机控制吗？",
        answer:
          "可以用 Veynode：在服务器上装好 Codex CLI 和 Veynode，手机就能直接连，不需要桌面环境。OpenAI 的指南目前只把装了 ChatGPT 桌面版的 Mac 和 Windows 列为手机可控制的电脑；Linux 可以作为 SSH 主机加到桌面版里。",
      },
      {
        asks: "手机连不上 Codex 怎么办？",
        answer:
          "用 ChatGPT App 时，按 OpenAI 的说明检查：电脑没有休眠且已联网，ChatGPT 桌面版开着，「Allow other devices to connect」已打开，手机和电脑登录的是同一个账号和工作区。都对还不行，就重新扫码配对。",
      },
      { asks: "需要开端口或装 VPN 吗？", answer: "用 Veynode 不需要。设备通过加密网关相连，也可以自己部署网关。" },
      {
        asks: "能同时用 Claude Code 吗？",
        answer: "可以。Codex 和 Claude Code 在同一个列表里，通知和批准的方式一样。",
      },
    ],
    cta: CTA,
  },
  "mac-mini-server": {
    title: "Mac mini 远程控制：用手机连桌面，跑 Claude Code 和 Codex",
    description:
      "Mac mini 不接显示器，怎么远程控制？用手机、iPad 或另一台电脑的浏览器打开它的桌面，24 小时跑 Claude Code 和 Codex。包含防休眠设置、远程桌面权限、HDMI 假负载说明和三种方案对比。",
    headline: "远程控制 Mac mini，24 小时跑 Claude Code 和 Codex",
    lead: "Mac mini 放在家里不接显示器，也能随时远程控制：用手机、iPad 或另一台电脑的浏览器打开它的桌面，查看上面的 Claude Code 和 Codex、localhost 预览和 iOS 模拟器。Veynode 不需要 Tailscale，也不用做端口映射。下面对比三种方案，并一步步设置。",
    disclosure: "我们开发了 Veynode。Remote Control 相关信息摘自 Anthropic 官方文档（2026 年 12 月查阅）。",
    comparison: {
      heading: "三种远程连接 Mac mini 的方案",
      label: "远程运行 Mac mini 上 Coding Agent 的三种方案",
      names: ["Veynode", "Tailscale + SSH + tmux", "Remote Control"],
      rows: [
        [
          "支持的 Agent",
          "Claude Code、Codex、OpenCode 等统一管理",
          "任意 CLI Agent",
          ["仅 Claude Code", REMOTE_CONTROL],
        ],
        ["远程看到的界面", "聊天、终端、Git、localhost、iOS 模拟器与完整桌面", "仅终端", ["仅聊天", REMOTE_CONTROL]],
        ["网络配置", "无需 VPN，内置端到端加密网关", "需配 Tailscale 与远程登录（SSH）", "无需配置"],
        ["合上主力笔记本后", "Mac mini 上持续执行", "tmux 内持续执行", ["终端保持打开时持续执行", REMOTE_CONTROL]],
        ["Mac 完整屏幕控制", "支持（手机自带触控板）", "不支持（需另配屏幕共享 / VNC）", "不支持"],
        ["等待审批时通知", "支持", "原生不支持", ["支持", `${REMOTE_CONTROL}#mobile-push-notifications`]],
      ],
    },
    setup: {
      heading: "把 Mac mini 配成远程 Agent 服务器",
      command: "sudo pmset -a sleep 0 displaysleep 10",
      steps: [
        "防止 Mac mini 休眠：在「系统设置 → 能源」中开启「显示器关闭时防止自动进入睡眠」，或运行上方 pmset 命令。",
        "在 Mac mini 上安装好 Claude Code、Codex CLI 以及 Xcode 等本地开发工具链。",
        "运行 curl -fsSL https://app.veynode.com/install.sh | sh 安装 Veynode（自动后台常驻并开机自启）。",
        "在 app.veynode.com 注册免费账号并在 Mac mini 上执行 vn login 绑定。",
        "如果还需要远程桌面，在 Veynode 设置 → Computers 中开启「辅助功能」和「屏幕录制」。之后随时从笔记本、iPad 或手机打开 app.veynode.com 即可。",
      ],
      outro:
        "无需公网 IP、无需路由器转发，也不必把代码上传到云端容器。所有设备之间通过端到端加密网关通信，也可以一条命令自托管网关。",
      picture: { shows: "desk", says: "无头 Mac mini 的完整桌面与 Agent 全部装进手机" },
    },
    limits: {
      heading: "注意事项与限制",
      items: [
        "仅支持 Apple silicon（M 系列）Mac mini，系统需 macOS 13 或更高版本；不支持 Intel Mac mini。",
        "重启后需要在本地登录一次 macOS，远程桌面与 GUI 应用才会就绪（不显示 FileVault 与登录画面）。",
        "定时任务要等有人登录 macOS 之后才会运行；登录前就要跑的脚本请用 launchd。",
      ],
    },
    moreLinks: [
      ["/zh/remote-desktop", "体验手机触控板远程控制桌面"],
      ["/zh/agent-remote-desktop", "Agent 卡在弹窗/登录时远程接管"],
      ["/ios-simulator-remote", "从手机/iPad/Windows 远程用 Xcode iOS 模拟器"],
      ["/zh/claude-code-on-phone", "手机远程使用 Claude Code"],
      ["/self-hosting", "一条命令自建中继网关"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "怎么用 iPhone 或 iPad 远程控制 Mac mini？",
        answer:
          "在 Mac mini 上安装 Veynode 并登录账号，在 Settings → Computers 里允许「辅助功能」和「屏幕录制」，然后用 iPhone 或 iPad 的浏览器打开 app.veynode.com，点这台 Mac mini 就能看到并操作它的桌面。重启后需要先登录一次 macOS。",
      },
      {
        asks: "为什么要把 Coding Agent 放在 Mac mini 上而不是主力笔记本？",
        answer:
          "合上笔记本或切换网络时长时间任务不会中断，个人隐私文件与 Agent 运行环境物理隔离，而且 macOS 能本地运行 Xcode 和 iOS 模拟器。",
      },
      {
        asks: "无显示器使用时一定要插 HDMI 显卡欺骗器吗？",
        answer:
          "跑 Coding Agent、终端、Git 和 localhost 网页预览完全不需要。如果无显示器时还要用远程桌面或 GUI 应用，有时需要虚拟显示器工具或 HDMI 欺骗器来保持桌面分辨率。",
      },
      {
        asks: "能不能在同一个界面同时管 Mac mini 和主力笔记本？",
        answer:
          "可以。把多台电脑绑定到同一个 Veynode 账号即可免费统一管理，所有会话排在同一列表里，还能用 @ 让 Agent 跨机操作另一台机器的软件。",
      },
      {
        asks: "能从 Windows、Linux 或 iPad 远程操作 Mac mini 上的 iOS 模拟器吗？",
        answer:
          "可以。在 Mac mini 上安装 Veynode 的 iOS Simulator MCP App，就能在任意设备的浏览器里实时看到并点击模拟器画面。",
      },
    ],
    cta: CTA,
  },
  "claude-code-auto-resume-after-limit": {
    title: "Claude Code、Codex 额度重置后自动继续：设置方法 · Veynode",
    description:
      "Claude Code 额度用完后，可以等重置后自动继续。怎么打开、为什么有时不继续、周额度怎么办，Codex 没有这个选项时怎么做，以及怎么用手机设置。",
    headline: "额度重置后，让 Claude Code 和 Codex 自动继续",
    lead: "Claude Code 自己就能做到：从 2.1.234 版起，它会在开着的终端里等，额度重置后接着干。Codex 我们没有找到这个选项。用 Veynode，两个都是一个开关，手机上也能开，而且不用一直开着窗口。",
    disclosure: "我们开发了 Veynode。Claude Code 和 Codex 的信息来自官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "哪些会自动继续",
      label: "额度用完后哪些工具会自动继续",
      names: ["Veynode", "终端里的 Claude Code", "Claude Desktop", "Codex CLI"],
      rows: [
        [
          "重置后自动继续",
          "会，在那个对话里打开开关即可",
          ["会，2.1.234 版起默认开启", WAIT],
          ["会，在额度卡片上勾选", LIMIT],
          ["没找到这个选项，已有人提需求", CODEX_ASKED],
        ],
        ["几天后才重置（周额度）", "同一个开关", ["要自己手动开始等待", WAIT], "文档没有说明", "–"],
        ["关掉窗口以后", "继续在后台等", ["退出 Claude Code，等待就取消", WAIT], "文档没有说明", "–"],
        ["重置时电脑在休眠", "电脑醒来后继续", ["休眠超过约 30 分钟，要按一下 Enter", WAIT], "文档没有说明", "–"],
        ["最多连续几次", "3 次", ["3 次", WAIT], "文档没有说明", "–"],
        ["用手机设置", "可以", ["Remote Control 不行，只能在终端里设", WAIT], "文档没有说明", "–"],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      steps: [
        "在装了 Claude Code 或 Codex 的电脑上安装 Veynode，然后开始一个对话。",
        "额度用完时，对话里会出现一张卡片，写着几点重置。打开卡片上的开关；默认是关的。",
        "想换一句话再发，就先写好，在 + 菜单里选 Send later → When the limit resets。",
        "页面可以关掉。Veynode 在后台等，到点就发。",
      ],
      outro: "手机上看到的是同一张卡片，操作也一样。",
      picture: { shows: "home", says: "所有电脑上的 Claude Code 和 Codex 对话在一个列表里" },
    },
    more: [
      {
        heading: "Claude Code 为什么没有自动继续",
        intro:
          "先运行 claude --version，确认是 2.1.234 或更高，并在 /config 里打开「Continue automatically at usage limit」。还是不行，多半是下面的原因：",
        items: [
          ["终端关掉了。", "用 claude --resume 恢复会话后，等待不会重新开始，要自己发一条消息。"],
          ["是后台会话或 claude -p。", "这两种不支持等待。"],
          ["是通过 Remote Control 用的。", "需要有人在那台电脑的终端里运行 /rate-limit-options。"],
          [
            "用完的是周额度。",
            "离重置超过 24 小时，要运行 /rate-limit-options，选「Wait here, then continue automatically」。",
          ],
          ["它在等你批准操作。", "继续之后照样会问权限，没人回答就停在那里。"],
          ["用的是 API key。", "API 按量计费，没有可等的重置时间。"],
        ],
      },
      {
        heading: "不用 Veynode，Codex 怎么继续",
        intro:
          "用 /status 看几点重置，到时候运行 codex resume --last。也可以留一条会等的命令。下面这条用于 Mac：等 3 小时，然后继续这个文件夹里最近的一次会话。",
        command: "caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'",
        items: [["注意权限。", "它运行时不会问你，用的是你给 codex exec 设的权限，先检查一下。"]],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "只有 Agent 说明了几点重置，才会有这个开关，不是每个 Agent 都会说。",
        "到点时电脑要开着、没有休眠；否则等电脑醒来再继续。",
        "夜里它要是请求权限，一样会等你回答。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-laptop-closed", "合上笔记本，Claude Code 还会继续跑吗？"],
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
      ["/zh/codex-from-phone", "用手机远程控制 Codex"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "Claude Code 额度重置后会自动继续吗？",
        answer:
          "会。2.1.234 版起，用 claude.ai 订阅登录、终端会话开着，就会自动继续。后台会话、claude -p 和 API key 不会。离重置超过 24 小时的，要用 /rate-limit-options 手动开始等待。",
      },
      {
        asks: "Codex 额度重置后会自动继续吗？",
        answer:
          "截至 2026 年 12 月 28 日，我们在 OpenAI 的文档里没有找到这个选项，GitHub 上的相关需求也还没关闭。可以手动运行 codex resume，或者在 Veynode 里打开开关。",
      },
      {
        asks: "这样能绕过额度限制吗？",
        answer: "不能，额度不会变多。Agent 只是等到重置，再用新的额度，你睡觉时也会用。",
      },
      {
        asks: "怎么关掉 Claude Code 的自动继续？",
        answer:
          "在空的输入框里按 Esc，可以取消这一次。想一直关着，就在 /config 里关掉「Continue automatically at usage limit」。",
      },
    ],
    cta: CTA,
  },
  "claude-code-laptop-closed": {
    title: "合上笔记本，Claude Code 还会继续跑吗？关终端、休眠、24 小时运行",
    description:
      "合上盖子笔记本就休眠，Claude Code 和 Codex 会停住。关终端、合盖、关机分别会怎样，以及怎样让它们一直跑：云端、常开的电脑，或让笔记本合盖不休眠。",
    headline: "合上笔记本，Claude Code 还会继续跑吗？",
    lead: "在这台笔记本上不会。除非你改过设置，合上盖子它就会休眠，Claude Code 和 Codex 都停住，等它醒来再继续。想合上电脑、活儿照干，就得让 Agent 在不休眠的地方跑：云端，或者你另一台常开的电脑，用笔记本和手机都能连上。",
    disclosure: "我们开发了 Veynode，它对应的是第二种办法。其他工具的信息来自官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "关掉不同的东西，结果有什么不同",
      label: "关终端、合盖、关机后 Agent 会怎样",
      names: ["Veynode", "终端里的 claude", "claude --bg", "云端 Claude Code"],
      rows: [
        ["关掉终端或网页", "继续", ["结束", AGENTS], ["继续", AGENTS], ["继续", CLOUD]],
        ["合上笔记本", "停住，醒来后继续", "停住，醒来后继续", ["停住，醒来后继续", AGENTS], ["继续", CLOUD]],
        ["关机", "停止，对话保留", "结束", ["停止", AGENTS], ["继续", CLOUD]],
        [
          "在哪里运行",
          "你的电脑，能用上面的文件和程序",
          "你的电脑",
          "你的电脑",
          ["Anthropic 的服务器，用 GitHub 上的副本", CLOUD],
        ],
        ["支持的 Agent", "Claude Code、Codex、OpenCode 等", "Claude Code", "Claude Code", "Claude Code"],
      ],
      note: "Codex 也有云端：OpenAI 说，电脑休眠时云端任务可以继续。",
    },
    setup: {
      heading: "在常开的电脑上跑，用 Veynode 连",
      command: SHELL_LINE,
      steps: [
        "找一台常开的电脑：Mac mini、装了 Linux 的旧电脑或租来的服务器都行。装好 Claude Code 或 Codex 并登录。",
        "Mac 或 Linux（SSH 也行）：运行上面的命令，再运行 vn login。Windows 11：从 Microsoft Store 安装。",
        "在笔记本上打开 app.veynode.com，在那台电脑上开始一个对话。",
        "合上笔记本。Agent 继续跑，手机上能看到同一个对话。",
      ],
      outro:
        "Agent 工作时，Veynode 会防止那台电脑自动休眠。在 Settings → Computers 里，Prevent sleep 还可以设成 Always。",
      picture: { shows: "home", says: "所有电脑的对话，也包括常开的那台" },
    },
    more: [
      {
        heading: "只有这一台笔记本怎么办",
        intro: "那就别让它休眠。放在桌上，别放包里，它会发热。",
        items: [
          [
            "不合盖，插着电源。",
            "Agent 工作时 Veynode 会防止休眠。只用终端的话，在 Mac 上用 caffeinate -i claude 启动。",
          ],
          ["MacBook 合盖。", "接上电源、外接显示器、键盘和鼠标。"],
          [
            "Windows 合盖不休眠。",
            "控制面板 → 电源选项 → 选择关闭笔记本计算机盖的功能，把「接通电源」设为「不采取任何操作」。",
          ],
          [
            "Linux 合盖不休眠。",
            "在 logind.conf 里设 HandleLidSwitch=ignore，然后重启。GNOME、KDE 等桌面可能还有自己的设置。",
          ],
        ],
      },
      {
        heading: "定时任务",
        intro: "同样要看到点时哪台电脑醒着。",
        items: [
          ["Claude Desktop。", "本地任务只在应用开着、电脑没休眠时运行；云端任务关机也能跑。"],
          ["Codex。", "要用本地文件的定时任务，电脑要开着，应用也要在运行。"],
          ["Veynode。", "在 Scheduled 里选电脑、文件夹和 Agent。电脑休眠时错过的，醒来后补跑一次。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "Veynode 不能让合上的笔记本保持运行，也不能唤醒休眠的电脑。",
        "Agent 请求权限时会等你回答，手机可以收到通知。",
        "Mac 重启后，要有人登录一次，Veynode 才会重新运行。",
      ],
    },
    moreLinks: [
      ["/zh/mac-mini-server", "远程控制 Mac mini"],
      ["/zh/claude-code-auto-resume-after-limit", "额度重置后自动继续"],
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "合上笔记本，Claude Code 会继续运行吗？",
        answer:
          "在这台笔记本上不会：合盖后它会休眠，Claude Code 停住，等它醒来。云端会话会继续，另一台常开电脑上的 Claude Code 也会。",
      },
      {
        asks: "合上笔记本，Codex 会继续运行吗？",
        answer: "本地的不会，原因一样。OpenAI 说云端任务在电脑休眠时可以继续。常开电脑上的 Codex CLI 也会继续。",
      },
      { asks: "caffeinate 合盖后有用吗？", answer: "没用。caffeinate -i 只防止没人用时自动休眠，合上盖子还是会休眠。" },
      { asks: "只是锁屏，会继续吗？", answer: "会，只要电脑没有休眠。锁屏或屏幕关闭不会让 Agent 停下。" },
      {
        asks: "怎么让 Claude Code 24 小时运行？",
        answer:
          "放在一台一直开着的电脑上，比如 Mac mini、装了 Linux 的旧电脑或租来的服务器，再用笔记本或手机连。套餐的额度限制不变。",
      },
    ],
    cta: CTA,
  },
  "antigravity-from-phone": {
    title: "手机远程控制 Google Antigravity：官方 App、浏览器和 Veynode",
    description:
      "怎么用手机控制电脑上的 Antigravity？对比官方手机 App、浏览器版 Remote Control 和 Veynode：系统要求、哪些地区不能用、要不要一直开着窗口、通知，以及电脑没出现在列表里怎么办。",
    headline: "用手机远程控制 Google Antigravity",
    lead: "只用 Antigravity，就用 Google 官方的手机 App：Antigravity Mobile。欧盟、英国和瑞士不提供这个 App，可以在浏览器里用 Google 的 Remote Control。想把 Antigravity 和 Claude Code、Codex 放在一个列表里，还要在手机上看整个电脑屏幕，用 Veynode。",
    disclosure: "我们开发了 Veynode。Antigravity 的信息来自 Google 官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "三种方法对比",
      label: "手机控制 Antigravity 的三种方法",
      names: ["Veynode", "Antigravity Mobile", "浏览器里的 Remote Control"],
      rows: [
        [
          "手机要求",
          "iPhone 和 Android，用浏览器打开",
          ["Android 14 或 iOS 26 及以上", AG_MOBILE],
          ["有浏览器就行", AG_REMOTE],
        ],
        ["欧盟、英国、瑞士", "可以用", ["不提供 App", AG_MOBILE], ["Google 说明当地支持网页版", AG_MOBILE]],
        [
          "电脑上要装什么",
          "Veynode 和 Antigravity CLI",
          ["Antigravity 桌面版或 CLI，并打开 Remote Control", AG_REMOTE],
          ["同左", AG_REMOTE],
        ],
        [
          "要一直开着什么",
          "不用，Veynode 在后台运行",
          ["桌面版或终端；用 agy remote-control start 就不用", AG_REMOTE],
          ["同左", AG_REMOTE],
        ],
        ["需要你时通知手机", "支持，要先添加到主屏幕", ["支持", AG_REMOTE], ["支持，要先添加到主屏幕", AG_REMOTE]],
        ["其他 Agent", "Claude Code、Codex、OpenCode 等在同一个列表", "只有 Antigravity", "只有 Antigravity"],
        ["云端 Agent", "不支持", ["支持（Remote Agents）", AG_CLOUD], ["支持（Remote Agents）", AG_CLOUD]],
        ["看整个电脑屏幕", "支持", "文档没有说明", "文档没有说明"],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      command: SHELL_LINE,
      steps: [
        "在电脑上装好 Antigravity CLI，运行 agy login 登录。",
        "在 app.veynode.com 免费注册账号。",
        "Mac 或 Linux：运行上面的命令，再运行 vn login。Windows 11：从 Microsoft Store 安装并登录。",
        "手机浏览器打开 app.veynode.com 登录，再「添加到主屏幕」。",
        "点 New，选电脑、文件夹和 Antigravity。",
      ],
      outro: "代码留在你的电脑上，设备之间的通信端到端加密。",
      picture: { shows: "home", says: "所有电脑上的 Agent 在一个列表里" },
    },
    more: [
      {
        heading: "用 Google 的 Remote Control",
        intro: "不装别的软件，也能用手机控制。",
        items: [
          [
            "桌面版。",
            "打开 Settings → Environments，开启 Enable Remote Control，再用 Antigravity Mobile 扫旁边的二维码。",
          ],
          ["没有手机 App。", "在手机浏览器里打开 Google 的 Remote Control 面板，用同一个 Google 账号登录。"],
          ["只用 CLI。", "在会话里输入 /remote-control。想在没开终端时也能连，运行一次 agy remote-control start。"],
        ],
      },
      {
        heading: "电脑没有出现在列表里",
        intro: "按 Google 的说明，先检查这几项：",
        items: [
          ["开关。", "电脑上的 Enable Remote Control 已打开。"],
          ["网络和休眠。", "电脑已联网，没有休眠。"],
          ["账号。", "手机和电脑登录的是同一个 Google 账号。"],
          ["终端。", "用 /remote-control 开的连接，关掉终端就断了；agy remote-control start 会一直在。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "Veynode 运行的是 Antigravity CLI，不是桌面版或编辑器，也没有 Google 云端的 Remote Agents。",
        "电脑要开着、没有休眠，合上的笔记本会休眠。",
        "Veynode 是网页应用，App Store 和 Google Play 里没有。",
        "不支持 Intel 芯片的 Mac。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
      ["/zh/codex-from-phone", "用手机远程控制 Codex"],
      ["/zh/remote-desktop", "用手机远程控制整台电脑"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "Antigravity 有手机 App 吗？",
        answer:
          "有，叫 Antigravity Mobile，2026 年 12 月推出，需要 Android 14 或 iOS 26 以上。欧洲经济区、英国和瑞士不提供。",
      },
      {
        asks: "不装 App 能用手机控制 Antigravity 吗？",
        answer:
          "能。在电脑上打开 Remote Control，再用手机浏览器打开 Google 的面板；或者在 Veynode 里运行 Antigravity CLI。",
      },
      {
        asks: "Linux 服务器上的 Antigravity 能用手机控制吗？",
        answer:
          "能。Google 的办法是 agy remote-control start，在 Linux 上开机就启动。用 Veynode 的话，在服务器上装好 Antigravity CLI 和 Veynode。两种都不需要桌面环境。",
      },
      {
        asks: "Veynode 会用我的 Google 套餐吗？",
        answer: "会。它运行你自己装的 Antigravity CLI，用它原来的登录，套餐额度不变。",
      },
    ],
    cta: CTA,
  },
  "claude-code-linux-app": {
    title: "Claude Code、Codex Linux 桌面版：Ubuntu、Fedora、Arch 怎么装",
    description:
      "Claude Code 和 Codex 有 Linux 桌面版吗？Claude Desktop、ChatGPT 桌面版和 Veynode 各支持哪些发行版，Linux 上还缺什么功能，没有显示器的服务器怎么用图形界面。",
    headline: "在 Linux 上用图形界面跑 Claude Code 和 Codex",
    lead: "现在两家都有官方 Linux 应用。在 Ubuntu 或 Debian 上用 Claude，选 Claude Desktop（测试版）；在 Ubuntu、Debian、Fedora 或 Arch 上用 Codex，选 ChatGPT 桌面版（预览版）。想在 Fedora 或 Arch 上给 Claude Code 配图形界面、两个 Agent 放在一起用，或者用在没有显示器的服务器上，选 Veynode。",
    disclosure: "我们开发了 Veynode。Claude Desktop 和 ChatGPT 的信息来自官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "三个应用对比",
      label: "Linux 上三个编程 Agent 应用对比",
      names: ["Veynode", "Claude Desktop", "ChatGPT"],
      rows: [
        [
          "支持的发行版",
          "使用 glibc 的发行版，如 Ubuntu、Debian、Fedora、Arch",
          ["Ubuntu 22.04、Debian 12 及以上；不支持 Fedora 和 Arch", CLAUDE_LINUX],
          ["Ubuntu 24.04 和 26.04、Debian 13、Fedora 43 和 44、Arch", CHATGPT_LINUX],
        ],
        ["Agent", "Claude Code、Codex、OpenCode、Antigravity 等", "Claude Code", "Codex"],
        [
          "形式",
          "浏览器页面，也可以用独立窗口",
          ["桌面应用，测试版", CLAUDE_LINUX],
          ["桌面应用，预览版", CHATGPT_LINUX],
        ],
        [
          "没有显示器的服务器",
          "直接装在服务器上，从哪里都能打开",
          ["在另一台电脑的应用里用 SSH 连", CLAUDE_SSH],
          ["在另一台电脑的应用里用 SSH 连", CHATGPT_REMOTE],
        ],
        [
          "Agent 操作屏幕上的其他应用",
          "支持，需要 X11",
          ["Linux 上还没有", CLAUDE_LINUX],
          ["Linux 上还没有", CHATGPT_LINUX],
        ],
        [
          "用手机控制",
          "支持",
          ["Claude Code 可用 Remote Control", REMOTE_CONTROL],
          ["OpenAI 的指南只列了 Mac 和 Windows", CHATGPT_REMOTE],
        ],
      ],
    },
    setup: {
      heading: "在 Linux 上安装 Veynode",
      command: SHELL_LINE,
      steps: [
        "装好 Claude Code 或 Codex 的 CLI 并登录。",
        "运行上面的命令。各发行版都是这一条，x64 和 arm64 通用。",
        "打开终端里显示的地址。想要独立窗口，运行 vn desktop。",
        "点 New，选文件夹和 Agent。",
        "想从别的设备连，在 app.veynode.com 免费注册，再运行 vn login。",
      ],
      outro: "只在一台电脑上用，不需要账号。每个对话旁边都有 Git、终端、文件和 Agent 做的网页。",
      picture: { shows: "desk", says: "在手机上看整个电脑桌面" },
    },
    more: [
      {
        heading: "你的发行版该选哪个",
        intro: "",
        items: [
          ["Ubuntu、Debian。", "版本够新的话三个都行。"],
          ["Fedora。", "Codex 用 ChatGPT 桌面版；Claude Code 用 CLI 或 Veynode。"],
          ["Arch。", "Codex 用 ChatGPT 桌面版；Claude Code 用 CLI 或 Veynode。"],
          ["Alpine。", "三个都不行。Veynode 需要 glibc，Alpine 用的是 musl。"],
        ],
      },
      {
        heading: "没有显示器的服务器",
        intro: "全程用 SSH 就能装好。",
        items: [
          ["安装。", "运行同一条命令，再运行 vn login，在任意设备上打开它给出的网页，把服务器加进账号。"],
          ["使用。", "之后在笔记本或手机上开对话，断开连接也会继续。"],
          ["退出登录后也要运行。", "如果 Veynode 提示退出登录后会停止，把它给出的 loginctl 命令运行一次。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "从别的设备看整个屏幕需要 X11。Fedora 43、Ubuntu 26.04 等自带的新版 GNOME 已经没有 X11 会话。",
        "在 Ubuntu 24.04 及以上，Veynode 自带的浏览器可能要授权一次，Veynode 会给出命令。",
        "不支持没有 glibc 的发行版。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
      ["/zh/codex-from-phone", "用手机远程控制 Codex"],
      ["/zh/claude-code-laptop-closed", "合上笔记本，Claude Code 还会继续跑吗？"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "Claude 有 Linux 桌面版吗？",
        answer:
          "有，目前是测试版，支持 Ubuntu 22.04 及以上和 Debian 12 及以上，里面带 Claude Code。Fedora、Arch 等，Anthropic 建议用 CLI。",
      },
      {
        asks: "Codex 有 Linux 桌面版吗？",
        answer:
          "有。Codex 在 ChatGPT 桌面版里，Linux 上是预览版，支持 Ubuntu 24.04 和 26.04、Debian 13、Fedora 43 和 44 以及 Arch。",
      },
      {
        asks: "Fedora 或 Arch 能装 Claude Desktop 吗？",
        answer:
          "截至 2026 年 12 月 28 日，官方只支持基于 Debian 的发行版，其他的包都是第三方做的。也可以直接用 Claude Code CLI，或者在 Veynode 里用它。",
      },
      {
        asks: "Wayland 能用吗？",
        answer: "Veynode 的对话、终端、Git 和网页都能用。只有从别的设备看和操作整个屏幕需要 X11。",
      },
    ],
    cta: CTA,
  },
  "claude-code-codex-on-server": {
    title: "服务器上跑 Claude Code、Codex：SSH、VPS、手机连接",
    description:
      "在云服务器或 VPS 上跑 Claude Code 和 Codex，用电脑或手机连：对比 tmux、Remote Control、ChatGPT 应用和 Veynode，附 SSH 断线、不能粘贴图片、Codex SSH 连接失败的解决办法。",
    headline: "在服务器上跑 Claude Code 和 Codex，用电脑或手机连",
    lead: "习惯用终端，SSH 加 tmux 就够了。只用 Claude Code，官方的 Remote Control 在服务器上也能用。Codex 要用官方手机 App 连，中间得有一台 Mac 或 Windows 电脑。Veynode 直接装在服务器上，两个 Agent 都能跑，用浏览器就能打开。",
    disclosure: "我们开发了 Veynode。其他工具的信息来自 Anthropic 和 OpenAI 的官方文档（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "四种方法对比",
      label: "在服务器上使用编程 Agent 的四种方法",
      names: ["Veynode", "SSH + tmux", "Claude Code 自带功能", "ChatGPT 应用 + SSH"],
      rows: [
        ["支持的 Agent", "Claude Code、Codex、OpenCode 等在同一个列表", "能在终端里运行的都行", "Claude Code", "Codex"],
        [
          "用手机连",
          "支持，用浏览器打开",
          "用 SSH App，在终端里操作",
          ["支持（Remote Control）", RC],
          ["要经过一台开着 ChatGPT 应用的 Mac 或 Windows 电脑", CHATGPT_REMOTE],
        ],
        [
          "断开连接后",
          "继续跑",
          "在 tmux 里会继续跑",
          ["继续跑，Remote Control 要在 tmux 里启动", RC_LIMITS],
          "文档没有说明",
        ],
        [
          "端口和 VPN",
          "不用开端口",
          "SSH 要能连到服务器",
          ["Remote Control 不用开端口；Claude Desktop 要用 SSH", RC],
          ["SSH 要能连到服务器", CHATGPT_SSH],
        ],
        [
          "粘贴图片",
          "支持，直接粘贴到消息里",
          "经常失败，服务器读不到你的剪贴板",
          "在 Claude 应用里可以",
          "文档没有说明",
        ],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      command: SHELL_LINE,
      steps: [
        "在服务器上装好 Claude Code 或 Codex 的 CLI 并登录。Codex 没有浏览器时用 codex login --device-auth。",
        "还在 SSH 里，运行上面的命令。",
        "再运行 vn login。它会给出一个网页，在任意设备上打开，免费注册并添加这台服务器。",
        "在电脑或手机上打开 app.veynode.com，点 New，选服务器、文件夹和 Agent。",
      ],
      outro: "现在可以断开 SSH 了。如果 Veynode 提示退出登录后会停止，把它给出的 loginctl 命令运行一次。",
      picture: { shows: "home", says: "服务器和其他电脑在一个列表里" },
    },
    more: [
      {
        heading: "用 SSH + tmux",
        intro: "先连上服务器，开一个断线也不会结束的会话：",
        command: "tmux new -s work",
        items: [
          ["启动。", "在里面运行 claude 或 codex。"],
          ["离开。", "先按 Ctrl+B，再按 D，它会继续跑。"],
          ["回来。", "运行 tmux attach -t work，手机上的 SSH App 也可以。"],
          ["用 Claude 手机 App 连。", "在这个 tmux 会话里运行 claude remote-control。"],
        ],
      },
      {
        heading: "SSH 里不能粘贴图片",
        intro: "Ctrl+V 读的是 Claude Code 所在电脑的剪贴板。用 SSH 时那是服务器，而截图在你自己的电脑上。",
        items: [
          ["把文件传过去。", "在自己的电脑上运行 scp shot.png you@server:/tmp/，再在消息里写 /tmp/shot.png。"],
          ["改用浏览器或 App。", "在 Veynode 里直接把图片粘贴到消息里，它会一起传到服务器。手机上可以加照片。"],
        ],
      },
      {
        heading: "Codex SSH 连接失败",
        intro: "ChatGPT 应用连不上服务器时，按 OpenAI 的指南依次检查：",
        items: [
          ["SSH 本身。", "在装了应用的电脑上，终端里要能用 ssh 连上服务器。"],
          ["配置。", "服务器要在 ~/.ssh/config 里有单独的一条。带通配符的条目会被忽略。"],
          ["服务器上的 Codex。", "要装好并登录，而且登录 shell 的 PATH 里能找到 codex。"],
        ],
      },
      {
        heading: "让 Agent 自己跑之前",
        intro: "",
        items: [
          ["账号。", "给它单独的用户，不要用 root，只放工作需要的密钥。"],
          ["SSH。", "只允许密钥登录，关掉密码登录。"],
          ["Git。", "经常推送，Agent 改坏了还能回退。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "Veynode 需要使用 glibc 的 Linux，如 Ubuntu、Debian、Fedora，不支持 Alpine。",
        "没有桌面的服务器就没有屏幕可看，对话、终端、Git 和网页都能用。",
        "Veynode 是网页应用，App Store 和 Google Play 里没有。",
      ],
    },
    moreLinks: [
      ["/zh/several-computers", "在另一台电脑上接着聊"],
      ["/zh/codex-from-phone", "用手机远程控制 Codex"],
      ["/zh/claude-code-laptop-closed", "合上笔记本，Claude Code 还会继续跑吗？"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "不经过 Mac 或 Windows，手机能直接连 Linux 服务器上的 Codex 吗？",
        answer:
          "用 Veynode 可以：它就装在服务器上，手机用浏览器打开。ChatGPT 手机 App 只能连 Mac 或 Windows 电脑，再由那台电脑通过 SSH 连服务器。OpenAI 客服在 2026 年 10 月确认过，目前不能直接连。",
      },
      {
        asks: "服务器要多大内存？",
        answer: "Anthropic 对 Claude Code 的要求是 4 GB 以上，x64 或 ARM64。你自己的构建和测试要另算。",
      },
      {
        asks: "SSH 断开，Claude Code 会停吗？",
        answer:
          "直接在 SSH 里运行会停，它随终端一起结束。放在 tmux 或 screen 里，或者用在后台运行的 Veynode，就会继续。",
      },
      {
        asks: "服务器没有浏览器，怎么登录？",
        answer:
          "Claude Code 会显示一个网址，在任意设备上打开，再把得到的代码粘贴回来。Codex 运行 codex login --device-auth，要先在 ChatGPT 账号的安全设置里打开设备代码登录。",
      },
      { asks: "一定要租 VPS 吗？", answer: "不用。一直开着的电脑都行，比如装了 Linux 的旧笔记本或 Mac mini。" },
    ],
    cta: CTA,
  },
  "several-computers": {
    title: "Claude Code、Codex 多设备同步：在多台电脑和手机上接着聊",
    description:
      "Claude Code 和 Codex 能多设备同步吗？对话、设置和记忆，哪些会同步，哪些不会。对比在多台电脑和手机上接着聊的四种方法，附手动迁移 Claude Code 会话的步骤。",
    headline: "Claude Code 和 Codex 多设备同步：换台电脑接着聊",
    lead: "Claude Code 和 Codex 可以装在多台电脑上，但本地对话不会自动同步，只留在开始它的那台电脑上。想在另一台电脑或手机上接着聊，最省事的办法是远程打开它，不用同步文件。Claude Code 和 Codex 都能这样打开自己的对话；Veynode 两个都行，所有电脑的对话在一个列表里，还能把对话连同没提交的改动搬到另一台电脑。",
    disclosure:
      "我们开发了 Veynode。其他工具的信息来自 Anthropic 和 OpenAI 的官方文档（2026 年 12 月 28 日和 29 日查阅）。",
    comparison: {
      heading: "多设备接着聊：四种方法对比",
      label: "换电脑接着聊的四种方法",
      names: ["Veynode", "Claude Code", "ChatGPT 应用里的 Codex", "文件同步工具"],
      rows: [
        [
          "怎么接着聊",
          "从另一台电脑打开，也可以用 Continue on 搬过去",
          ["一样，用 Remote Control", RC],
          ["一样，也可以用 Hand off 搬过去", HAND_OFF],
          "把对话文件拷过去",
        ],
        [
          "原来的电脑要开着",
          "要；用 Continue on 搬走后不用",
          ["要", RC],
          ["要；用 Hand off 搬走后不用", CHATGPT_REMOTE],
          "拷完就不用",
        ],
        [
          "第二台电脑上要有代码",
          "只有 Continue on 要：Git 仓库；那边没有的话会一起带过去",
          "不用",
          ["只有 Hand off 要：同一个 Git 仓库", HAND_OFF],
          "要，最好放在相同的路径",
        ],
        ["支持的 Agent", "Claude Code、Codex、OpenCode 等在同一个列表", "Claude Code", "Codex", "看工具"],
        [
          "支持的电脑",
          "Mac（Apple 芯片）、Windows 11、Linux",
          "Mac、Windows、Linux",
          ["Mac 和 Windows，其他的用 SSH", CHATGPT_REMOTE],
          "看工具",
        ],
        ["手机上也能接着聊", "支持", ["支持", RC], ["支持", CHATGPT_REMOTE], "不支持"],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      command: SHELL_LINE,
      steps: [
        "在 app.veynode.com 免费注册，电脑数量不限。",
        "第一台电脑：Mac 或 Linux 运行上面的命令，再运行 vn login；Windows 11 从 Microsoft Store 安装并登录。",
        "其他电脑也这样做，没有桌面的服务器也行。",
        "在一台电脑上开始对话，在另一台或手机上打开同一个对话。",
      ],
      outro: "Agent 在代码所在的电脑上继续跑，用那台电脑上的套餐和登录。设备之间的通信端到端加密。",
      picture: { shows: "home", says: "三台电脑的对话在一个列表里" },
    },
    more: [
      {
        heading: "用 Veynode 把对话搬到另一台电脑",
        intro: "适合要合上原来那台，或者另一台更适合接着做的时候。对话要在 Git 仓库里。",
        items: [
          ["选电脑。", "在对话的菜单里点 Continue on，选要搬去的电脑。搬的时候两台都要开着并联网。"],
          ["选文件夹和 Agent。", "也可以保持默认。那台电脑上还没有这个项目的话，会一起带过去。"],
          ["点 Move chat。", "Agent 还在干活时，按钮会变成 Move when done，做完自动搬。"],
          [
            "在那边接着做。",
            "之前的对话和没提交的改动都在，原来的电脑可以关了。以后还能从同一个菜单搬回来。特别大的文件等不会带走的内容，窗口里会列出来。",
          ],
        ],
      },
      {
        heading: "Claude Code 哪些会多设备同步",
        intro: "",
        items: [
          ["对话：不会。", "会话文件留在运行它的那台电脑上。"],
          [
            "个人设置：不会。",
            "~/.claude/settings.json 只管这台电脑。项目里的 .claude/settings.json 提交后会跟着 Git 走。",
          ],
          [
            "记忆：看是哪一种。",
            "项目里的 CLAUDE.md 跟着 Git 走；Claude 自己记下的内容存在本机的用户文件夹里，不会同步。",
          ],
          ["技能：账号里的会。", "用 claude.ai 账号登录后，账号里的技能会自动下载；~/.claude/skills 里的不会同步。"],
          ["用 Veynode 远程打开，就不必同步这些。", "你打开的是原来那台电脑上的对话，设置和记忆都在那里。"],
        ],
      },
      {
        heading: "手动迁移 Claude Code 会话",
        intro: "不用 Veynode，而原来的电脑要关机或换掉时，可以这样做。先在旧电脑上找到会话文件：",
        command: "ls -t ~/.claude/projects/*/*.jsonl",
        items: [
          ["先结束会话。", "代码用 Git 带到新电脑，会话文件里没有代码。"],
          ["版本要一样。", "两台电脑用同一个版本的 Claude Code，文件格式会随版本变。"],
          ["拷过去再恢复。", "把文件拷到新电脑，在项目文件夹里运行 claude --resume，后面写这个文件的完整路径。"],
          ["别公开。", "文件里有会话中说过和读过的所有内容，不要放进公开仓库。"],
        ],
      },
      {
        heading: "每台电脑上还能用什么",
        intro: "",
        items: [
          ["对话旁的标签页。", "终端、Git、文件，还有那台电脑 localhost 上的网页。"],
          ["整个桌面。", "有桌面的电脑，可以远程看和操作。"],
          ["让 Agent 用另一台电脑的应用。", "在对话里用 @ 选那台电脑，它会先问你。"],
        ],
      },
    ],
    across: true,
    limits: {
      heading: "限制",
      items: [
        "Veynode 不会让两台电脑上的对话和代码保持同步。一个对话同一时间只在一台电脑上；两边都改过时，不会自动合并。",
        "电脑要开着并联网，才能打开上面的对话。",
        "不支持 Intel 芯片的 Mac，也不支持没有 glibc 的 Linux，如 Alpine。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-codex-on-server", "在服务器上跑 Claude Code 和 Codex"],
      ["/zh/claude-code-laptop-closed", "合上笔记本，Claude Code 还会继续跑吗？"],
      ["/zh/claude-code-on-phone", "Claude Code 手机远程控制"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "能把对话连同没提交的改动搬到另一台电脑吗？",
        answer:
          "用 Veynode 可以，对话要在 Git 仓库里。在对话菜单里点 Continue on，再选电脑。搬的时候两台都要开着，搬完后原来那台可以关。",
      },
      {
        asks: "Claude Code 能多设备同步对话吗？",
        answer:
          "本地会话不会，它们存在那台电脑的 .claude 文件夹里。原来的电脑开着时，可以用 Remote Control 从别的设备打开。云端会话在 Anthropic 的服务器上，所有设备都能看到。",
      },
      {
        asks: "Codex 能多设备同步聊天记录吗？",
        answer:
          "本地对话留在原来的电脑上。在 ChatGPT 应用里，可以从别的设备打开它，也可以用 Hand off 搬到另一台已连接、有同一个 Git 仓库的电脑。",
      },
      {
        asks: "终端里开始的 Claude Code 会话能接着用吗？",
        answer:
          "能。在 Veynode 里点 New，再点 Continue an earlier chat 选它，之后别的设备也能打开。先在终端里结束它，避免两边同时写。",
      },
      { asks: "要开端口或装 VPN 吗？", answer: "用 Veynode 不需要。每台电脑自己连到网关，网关看不到转发的内容。" },
    ],
    cta: CTA,
  },
  "cmux-windows-linux": {
    title: "cmux 有 Windows 版和 Linux 版吗？现状和替代工具",
    description:
      "cmux 的桌面应用目前只有 macOS 版，Windows 还在等候名单，Linux 可以在终端里用 npx cmux。对比 Herdr、wmux 和 Veynode 这几个 Windows、Linux 上能用的替代工具，看哪个适合你。",
    headline: "cmux 的 Windows 版和 Linux 版：现状和替代工具",
    lead: "cmux 的桌面应用只有 macOS 版。Windows 目前没有可以安装的版本，只有等候名单。Linux 上可以运行 npx cmux，那是在终端里用的版本。想要最接近 cmux 的体验，选 Herdr；主要用 Windows，也可以看看 wmux；想用聊天界面，并且用手机浏览器接着用，选 Veynode。",
    disclosure: "我们开发了 Veynode。其他工具的信息来自它们的官网和代码仓库（2026 年 12 月 28 日查阅）。",
    comparison: {
      heading: "Windows 和 Linux 上能用什么",
      label: "Windows 和 Linux 上的 cmux 替代工具对比",
      names: ["Veynode", "Herdr", "wmux", "cmux 官方"],
      rows: [
        [
          "Windows",
          "Windows 11",
          ["支持，x64", HERDR],
          ["Windows 10 和 11", WMUX],
          ["还没有，可以加入等候名单", CMUX_LINUX],
        ],
        [
          "Linux",
          "支持，x64 和 ARM64",
          ["支持，x64 和 ARM64", HERDR],
          ["实验性版本", WMUX],
          ["终端版 npx cmux；桌面应用在等候名单", CMUX_TUI],
        ],
        [
          "界面",
          "聊天，旁边的标签页里有终端、Git、文件和网页",
          ["每个 Agent 在自己的终端里", HERDR],
          ["分屏终端，每个任务可以有自己的 Git worktree", WMUX],
          ["终端、聊天和浏览器标签页", CMUX_SITE],
        ],
        [
          "用手机",
          "任何手机浏览器",
          ["iPhone 和 Android App", HERDR_MOBILE],
          ["iPhone App", WMUX],
          ["iPhone App，连接你的 Mac", CMUX_IOS],
        ],
        ["许可证", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
      ],
    },
    setup: {
      heading: "用 Veynode 设置",
      command: SHELL_LINE,
      steps: [
        "先装好 Claude Code 或 Codex 的 CLI 并登录。",
        "Windows 11：从 Microsoft Store 安装 Veynode。Linux：运行上面的命令。",
        "在 app.veynode.com 免费注册。Linux 上再运行 vn login，Windows 上在应用里登录。",
        "点 New，选电脑、文件夹和 Agent。手机上打开同一个网址就能接着用。",
      ],
      outro: "标签页可以分屏，对话旁边最多同时放四格。Agent 需要你时，电脑和手机都能收到通知。",
      picture: { shows: "home", says: "Windows、Linux 和 Mac 上的对话在一个列表里" },
    },
    more: [
      {
        heading: "在 Linux 终端里用 cmux",
        intro: "cmux 在 npm 上发布了终端版，支持 x64 和 ARM64 的 Linux，需要先装 Node.js：",
        command: "npx cmux",
        items: [
          ["看快捷键。", "先按 Ctrl+B，再按问号。"],
          ["暂时离开。", "先按 Ctrl+B，再按 D。"],
          [
            "别和 cmux Browser 弄混。",
            "cmux.com/linux 上的是另一个程序：带 Agent 的浏览器，还是实验性的 nightly 版，不是 Mac 应用的移植。",
          ],
        ],
      },
      {
        heading: "怎么选",
        intro: "",
        items: [
          ["Herdr：", "最接近 cmux。真正的终端、一个侧栏看所有 Agent，三个系统都支持。"],
          ["wmux：", "主要用 Windows，想让多个任务各用一个 worktree 并行，再挑选要保留的改动。"],
          ["tmux 或 psmux：", "只要分屏和断线后继续跑。psmux 是 Windows 原生的 tmux。"],
          ["cmux：", "你也有 Mac。它可以通过 SSH 在 Linux 机器上开工作区。"],
          ["Veynode：", "想用聊天而不是终端，有几台不同系统的电脑，或者经常用手机。"],
        ],
      },
    ],
    limits: {
      heading: "Veynode 的限制",
      items: [
        "它不是终端模拟器，不会读取 Ghostty 配置，也没有 cmux 那样的命令行接口。",
        "Windows 要 Windows 11；Linux 要使用 glibc，不支持 Alpine。",
        "它是网页应用，App Store 和 Google Play 里没有。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-linux-app", "Linux 上的 Claude Code 和 Codex"],
      ["/zh/claude-code-codex-on-server", "在服务器上跑 Claude Code 和 Codex"],
      ["/zh/several-computers", "在另一台电脑上接着聊"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "cmux 有 Windows 版吗？",
        answer:
          "截至 2026 年 12 月 28 日没有。cmux.com 上可以加入 Windows 等候名单，GitHub 上的请求是 1012 号，还没有关闭，也没有公布日期。",
      },
      {
        asks: "cmux 支持 Linux 吗？",
        answer:
          "Mac 应用不支持。终端版可以用 npx cmux 运行，支持 x64 和 ARM64。cmux 的 Mac 应用也能通过 SSH 连接 Linux 机器。",
      },
      {
        asks: "能在 WSL 里用 cmux 吗？",
        answer: "WSL 里是 Linux，所以可以试试 npx cmux。cmux 没有把 WSL 列为支持的系统，我们也没有试过。",
      },
      {
        asks: "Veynode 能代替 cmux 吗？",
        answer:
          "看你怎么用。如果你想同时管理多个 Agent，收到提醒，在旁边看终端和网页，可以。如果你想要的是一个快的原生终端，请选 Herdr 或 wmux。",
      },
    ],
    cta: CTA,
  },
  files: {
    title: "在一个窗口里管理多台电脑的文件，手机也行 · Veynode",
    description:
      "在浏览器或手机里打开 Mac、Windows、Linux 电脑的文件夹，在电脑之间拖文件，预览、编辑、放进对话。端到端加密，免费开源。",
    headline: "所有电脑的文件，在一个窗口里",
    lead: "在浏览器、桌面应用或手机里打开你每台电脑的文件夹。从一台拖到另一台，文件就复制过去。不用共享文件夹，也不用先传到网盘。",
    demo: TEXTS.zh.files.demo,
    more: [
      {
        heading: "在电脑之间复制文件",
        items: [
          ["拖过去。", "两个文件夹可以并排打开，也可以拖到另一个标签页上。跨电脑是复制，原来的文件还在。"],
          ["看得到进度。", "速度、剩余时间、取消和撤销都在一张卡片上。"],
          ["断了会接着传。", "另一台电脑关机或断网，七天内回来就从断的地方继续。"],
          ["同名会问你。", "两个都留、替换或跳过。"],
        ],
      },
      {
        heading: "和 Finder 差不多的用法",
        items: [
          ["四种视图。", "图标、列表、分栏、画廊。按空格快速查看。"],
          ["熟悉的操作。", "标签页、撤销、复制副本、压缩和解压、收藏文件夹。"],
          ["能放回去。", "删除的文件进那台电脑的废纸篓，可以再放回来。"],
          ["按名字搜。", "一次搜所有电脑的个人文件夹。"],
        ],
      },
      {
        heading: "不用下载就能看",
        intro:
          "图片、视频、PDF、Excel 和 CSV、Markdown、HTML、代码，ZIP 里有什么也能看。文本和代码可以直接改。别的文件可以用那台电脑上的应用打开。",
      },
      {
        heading: "手机上",
        intro: "打开电脑里的文件，下载到手机，或者点 Send to… 发到另一台电脑。",
      },
      {
        heading: "和 Agent、远程桌面一起用",
        items: [
          ["交给 Agent。", "把文件拖进对话，Agent 就能读到，即使它在另一台电脑上运行。"],
          ["拖进远程桌面。", "直接放进那边的应用，也能从那边拖出来。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "这不是同步盘。复制之后，两边的文件各改各的。",
        "电脑要开着并联网，才能打开上面的文件。",
        "远程的文件夹不会出现在 Finder 或文件资源管理器里。",
        "搜索只看文件名，不看内容。",
        "从浏览器下载，一次最多 2 GB。装了 Veynode 的电脑之间复制没有这个限制。",
      ],
    },
    moreLinks: [
      ["/zh/remote-desktop", "手机远程控制电脑"],
      ["/zh/several-computers", "在另一台电脑上接着聊"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "文件会经过你们的服务器吗？",
        answer: "能直连时，电脑之间直接传。不能直连时经过中继，内容端到端加密，中继读不到。文件不会存在服务器上。",
      },
      {
        asks: "要在每台电脑上安装吗？",
        answer: "要。放文件的电脑都要装 Veynode。手机或借来的电脑用浏览器打开就行。",
      },
      { asks: "能传整个文件夹吗？", answer: "能。在浏览器里下载文件夹时，会打包成 ZIP。" },
      { asks: "要开端口或装 VPN 吗？", answer: "不用。" },
    ],
    cta: { openApp: "打开 Veynode", installGuide: "安装" },
  },
  "foldable-phones": {
    title: "在 iPhone Duo 和折叠屏手机上用 Claude Code、Codex · Veynode",
    description:
      "用 iPhone Duo 或 Android 折叠屏操作电脑上的 Claude Code 和 Codex：一半是对话，另一半是网页、Git 或终端。像笔记本那样立起来，上半是电脑屏幕，下半是触控板。",
    headline: "在折叠屏手机上用 Claude Code 和 Codex",
    lead: "在 iPhone Duo 或 Android 折叠屏上，屏幕一半是对话，另一半是 Agent 正在改的东西。手机半折时，要看的和要点的都不会压在折痕上。",
    folded: { pose: "book", shows: "fold-chat", says: "左边是对话，右边是它改好的网页" },
    more: [
      {
        heading: "像书一样半开",
        items: [
          ["对话和标签页。", "右半边放 localhost 网页、Git、终端、文件或模拟器。"],
          ["列表和对话。", "没开标签页时，左边是所有对话，右边是正在看的那个。"],
          ["弹窗只占一半。", "菜单也是，在你点的那一半打开。"],
        ],
        picture: { pose: "book", shows: "fold-list", says: "左边是所有对话，右边是 Claude Code 在等你确认" },
      },
      {
        heading: "像笔记本一样立着",
        intro:
          "把手机放在桌上。用远程桌面时，上半是电脑屏幕，下半是触控板和按键。看图片和视频时，画面在上，按钮在下。弹窗在下半边打开，拇指够得着。",
        picture: { pose: "laptop", shows: "fold-desk", says: "上面是 Mac mini，下面是它的触控板" },
      },
      {
        heading: "完全展开，或者合上",
        intro:
          "展开后横着拿，对话和标签页左右并排，中间的线可以拖。合上以后，和在普通手机上一样。",
      },
      {
        heading: "需要什么",
        items: [
          ["Android：", "Chrome 138 或更新的版本，不用另外设置。"],
          [
            "iPhone Duo：",
            "展开和合上可以直接用。要用半折布局，在“设置”里依次打开 App、Safari 浏览器、高级、功能标志（Feature Flags），开启 Device Posture API 和 Viewport Segments API。苹果目前把它们作为开发者预览，默认关闭。",
          ],
          ["电脑：", "在 Mac、Windows 或 Linux 上安装 Veynode。"],
        ],
      },
    ],
    limits: {
      heading: "限制",
      items: [
        "没开那两个开关时，半折的 iPhone Duo 仍是展开时的布局。",
        "小一些的折叠屏，半边放不下一个页面，对话和标签页就不会并排。",
        "像笔记本那样立着时，长列表滚动会经过折痕。",
      ],
    },
    moreLinks: [
      ["/zh/claude-code-on-phone", "手机用 Claude Code"],
      ["/zh/remote-desktop", "手机远程控制电脑"],
    ],
    faqHeading: "常见问题",
    faqs: [
      {
        asks: "Veynode 支持 iPhone Duo 吗？",
        answer:
          "支持，在 Safari 里或添加到主屏幕后都能用。合上时和普通 iPhone 一样，展开横放时对话和标签页并排。半折的布局要先打开 Safari 的两个功能标志。",
      },
      {
        asks: "支持哪些 Android 折叠屏？",
        answer:
          "装有 Chrome 138 或更新版本的都可以，网页能从它那里知道折痕在哪。半边太窄时保持手机布局，弹窗在右半边打开。",
      },
      { asks: "要从应用商店下载吗？", answer: "不用。用浏览器打开 app.veynode.com，添加到主屏幕就行。" },
    ],
    cta: { openApp: "打开 Veynode", installGuide: "安装" },
  },
};
