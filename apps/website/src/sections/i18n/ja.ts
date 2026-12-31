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

const CTA = { openApp: "app.veynode.com を開く", installGuide: "手順付きインストールガイド（Mac / Windows / Linux）" };

export const JA_PAGES: LocalizedPages = {
  "remote-desktop": {
    title: "スマホからパソコンを遠隔操作：Mac・Windows・Linux 対応 · Veynode",
    description:
      "外出先から iPhone・iPad・Android で自宅や会社のパソコンを遠隔操作。ブラウザで開くだけでアプリもポート開放も不要。画面下のトラックパッドと Esc/Ctrl キー、E2E 暗号化に対応し、Claude Code や Codex も同じ画面で使えます。",
    headline: "スマホからパソコンを遠隔操作",
    lead: "外出先からでも、スマホのブラウザで自宅や会社の Mac・Windows・Linux の画面を開いて、そのまま操作できます。Veynode は画面の下にトラックパッドと Esc・Ctrl・矢印キーを備え、通信はエンドツーエンドで暗号化。Claude Code や Codex も隣に並びます。下はライブデモです。トラックパッドを動かして試してください。",
    hero: "desktop",
    facts: [
      { title: "アプリ不要", text: "Safari や Chrome で開くだけ。PC の画面をタップすればそのままデスクトップへ。" },
      {
        title: "トラックパッド＋特殊キー",
        text: "指でボタンが隠れません。Esc・Ctrl・矢印キーやピンチズームにも対応。",
      },
      {
        title: "いつでも手動で引き継ぎ",
        text: "エージェントが画面を使っていても、トラックパッドに触れれば自動で一時停止します。",
      },
      {
        title: "Mac / Windows / Linux",
        text: "ポート開放も VPN も不要。E2E 暗号化と 1 コマンドのセルフホストに対応。",
      },
    ],
    gestures: {
      heading: "スマホではトラックパッド方式が使いやすい理由",
      intro:
        "Veynode は上部にデスクトップ画面、下部にトラックパッドを配置しているため、指で小さな閉じるボタンやメニューが隠れることがありません。最下部には Esc・Ctrl・矢印キーが並びます。",
      items: [
        ["ポインター移動", "トラックパッド上を 1 本指でスライド（速く動かすと大きく移動）"],
        ["クリック", "画面上の目的の場所を直接タップ、またはトラックパッドをタップ"],
        ["右クリック", "2 本指でタップ"],
        ["スクロール", "2 本指でスライド、またはボールを長押しして移動"],
        ["ドラッグ", "タップしたまま移動"],
        ["拡大・縮小", "ピンチ操作"],
        ["Mac の操作スペース切替", "3 本指で上または左右にスワイプ"],
      ],
      foot: "別の PC からブラウザで開く場合は、通常のマウスとキーボードで全画面操作ができます。",
    },
    comparison: {
      heading: "他のリモートデスクトップとの比較",
      label: "Veynode・Chrome リモート デスクトップ・RustDesk・VNC の比較",
      names: ["Veynode", "Chrome リモート デスクトップ", "RustDesk", "VNC / 画面共有"],
      rows: [
        [
          "スマホでの使い方",
          "ブラウザ Web アプリ（下部トラックパッド付き・ストア不要）",
          ["専用アプリ（トラックパッドモードあり）", CHROME],
          ["専用アプリ", RUSTDESK],
          "VNC クライアントアプリ",
        ],
        [
          "同じ画面でコーディングエージェント",
          "対応：Claude Code・Codex・ターミナル・Git・localhost",
          "非対応",
          "非対応",
          "非対応",
        ],
        ["エージェント操作中の引き継ぎ", "対応：触れるとエージェントが待機", "非対応", "非対応", "非対応"],
        [
          "ネットワーク・中継",
          "E2E 暗号化ゲートウェイ内蔵／1 コマンドでセルフホスト",
          "Google アカウント経由",
          "公式または自前リレー",
          "通常 Tailscale 等の VPN が必要",
        ],
        ["オープンソース・テレメトリ", "AGPL-3.0・テレメトリゼロ", "プロプライエタリ", "AGPL-3.0", "実装による"],
      ],
    },
    setup: {
      heading: "3 ステップで始める",
      command: SHELL_LINE,
      steps: [
        "app.veynode.com で無料アカウントを作成し、Mac または Linux のターミナルに上のコマンドを貼り付けます（Windows 11 は Microsoft Store からインストール）。",
        "初回のみ PC 側で設定します。Mac は Veynode の Settings → Computers で「アクセシビリティ」と「画面収録」を許可。Windows は追加設定なし。Linux は X11 / Xorg セッションを利用します。",
        "スマホのブラウザで app.veynode.com にサインインし、PC のカードをタップするとデスクトップ操作が始まります。",
      ],
      outro:
        "Veynode は利用データやクラッシュレポートを一切収集しません。画面映像・キー入力・チャットはデバイス間でエンドツーエンド暗号化され、ゲートウェイからは読めません。",
    },
    limits: {
      heading: "現在の制限事項",
      items: [
        "PC の再起動後は一度ローカルでログインする必要があります（ログイン画面・FileVault 画面は非表示）。",
        "Windows では管理者確認（UAC）ダイアログはリモート表示されません。",
        "Linux の Wayland デスクトップは未対応です（X11 / Xorg を選択してください。ターミナルやエージェントはヘッドレスでも動作します）。",
        "Intel Mac・glibc のない Linux（Alpine 等）は非対応です。macOS は Apple silicon・macOS 13 以降が必要です。",
        "Mac と Windows でマイクを使うには、先に Settings からドライバーをインストールする必要があります。",
      ],
    },
    moreLinks: [
      ["/ja/agent-remote-desktop", "コーディングエージェント向けリモートデスクトップ"],
      ["/ja/claude-code-on-phone", "スマホから Claude Code を使う"],
      ["/ja/mac-mini-server", "ヘッドレス Mac mini で Claude Code を稼働"],
      ["/self-hosting", "1 コマンドでゲートウェイをセルフホスト"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
      ["/privacy", "プライバシー（テレメトリゼロ）"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "直接画面をタップする方式ではなく、下にトラックパッドがあるのはなぜですか？",
        answer:
          "デスクトップアプリのボタンやウィンドウ操作は指先では小さすぎ、タップすると指で画面が隠れてしまいます。Veynode は画面の下にトラックパッドと Esc・Ctrl・矢印キーを配置することで、画面全体を見えたまま精密に操作できます。",
      },
      {
        asks: "ストアアプリなしで安全に使えますか？",
        answer:
          "はい。画面映像・入力・チャットはデバイス間でエンドツーエンド暗号化され、中継サーバーには平文が残りません。自分のアカウントのデバイスだけが接続でき、1 コマンドでゲートウェイ自体をセルフホストすることも可能です。",
      },
      {
        asks: "ポート開放や Tailscale の設定は必要ですか？",
        answer:
          "不要です。各 PC から暗号化ゲートウェイへアウトバウンド接続する仕組みのため、VPN やルーター設定なしで外出先からアクセスできます。",
      },
      {
        asks: "PC がロックまたはスリープ状態のときはどうなりますか？",
        answer:
          "ロック中の Mac はスマホから解除できます。Windows も Settings で有効にしておけば解除できますが、Microsoft Store 版は非対応です。スリープ状態の PC には接続できないため、常時接続したい場合はスリープを無効にしてください。エージェント作業中は自動でスリープを防ぎます。",
      },
    ],
    cta: CTA,
  },
  "agent-remote-desktop": {
    title: "コーディングエージェント向けリモートデスクトップ（Claude Code / Codex）· Veynode",
    description:
      "Claude Code や Codex が OAuth ログイン・2FA・システムダイアログ・ネイティブアプリで止まったとき、Veynode ならスマホブラウザからデスクトップへそのまま引き継げます。@マシン名で別 PC のアプリ操作にも対応。",
    headline: "コーディングエージェントのためのリモートデスクトップ",
    lead: "Claude Code や Codex が OAuth ログインやシステムダイアログ、ネイティブ GUI アプリに当たったとき、Veynode なら同じ画面のデスクトップタブにすぐ入って手で操作できます。チャットで @ を付けて別 PC のアプリをエージェントに使わせることも可能です。下のライブデモで試してください。",
    hero: "across",
    tryLabel: "ボタンを押すか、入力欄に @ と打ってみてください：",
    walls: {
      heading: "チャットや SSH だけでは詰まる瞬間",
      intro:
        "スマホでエージェントの返事を読むだけなら簡単ですが、GUI に触れる作業では従来のツールだと手詰まりになります：",
      items: [
        ["OAuth ログイン・2FA・認証画面：", "ブラウザ認証や人による確認が出たとき、実際のデスクトップ操作が必要です。"],
        ["macOS / Windows のシステムダイアログ：", "権限許可やキーチェーンの確認画面が後続タスクをブロックします。"],
        [
          "外出前に Remote Control を起動し忘れた：",
          "自宅のターミナルで動いていても /remote-control がオフだと接続できません。",
        ],
        [
          "ネイティブアプリやシミュレータの検証：",
          "localhost トンネルでは SwiftUI・Electron・Unity などの GUI アプリは見られません。",
        ],
        ["Computer Use 中の手動引き継ぎ：", "エージェントの操作を見ながら、詰まった瞬間にスマホから介入できます。"],
      ],
    },
    comparison: {
      heading: "デスクトップ作業への 3 つのアプローチ",
      label: "Veynode・Remote Control + Chrome リモート デスクトップ・SSH + VNC の比較",
      names: ["Veynode", "Remote Control + Chrome リモート デスクトップ", "SSH + VNC"],
      rows: [
        ["スマホで開くアプリ数", "ブラウザ Web アプリ 1 つ", "2 つのアプリを行き来", "SSH アプリ + VNC アプリ"],
        [
          "ログイン・ダイアログ発生時",
          "通知からチャット隣のデスクトップへ即移動",
          "別アプリに切り替えてウィンドウを探す",
          "VPN 経由で VNC に接続して探す",
        ],
        [
          "エージェントとの操作引き継ぎ",
          "対応：画面に触れるとエージェントが待機",
          "非対応：リモートデスクトップと連携しない",
          "非対応",
        ],
        ["別 PC のアプリを @ で操作", "対応：確認を求めてから別画面で実行", "非対応", "非対応"],
        [
          "リモート起動を忘れた場合",
          "バックグラウンド常駐なのですぐ接続可能",
          "先にリモートデスクトップで起動が必要",
          "先に SSH して tmux 起動が必要",
        ],
        ["ネットワーク設定", "E2E 暗号化ゲートウェイ内蔵／セルフホスト可", "ベンダー中継", "Tailscale 等の VPN が必要"],
      ],
    },
    setup: {
      heading: "セットアップ手順",
      steps: [
        "app.veynode.com で無料アカウントを作成し、Mac・Windows・Linux の各 PC を登録します（台数無制限）。",
        "画面操作したい Mac では Veynode の Settings → Computers で「アクセシビリティ」と「画面収録」を許可します（Windows・Linux X11 は追加設定不要）。",
        "スマホ・iPad・別 PC から app.veynode.com を開き、手動対応時はデスクトップタブへ、別マシン操作時はチャットで @ を入力します。",
      ],
      outro:
        "エージェントが別 PC のアプリを勝手に操作することはありません。@ で指定すると必ず確認が表示され、チャット横でポインターを見ながらいつでも中断できます。",
      picture: { shows: "desk", says: "エージェントの隣にデスクトップ画面。スマホからすぐ引き継ぎ" },
    },
    limits: {
      heading: "現在の制限事項",
      items: [
        "再起動後は一度ローカルでログインが必要です（ログイン画面は表示されません）。",
        "Windows の管理者確認（UAC）画面はリモート表示されません。",
        "Linux の Wayland デスクトップは未対応です（X11 / Xorg を利用）。",
        "Intel Mac は非対応です（Apple silicon のみ対応）。",
      ],
    },
    moreLinks: [
      ["/ja/remote-desktop", "トラックパッド付きリモートデスクトップを試す"],
      ["/ja/mac-mini-server", "ヘッドレス Mac mini 運用ガイド"],
      ["/ios-simulator-remote", "ブラウザ・スマホから iOS シミュレータ操作"],
      ["/ja/claude-code-on-phone", "スマホから Claude Code を使う"],
      ["/compare", "Veynode vs Orca vs T3 Code"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "外出中に OAuth ログインやパスキー確認が出たらどうしますか？",
        answer:
          "Veynode のデスクトップタブをスマホで開き、トラックパッドでブラウザやダイアログを操作して認証を終え、チャットタブに戻ればエージェントが作業を再開できます。",
      },
      {
        asks: "自宅 PC で Claude Code のリモート制御を起動し忘れた場合は？",
        answer:
          "Veynode はバックグラウンドで常駐しているため、事前にリモートセッションを開いていなくても、デスクトップを開いたり新規チャット・既存セッションの再開ができます。",
      },
      {
        asks: "別 PC を @ で指定すると勝手に操作されますか？",
        answer:
          "いいえ。必ず先に確認を求め、承認後はチャット隣でポインターの動きを見ながらいつでも停止・引き継ぎできます。",
      },
      {
        asks: "Xcode の iOS シミュレータだけを遠隔操作できますか？",
        answer:
          "可能です。Marketplace から iOS Simulator MCP App を導入すると、デスクトップ全体ではなくシミュレータ画面だけをチャットの隣にストリームできます。",
      },
    ],
    cta: CTA,
  },
  "claude-code-on-phone": {
    title: "Claude Code をスマホから操作する 3 つの方法 · Veynode",
    description:
      "外出先から Claude Code をスマホで操作する方法を比較。公式のリモートコントロール、SSH + tmux、Veynode それぞれに必要なもの、設定手順、API キーの可否、ターミナルを閉じたときの動作を解説します。iPhone・Android 対応。",
    headline: "Claude Code をスマホから操作する",
    lead: "Claude Code は PC で動かしたまま、外出先のスマホから進み具合を見て、承認や指示を出せます。方法は 3 つ。Claude のプランを契約していて PC が 1 台なら公式のリモートコントロール、ターミナルに慣れているなら SSH + tmux。複数の PC や Codex、API キーを使う人、localhost やデスクトップも見たい人には Veynode が向いています。",
    disclosure:
      "私たちは Veynode を開発しています。Remote Control と Codex に関する記載は各公式ドキュメントに基づいています（2026 年 12 月確認）。",
    comparison: {
      heading: "3 つの方法の比較",
      label: "スマホから Claude Code を使う 3 つの方法",
      names: ["Veynode", "Remote Control", "SSH + tmux"],
      rows: [
        [
          "スマホで見えるもの",
          "チャット＋Web プレビュー・Git・ターミナル・デスクトップ",
          "チャットのみ",
          "ターミナルのみ",
        ],
        [
          "対応エージェント",
          "Claude Code・Codex・OpenCode 等を一元管理",
          "Claude Code のみ",
          "ターミナルで動くもの全般",
        ],
        [
          "必要なもの",
          "PC に Veynode と無料アカウント（API Key 対応）",
          ["Pro/Max/Ultra/Team/Enterprise（API Key 非対応）", REMOTE_CONTROL],
          "SSH サーバー・クライアント・Tailscale 等",
        ],
        [
          "PC のターミナルを閉じた後",
          "バックグラウンドで継続",
          ["セッションがオフラインになる", `${REMOTE_CONTROL}#limitations`],
          "tmux 内で継続",
        ],
        [
          "承認待ちのプッシュ通知",
          "対応（ホーム画面追加後）",
          ["対応", `${REMOTE_CONTROL}#mobile-push-notifications`],
          "単体では非対応",
        ],
        ["PC 画面全体のリモート操作", "対応（トラックパッド付き）", "非対応", "非対応"],
        ["複数 PC の管理", "1 つの一覧に集約", "セッションごとにマシン名表示", "マシンごとに個別接続"],
      ],
    },
    setup: {
      heading: "Veynode でのセットアップ手順",
      command: SHELL_LINE,
      steps: [
        "app.veynode.com で無料アカウントを作成します。",
        "Mac または Linux のターミナルで上のコマンドを実行し、vn login でアカウントに紐づけます（Windows 11 は Microsoft Store から導入）。",
        "スマホで app.veynode.com を開いてサインインし、Safari の「共有 → ホーム画面に追加」で全画面 Web アプリにします。",
        "Settings → Notifications をオンにすると、承認待ちや完了時にプッシュ通知が届きます。",
        "New をタップし、PC・フォルダ・Claude Code または Codex を選んで作業を開始します。",
      ],
      outro:
        "コードと認証情報は自分の PC に残ります。Veynode 本体は約 87 MB（macOS、2026 年 12 月計測）と軽量で、通信はエンドツーエンド暗号化されます。",
      picture: { shows: "publish", says: "コマンド実行の承認待ちも、スマホから確認して即応答" },
    },
    limits: {
      heading: "制限事項・注意点",
      items: [
        "PC は起動・スリープ解除状態が必要です（エージェント作業中は自動スリープを抑制しますが、ノート PC の蓋を閉じるとスリープします）。",
        "App Store / Google Play のネイティブアプリはなく、ホーム画面追加型の Web アプリです。",
        "長大なコードレビューは PC の大画面向きです。スマホは承認・確認・小さな修正指示に最適です。",
      ],
    },
    moreLinks: [
      ["/ja/codex-from-phone", "Codex をスマホから操作する 3 つの方法"],
      ["/ja/claude-code-remote-control-not-working", "Claude Code のリモートコントロールが切れる・つながらないとき"],
      ["/ja/remote-desktop", "スマホのトラックパッドで遠隔デスクトップ（デモ）"],
      ["/ja/agent-remote-desktop", "エージェントのログイン・ダイアログを遠隔処理"],
      ["/ja/mac-mini-server", "ヘッドレス Mac mini で 24 時間稼働"],
      ["/localhost-on-phone", "スマホから localhost を開く 5 つの方法"],
      ["/happy-coder-alternative", "Veynode vs Happy Coder vs VibeTunnel"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "API Key でも使えますか？",
        answer:
          "はい。Veynode は PC にインストール済みの Claude Code CLI をそのまま動かすため、サブスクリプションでも API Key でも利用できます。",
      },
      {
        asks: "Codex も同じアプリで動かせますか？",
        answer: "はい。Claude Code・Codex・OpenCode が同じ一覧に並び、通知やリモートデスクトップも共通で使えます。",
      },
      {
        asks: "iPad でも快適に使えますか？",
        answer:
          "はい。Safari からホーム画面に追加すると広い画面を活かしてチャットと各タブを並べて表示でき、Magic Keyboard やトラックパッドにも対応します。",
      },
      {
        asks: "ターミナルで始めた既存セッションを引き継げますか？",
        answer:
          "はい。New → Continue an earlier chat からローカルに保存されたセッションを選択できます（二重書き込み防止のため元のターミナル側は先に閉じてください）。",
      },
    ],
    cta: CTA,
  },
  "codex-from-phone": {
    title: "Codex をスマホから操作する方法：Windows・Mac・Linux · Veynode",
    description:
      "外出先のスマホから PC の Codex を操作する 3 つの方法を比較。ChatGPT アプリ、SSH + tmux、Veynode それぞれの対応 OS、接続方法、通知、つながらないときの確認点をまとめました。Linux サーバーにも対応。",
    headline: "Codex をスマホから操作する",
    lead: "Codex は PC で動かしたまま、スマホから進み具合を見て、承認や指示を出せます。Mac か Windows に ChatGPT デスクトップアプリを入れているなら、ChatGPT アプリが一番簡単です。Linux サーバーに直接つなぎたい、Codex CLI だけで使いたい、Claude Code も併用したいなら Veynode。ターミナルに慣れているなら SSH + tmux が向いています。",
    disclosure:
      "私たちは Veynode を開発しています。ChatGPT アプリに関する記載は OpenAI の公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "3 つの方法の比較",
      label: "スマホから Codex を操作する 3 つの方法",
      names: ["Veynode", "ChatGPT アプリ", "SSH + tmux"],
      rows: [
        [
          "対応する PC",
          "Mac（Apple silicon）・Windows 11・Linux。モニターなしでも可",
          ["ChatGPT デスクトップアプリが動く Mac と Windows", CODEX],
          "SSH でログインできる PC",
        ],
        [
          "PC に必要なもの",
          "Veynode と Codex CLI",
          ["ChatGPT デスクトップアプリ（CLI だけでは設定不可）", CODEX],
          "SSH サーバー・tmux・Codex CLI",
        ],
        [
          "動かしておくもの",
          "PC の電源のみ。Veynode は裏で動作",
          ["PC の電源とネット接続、ChatGPT デスクトップアプリ", CODEX],
          "PC の電源と tmux のセッション",
        ],
        ["確認が必要なときの通知", "対応", ["対応", CODEX], "単体では非対応"],
        ["他のエージェント", "Claude Code・OpenCode なども同じ一覧", "Codex のみ", "ターミナルで動くもの全般"],
      ],
    },
    setup: {
      heading: "Veynode での接続方法",
      command: SHELL_LINE,
      steps: [
        "PC に Codex CLI を入れてサインインしておきます。",
        "app.veynode.com で無料アカウントを作成します。",
        "Mac・Linux はターミナルで上のコマンドを実行し、vn login でアカウントに紐づけます。Windows 11 は Microsoft Store から入れてサインインします。",
        "スマホのブラウザで app.veynode.com を開いてサインインし、ホーム画面に追加します。",
        "Settings → Notifications で通知をオンにし、New から PC・フォルダ・Codex を選びます。",
      ],
      outro:
        "Codex は自分で入れたものを、そのままのサインイン状態で使います。コードは PC に残り、端末間の通信はエンドツーエンドで暗号化されます。",
      picture: { shows: "home", says: "すべての PC の Codex と Claude Code のチャットを 1 つの一覧で確認" },
    },
    limits: {
      heading: "制限事項",
      items: [
        "PC の電源が入っている必要があります。エージェントの作業中は自動スリープを防ぎますが、ノート PC の蓋を閉じるとスリープします。",
        "Veynode は Web アプリです。App Store と Google Play にはありません。",
        "Intel 版の Mac には対応していません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-codex-on-server", "サーバーの Claude Code と Codex を使う"],
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
      ["/ja/remote-desktop", "スマホからパソコンを遠隔操作"],
      ["/ja/mac-mini-server", "Mac mini をリモート操作"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "Linux の Codex もスマホから操作できますか？",
        answer:
          "Veynode ならできます。サーバーに Codex CLI と Veynode を入れれば、デスクトップ環境がなくてもスマホから直接つながります。OpenAI のガイドがスマホから操作できる PC として挙げているのは、ChatGPT デスクトップアプリが動く Mac と Windows です。Linux は SSH ホストとしてデスクトップアプリに追加できます。",
      },
      {
        asks: "スマホから Codex に接続できないときは？",
        answer:
          "ChatGPT アプリの場合は、PC がスリープしていないか、ネットにつながっているか、ChatGPT デスクトップアプリが起動しているか、「Allow other devices to connect」がオンか、スマホと PC が同じアカウントとワークスペースかを確認します。それでもだめなら QR コードでペアリングし直します。",
      },
      {
        asks: "ポート開放や VPN は必要ですか？",
        answer:
          "Veynode では不要です。端末は暗号化されたゲートウェイを通じてつながります。ゲートウェイは自分で用意することもできます。",
      },
      {
        asks: "Claude Code も一緒に使えますか？",
        answer: "はい。Codex と Claude Code は同じ一覧に並び、通知も承認も同じ操作です。",
      },
    ],
    cta: CTA,
  },
  "claude-code-remote-control-not-working": {
    title: "Claude Code のリモートコントロールが切れる・つながらないときの対処法",
    description:
      "Claude Code のリモートコントロールが切れる、再接続できない、使えないときの原因と直し方。スリープやネット切断、API キー、組織のポリシーなど、エラーメッセージ別に公式ドキュメントをもとにまとめました。",
    headline: "Claude Code のリモートコントロールが切れる・つながらないとき",
    lead: "まず claude update で更新し、claude --continue でセッションを開き直して /remote-control を実行してください。直らなければ claude doctor で利用条件を確認します。よくある原因は、ターミナルを閉じた、PC がスリープした、API キーでサインインしている、の 3 つです。",
    disclosure:
      "私たちは Veynode を開発しています。リモートコントロールに関する記載は Anthropic の公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    walls: {
      heading: "症状・エラーメッセージ別の直し方",
      intro: "画面に出ているメッセージに近いものを探してください。",
      items: [
        [
          "ターミナルを閉じたら切れた：",
          "リモートコントロールは PC 上の claude が動いている間だけ使えます。もう一度 claude を起動して /remote-control を実行します。SSH 先で使うなら tmux の中で起動すると、接続を閉じても残ります。",
        ],
        [
          "スリープやネット切断のあとに切れた：",
          "通常のセッションは、PC が復帰してネットにつながれば自動で再接続します。claude remote-control で起動したサーバーモードは、ネットが約 10 分切れると終了します。約 4 時間以内なら claude remote-control --continue で再開できます。",
        ],
        [
          "Mac がスリープしてしまう：",
          "電源につないだ状態で caffeinate -s claude と起動すると、claude が動いている間はスリープしません。ノート型は蓋を開けておきます。",
        ],
        [
          "Remote Control requires claude.ai subscription auth：",
          "API キーでサインインしています。ANTHROPIC_API_KEY、ANTHROPIC_AUTH_TOKEN、apiKeyHelper の設定を外し、claude auth login でサインインして再起動します。API キーのままでは使えません。",
        ],
        [
          "Remote Control requires a full-scope login token：",
          "claude setup-token のトークンでは使えません。CLAUDE_CODE_OAUTH_TOKEN を外し、claude auth login を実行して再起動します。",
        ],
        [
          "Remote Control isn't enabled for this account：",
          "保存されたアカウント情報が古い状態です。claude auth logout、claude auth login の順に実行し、Claude Code を更新します。",
        ],
        [
          "Remote Control is disabled by your organization's policy：",
          "Team と Enterprise では初期設定がオフです。組織の Owner に管理画面でオンにしてもらいます。個人プランのつもりなら、/status でサインイン先を確認します。",
        ],
        [
          "Remote Control requires feature-flag evaluation：",
          "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC、CLAUDE_CODE_DISABLE_FEATURE_FLAGS、DISABLE_GROWTHBOOK のいずれかが設定されています。外して再起動します。",
        ],
        [
          "Remote credentials fetch failed：",
          "ファイアウォールやプロキシが Anthropic API へのポート 443 の通信を止めていないか確認します。",
        ],
        [
          "スマホに通知が来ない：",
          "同じアカウントで Claude アプリにサインインし、ターミナルの /config でプッシュ通知をオンにします。「No mobile registered」と出たら、スマホで Claude アプリを一度開きます。",
        ],
      ],
    },
    comparison: {
      heading: "それでも合わないとき：他の方法との違い",
      label: "リモートコントロール、Veynode、SSH + tmux の比較",
      names: ["Veynode", "リモートコントロール", "SSH + tmux"],
      rows: [
        [
          "ターミナルを閉じた後",
          "そのまま継続",
          ["オフラインになる", `${REMOTE_CONTROL}#limitations`],
          "tmux 内で継続",
        ],
        ["API キー", "使える", ["使えない", `${REMOTE_CONTROL}#requirements`], "使える"],
        ["Codex など他のエージェント", "使える", "Claude Code のみ", "使える"],
        ["PC がスリープした場合", "つながらない", "つながらない", "つながらない"],
        ["スマホ側", "ブラウザ（ホーム画面に追加可）", "Claude アプリまたはブラウザ", "SSH アプリ"],
      ],
    },
    setup: {
      heading: "Veynode に切り替える手順",
      command: SHELL_LINE,
      steps: [
        "app.veynode.com で無料アカウントを作成します。",
        "Mac・Linux は上のコマンドを実行し、vn login でアカウントに紐づけます。Windows 11 は Microsoft Store から入れます。",
        "ターミナル側の claude を終了します。",
        "スマホで app.veynode.com を開き、New → Continue an earlier chat で続きから再開します。",
      ],
      outro:
        "Veynode は PC の裏で動くため、ターミナルを開いておく必要はありません。Claude Code は自分で入れたものを、そのままのサインイン状態で使います。",
    },
    limits: {
      heading: "Veynode でも解決しないこと",
      items: [
        "PC の電源が切れている、またはスリープしている間はつながりません。エージェントの作業中は自動スリープを防ぎますが、ノート PC の蓋を閉じるとスリープします。",
        "Claude のサービス自体が止まっているときは、どの方法でも動きません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する 3 つの方法"],
      ["/ja/codex-from-phone", "Codex をスマホから操作する"],
      ["/ja/mac-mini-server", "Mac mini をリモート操作"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "リモートコントロールに再接続するには？",
        answer:
          "通常のセッションでは /remote-control をもう一度実行します。サーバーを止めてしまった場合は、約 4 時間以内なら claude remote-control --continue で再開できます。",
      },
      {
        asks: "API キーでリモートコントロールは使えますか？",
        answer:
          "使えません。公式ドキュメントによると Pro・Max・Ultra・Team・Enterprise のプランが必要です。API キーのままスマホから操作したい場合は、Veynode か SSH + tmux を使います。",
      },
      {
        asks: "毎回 /remote-control を打たずに済みますか？",
        answer:
          "はい。/config の「Enable Remote Control for all sessions」をオンにすると、すべてのセッションで有効になります。",
      },
    ],
    cta: CTA,
  },
  "mac-mini-server": {
    title: "Mac mini のリモートデスクトップ：iPhone・iPad から操作 · Veynode",
    description:
      "モニターなしの Mac mini を iPhone・iPad・Windows のブラウザからリモート操作し、Claude Code と Codex を 24 時間動かす手順。スリープ防止、画面共有の権限、HDMI ダミープラグの要否、3 つの方法の比較まで。",
    headline: "Mac mini をリモート操作して Claude Code と Codex を動かす",
    lead: "モニターをつながない Mac mini でも、iPhone・iPad・別の PC のブラウザからデスクトップを開いて操作できます。Claude Code と Codex のチャット、localhost のプレビュー、iOS シミュレータも同じ画面に並びます。Veynode なら VPN もポート開放も不要です。3 つの方法を比べて、手順を順に説明します。",
    disclosure:
      "私たちは Veynode を開発しています。Remote Control に関する情報は Anthropic 公式ドキュメントに基づいています（2026 年 12 月確認）。",
    comparison: {
      heading: "Mac mini を遠隔操作する 3 つの方法",
      label: "ヘッドレス Mac mini でコーディングエージェントを動かす 3 つの方法",
      names: ["Veynode", "Tailscale + SSH + tmux", "Remote Control"],
      rows: [
        [
          "エージェント",
          "Claude Code・Codex・OpenCode 等を一括管理",
          "CLI エージェント全般",
          ["Claude Code のみ", REMOTE_CONTROL],
        ],
        [
          "遠隔で見えるもの",
          "チャット・ターミナル・Git・localhost・iOS シミュレータ・画面全体",
          "ターミナルのみ",
          ["チャットのみ", REMOTE_CONTROL],
        ],
        ["ネットワーク設定", "不要（E2E 暗号化ゲートウェイ内蔵）", "Tailscale とリモートログイン（SSH）", "不要"],
        ["ノート PC を閉じた後", "Mac mini 側で継続", "tmux 内で継続", ["ターミナル起動中のみ継続", REMOTE_CONTROL]],
        ["Mac のデスクトップ操作", "対応（スマホのトラックパッド付き）", "非対応（別途画面共有 / VNC）", "非対応"],
        ["承認待ち通知", "対応", "単体では非対応", ["対応", `${REMOTE_CONTROL}#mobile-push-notifications`]],
      ],
    },
    setup: {
      heading: "Mac mini のセットアップ手順",
      command: "sudo pmset -a sleep 0 displaysleep 10",
      steps: [
        "Mac mini のスリープを無効化します（「システム設定 → エネルギー」または上の pmset コマンドを実行）。",
        "Claude Code・Codex CLI・Xcode など必要な開発ツールを Mac mini にインストールします。",
        "curl -fsSL https://app.veynode.com/install.sh | sh を実行して Veynode をバックグラウンド常駐させます。",
        "app.veynode.com で無料アカウントを作成し、Mac mini で vn login を実行して紐づけます。",
        "リモートデスクトップも使う場合は、Settings → Computers で「アクセシビリティ」と「画面収録」を許可します。あとは好きな端末のブラウザから接続できます。",
      ],
      outro:
        "コードも認証情報も Mac mini の中に置いたまま、E2E 暗号化で安全に接続できます。ゲートウェイ自体のセルフホストも 1 コマンドです。",
      picture: { shows: "desk", says: "常時稼働 Mac mini のデスクトップとエージェントをどこからでも" },
    },
    limits: {
      heading: "注意点・制限事項",
      items: [
        "Apple silicon（M シリーズ）・macOS 13 以降が必要です（Intel Mac mini は非対応）。",
        "再起動後は一度ローカルでのログインが必要です（FileVault・ログイン画面はリモート表示されません）。",
        "スケジュールしたタスクは、誰かが macOS にログインした後に動きます。ログイン前に動かしたいスクリプトには launchd を使ってください。",
      ],
    },
    moreLinks: [
      ["/ja/remote-desktop", "スマホのトラックパッドで遠隔デスクトップ（デモ）"],
      ["/ja/agent-remote-desktop", "ログイン・ダイアログ時の遠隔引き継ぎ"],
      ["/ios-simulator-remote", "ブラウザ・スマホから Xcode iOS シミュレータ"],
      ["/ja/claude-code-on-phone", "スマホから Claude Code を使う"],
      ["/self-hosting", "1 コマンドでセルフホスト"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "iPhone や iPad から Mac mini を操作するには？",
        answer:
          "Mac mini に Veynode を入れてサインインし、Settings → Computers で「アクセシビリティ」と「画面収録」を許可します。あとは iPhone や iPad のブラウザで app.veynode.com を開き、その Mac mini を選ぶとデスクトップを操作できます。再起動後は一度 macOS へのログインが必要です。",
      },
      {
        asks: "なぜノート PC ではなく Mac mini にエージェントを置くのですか？",
        answer:
          "ノート PC を閉じても長時間のタスクが止まらず、個人ファイルと実行環境を分離でき、さらに macOS 上で Xcode と iOS シミュレータをローカル実行できるためです。",
      },
      {
        asks: "HDMI ダミープラグは必須ですか？",
        answer:
          "エージェント実行・ターミナル・Git・localhost プレビューだけなら不要です。モニターなしでリモートデスクトップや GUI アプリを使う場合は、仮想ディスプレイやダミープラグがあると安定します。",
      },
      {
        asks: "Mac mini とメインのノート PC を同時に管理できますか？",
        answer:
          "はい。同じ Veynode アカウントに両方追加すると、すべてのチャットが 1 つの一覧にまとまり、@ で他方のアプリを使うこともできます。",
      },
      {
        asks: "iPad や Windows PC から Mac mini の iOS シミュレータを触れますか？",
        answer:
          "はい。Mac mini に iOS Simulator MCP App を導入すれば、任意のブラウザからシミュレータを表示・タップできます。",
      },
    ],
    cta: CTA,
  },
  "claude-code-auto-resume-after-limit": {
    title: "Claude Code・Codex を制限リセット後に自動再開する方法 · Veynode",
    description:
      "Claude Code は 5 時間制限のリセット後に自動で再開できます。設定方法、再開しない原因、週間制限の場合、自動再開のオプションがない Codex での方法、スマホからの設定をまとめました。",
    headline: "制限リセット後に Claude Code と Codex を自動再開する",
    lead: "Claude Code は標準で対応しています。バージョン 2.1.234 以降は、開いたままのターミナルで待ち、制限がリセットされると続きを始めます。Codex には同じ設定が見つかりませんでした。Veynode ならどちらもスイッチ 1 つで、スマホからも設定でき、画面を開いておく必要もありません。",
    disclosure:
      "私たちは Veynode を開発しています。Claude Code と Codex に関する記載は公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "自動で再開するもの",
      label: "利用制限のリセット後に自動で再開するもの",
      names: ["Veynode", "ターミナルの Claude Code", "Claude Desktop", "Codex CLI"],
      rows: [
        [
          "リセット後の自動再開",
          "する（チャットごとにスイッチをオン）",
          ["する（2.1.234 以降は標準でオン）", WAIT],
          ["する（制限のカードでチェック）", LIMIT],
          ["設定は見つからず。要望は出ている", CODEX_ASKED],
        ],
        [
          "リセットが数日先（週間制限）",
          "同じスイッチ",
          ["自分で待機を始める必要あり", WAIT],
          "ドキュメントに記載なし",
          "–",
        ],
        [
          "ウィンドウを閉じたら",
          "裏で待ち続ける",
          ["Claude Code を終了すると待機も終わる", WAIT],
          "ドキュメントに記載なし",
          "–",
        ],
        [
          "リセット時に PC がスリープ中",
          "復帰後に再開",
          ["約 30 分を超えるスリープの後は Enter が必要", WAIT],
          "ドキュメントに記載なし",
          "–",
        ],
        ["連続で再開する回数", "3 回まで", ["3 回まで", WAIT], "ドキュメントに記載なし", "–"],
        [
          "スマホからの設定",
          "できる",
          ["Remote Control では不可。ターミナルのみ", WAIT],
          "ドキュメントに記載なし",
          "–",
        ],
      ],
    },
    setup: {
      heading: "Veynode での設定",
      steps: [
        "Claude Code か Codex が入っている PC に Veynode を入れ、チャットを始めます。",
        "制限に達すると、リセット時刻の入ったカードがチャットに出ます。「Continue at …」のスイッチをオンにします（最初はオフです）。",
        "別の指示を送りたいときは、文章を書いてから + メニューの Send later → When the limit resets を選びます。",
        "画面は閉じてかまいません。Veynode が裏で待ち、時間になったら送ります。",
      ],
      outro: "スマホでも同じカードが出て、同じように操作できます。",
      picture: { shows: "home", says: "すべての PC の Claude Code と Codex のチャットを 1 つの一覧で確認" },
    },
    more: [
      {
        heading: "Claude Code が自動で再開しないとき",
        intro:
          "claude --version が 2.1.234 以降で、/config の「Continue automatically at usage limit」がオンかを確認します。それでも再開しない場合は、次のどれかが考えられます。",
        items: [
          ["ターミナルを閉じた。", "claude --resume で開き直しても待機は再開しません。自分でメッセージを送ります。"],
          ["バックグラウンドセッションか claude -p を使っている。", "どちらも待機に対応していません。"],
          ["Remote Control で使っている。", "その PC のターミナルで /rate-limit-options を実行する必要があります。"],
          [
            "週間制限に達した。",
            "リセットまで 24 時間を超える場合は、/rate-limit-options で「Wait here, then continue automatically」を選びます。",
          ],
          ["許可を待っている。", "再開後も許可の確認は出ます。答えるまでそこで止まります。"],
          ["API キーを使っている。", "従量課金なので、待つべきリセットがありません。"],
        ],
      },
      {
        heading: "Veynode を使わずに Codex を再開する",
        intro:
          "/status でリセット時刻を確認し、その時刻に codex resume --last を実行します。待ってから実行するコマンドを残しておく方法もあります。次は Mac 用で、3 時間待ってから、このフォルダの直近のセッションを再開します。",
        command: "caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'",
        items: [
          ["権限に注意。", "確認なしで動き、codex exec に設定された権限を使います。先に設定を見ておいてください。"],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "スイッチが出るのは、エージェントがリセット時刻を伝えたときだけです。伝えないエージェントもあります。",
        "その時刻に PC が起動していて、スリープしていない必要があります。スリープ中なら復帰後に再開します。",
        "夜中に許可を求められた場合は、答えるまで待ちます。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-laptop-closed", "PC を閉じても Claude Code は動き続ける？"],
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
      ["/ja/codex-from-phone", "Codex をスマホから操作する"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "Claude Code は制限がリセットされたら自動で再開しますか？",
        answer:
          "はい。2.1.234 以降で、claude.ai のサブスクリプションでサインインし、ターミナルのセッションを開いたままにしていれば再開します。バックグラウンドセッション、claude -p、API キーでは再開しません。リセットまで 24 時間を超える場合は /rate-limit-options で待機を始めます。",
      },
      {
        asks: "Codex は制限がリセットされたら自動で再開しますか？",
        answer:
          "2026 年 12 月 28 日の時点で、OpenAI のドキュメントにその設定は見つかりませんでした。GitHub の要望も未対応のままです。codex resume で手動で再開するか、Veynode でスイッチをオンにします。",
      },
      {
        asks: "利用制限を回避できますか？",
        answer: "いいえ。使える量は増えません。リセットまで待ってから、新しい枠を使います。寝ている間も使います。",
      },
      {
        asks: "Claude Code の自動再開をオフにするには？",
        answer:
          "空の入力欄で Esc を押すと、その回の待機を取り消せます。常にオフにするには、/config で「Continue automatically at usage limit」をオフにします。",
      },
    ],
    cta: CTA,
  },
  "claude-code-laptop-closed": {
    title: "Claude Code は PC を閉じても大丈夫？スリープと 24時間稼働",
    description:
      "ノート PC を閉じるとスリープし、Claude Code も Codex も止まります。ターミナルを閉じた場合、蓋を閉じた場合、電源を切った場合の違いと、動かし続ける 3 つの方法をまとめました。",
    headline: "PC を閉じても Claude Code は動き続ける？",
    lead: "そのノート PC では動き続けません。設定を変えていなければ、蓋を閉じるとスリープし、Claude Code も Codex も復帰するまで止まります。閉じたまま作業を進めたいなら、スリープしない場所で動かします。クラウドか、つけっぱなしの別の PC です。後者ならノート PC からもスマホからもつながります。",
    disclosure:
      "私たちは後者の方法に使う Veynode を開発しています。他のツールに関する記載は公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "何を閉じるとどうなるか",
      label: "ターミナル・ノート PC・電源を切ったときのエージェントの動き",
      names: ["Veynode", "ターミナルの claude", "claude --bg", "クラウドの Claude Code"],
      rows: [
        ["ターミナルや画面を閉じる", "続く", ["終了する", AGENTS], ["続く", AGENTS], ["続く", CLOUD]],
        [
          "ノート PC を閉じる",
          "復帰するまで止まる",
          "復帰するまで止まる",
          ["復帰するまで止まる", AGENTS],
          ["続く", CLOUD],
        ],
        ["PC の電源を切る", "止まる（チャットは残る）", "終了する", ["止まる", AGENTS], ["続く", CLOUD]],
        [
          "動く場所",
          "自分の PC。ファイルもアプリも使える",
          "自分の PC",
          "自分の PC",
          ["Anthropic のサーバー。GitHub からのコピーを使う", CLOUD],
        ],
        ["エージェント", "Claude Code・Codex・OpenCode など", "Claude Code", "Claude Code", "Claude Code"],
      ],
      note: "Codex にもクラウドがあります。OpenAI によると、PC がスリープ中でもクラウドのタスクは続けられます。",
    },
    setup: {
      heading: "つけっぱなしの PC で動かし、Veynode でつなぐ",
      command: SHELL_LINE,
      steps: [
        "Mac mini、Linux を入れた古い PC、レンタルサーバーなど、つけっぱなしにできる PC に Claude Code か Codex を入れ、サインインします。",
        "Mac・Linux は（SSH 経由でも）上のコマンドを実行し、続けて vn login を実行します。Windows 11 は Microsoft Store から入れます。",
        "ノート PC で app.veynode.com を開き、その PC でチャットを始めます。",
        "ノート PC を閉じます。エージェントは動き続け、同じチャットをスマホでも見られます。",
      ],
      outro:
        "エージェントの作業中は、Veynode がその PC の自動スリープを防ぎます。Settings → Computers の Prevent sleep は Always にもできます。",
      picture: { shows: "home", says: "つけっぱなしの PC も含め、すべての PC のチャットを一覧で確認" },
    },
    more: [
      {
        heading: "このノート PC しかない場合",
        intro: "スリープさせないようにします。熱を持つので、バッグには入れず机に置いてください。",
        items: [
          [
            "蓋を開けたまま、電源につなぐ。",
            "エージェントの作業中は Veynode がスリープを防ぎます。Mac のターミナルだけで使うなら caffeinate -i claude で起動します。",
          ],
          ["MacBook の蓋を閉じる。", "電源、外部ディスプレイ、キーボード、マウスをつなぎます。"],
          [
            "Windows でスリープさせない。",
            "コントロールパネル → 電源オプション → カバーを閉じたときの動作の選択で、「電源に接続」を「何もしない」にします。",
          ],
          [
            "Linux でスリープさせない。",
            "logind.conf に HandleLidSwitch=ignore を設定して再起動します。GNOME や KDE には別の設定がある場合もあります。",
          ],
        ],
      },
      {
        heading: "決まった時刻に動かす",
        intro: "その時刻にどの PC が起きているかが決め手です。",
        items: [
          [
            "Claude Desktop:",
            "ローカルのタスクは、アプリが開いていて PC が起きているときだけ動きます。クラウドのタスクは PC の電源が切れていても動きます。",
          ],
          ["Codex:", "ローカルのファイルを使うタスクには、PC の電源とアプリの起動が必要です。"],
          [
            "Veynode:",
            "Scheduled で PC・フォルダ・エージェントを選びます。スリープ中に逃した分は、復帰後に 1 回だけ実行します。",
          ],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "Veynode は、閉じたノート PC を起こしておくことも、スリープ中の PC を起こすこともできません。",
        "エージェントが許可を求めると、答えるまで待ちます。スマホに通知できます。",
        "Mac の再起動後は、一度ログインするまで Veynode は動きません。",
      ],
    },
    moreLinks: [
      ["/ja/mac-mini-server", "Mac mini をリモート操作"],
      ["/ja/claude-code-auto-resume-after-limit", "制限リセット後に自動再開する"],
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "PC を閉じても Claude Code は大丈夫ですか？",
        answer:
          "そのノート PC では止まります。蓋を閉じるとスリープし、復帰すると続きから動きます。クラウドのセッションと、つけっぱなしの別の PC で動く Claude Code は続きます。",
      },
      {
        asks: "PC を閉じても Codex は動きますか？",
        answer:
          "ローカルでは同じ理由で止まります。OpenAI によると、クラウドのタスクは PC がスリープ中でも続けられます。つけっぱなしの PC の Codex CLI も続きます。",
      },
      {
        asks: "蓋を閉じても caffeinate は効きますか？",
        answer: "いいえ。caffeinate -i が防ぐのは、操作がないときの自動スリープだけです。蓋を閉じるとスリープします。",
      },
      {
        asks: "画面ロックだけなら動き続けますか？",
        answer: "はい。PC がスリープしない限り、画面のロックや消灯では止まりません。",
      },
      {
        asks: "Claude Code を 24時間動かすには？",
        answer:
          "Mac mini、Linux を入れた古い PC、レンタルサーバーなど、つけっぱなしの PC で動かし、ノート PC やスマホからつなぎます。プランの利用制限は変わりません。",
      },
    ],
    cta: CTA,
  },
  "antigravity-from-phone": {
    title: "Google Antigravity をスマホから操作する 3 つの方法 · Veynode",
    description:
      "PC の Antigravity をスマホから操作する方法を比較。公式アプリ、ブラウザ版の Remote Control、Veynode それぞれの対応 OS、通知、つけておくもの、PC が一覧に出ないときの確認点をまとめました。",
    headline: "Google Antigravity をスマホから操作する",
    lead: "Antigravity だけを使うなら、Google 公式アプリの Antigravity Mobile が向いています。アプリを入れたくない場合や OS が古い場合は、ブラウザから Google の Remote Control を使えます。Claude Code や Codex と同じ一覧で使いたい、スマホで PC の画面全体も見たいなら Veynode です。",
    disclosure:
      "私たちは Veynode を開発しています。Antigravity に関する記載は Google の公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "3 つの方法の比較",
      label: "スマホから Antigravity を操作する 3 つの方法",
      names: ["Veynode", "Antigravity Mobile", "ブラウザの Remote Control"],
      rows: [
        [
          "対応するスマホ",
          "iPhone と Android（ブラウザ）",
          ["Android 14 以降、iOS 26 以降", AG_MOBILE],
          ["ブラウザがあれば可", AG_REMOTE],
        ],
        ["EU・英国・スイス", "使える", ["アプリの提供なし", AG_MOBILE], ["Google によると Web 版は対応", AG_MOBILE]],
        [
          "PC に必要なもの",
          "Veynode と Antigravity CLI",
          ["Antigravity アプリか CLI。Remote Control をオンにする", AG_REMOTE],
          ["同じ", AG_REMOTE],
        ],
        [
          "開いておくもの",
          "なし。Veynode は裏で動作",
          ["アプリかターミナル。agy remote-control start なら不要", AG_REMOTE],
          ["同じ", AG_REMOTE],
        ],
        [
          "確認が必要なときの通知",
          "対応（ホーム画面に追加後）",
          ["対応", AG_REMOTE],
          ["対応（ホーム画面に追加後）", AG_REMOTE],
        ],
        ["他のエージェント", "Claude Code・Codex・OpenCode なども同じ一覧", "Antigravity のみ", "Antigravity のみ"],
        ["クラウドのエージェント", "非対応", ["対応（Remote Agents）", AG_CLOUD], ["対応（Remote Agents）", AG_CLOUD]],
        ["PC の画面全体", "見られる", "ドキュメントに記載なし", "ドキュメントに記載なし"],
      ],
    },
    setup: {
      heading: "Veynode での接続方法",
      command: SHELL_LINE,
      steps: [
        "PC に Antigravity CLI を入れ、agy login でサインインします。",
        "app.veynode.com で無料アカウントを作成します。",
        "Mac・Linux は上のコマンドを実行し、続けて vn login を実行します。Windows 11 は Microsoft Store から入れてサインインします。",
        "スマホのブラウザで app.veynode.com を開いてサインインし、ホーム画面に追加します。",
        "New から PC・フォルダ・Antigravity を選びます。",
      ],
      outro: "コードは PC に残り、端末間の通信はエンドツーエンドで暗号化されます。",
      picture: { shows: "home", says: "すべての PC のエージェントを 1 つの一覧で確認" },
    },
    more: [
      {
        heading: "Google の Remote Control を使う",
        intro: "Antigravity だけで設定できます。",
        items: [
          [
            "デスクトップアプリ:",
            "Settings → Environments で Enable Remote Control をオンにし、表示された QR コードを Antigravity Mobile で読み取ります。",
          ],
          [
            "スマホにアプリを入れない場合:",
            "スマホのブラウザで Google の Remote Control ダッシュボードを開き、同じ Google アカウントでサインインします。",
          ],
          [
            "CLI だけの場合:",
            "セッションで /remote-control と入力します。ターミナルを開いていなくてもつなげるようにするには、agy remote-control start を一度実行します。",
          ],
        ],
      },
      {
        heading: "PC が一覧に出ないとき",
        intro: "Google の案内に沿って、次の点を確認します。",
        items: [
          ["設定:", "PC の Enable Remote Control がオンになっている。"],
          ["ネットワークとスリープ:", "PC がネットにつながっていて、スリープしていない。"],
          ["アカウント:", "スマホと PC が同じ Google アカウントを使っている。"],
          [
            "ターミナル:",
            "/remote-control の接続は、ターミナルを閉じると切れます。agy remote-control start なら残ります。",
          ],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "Veynode が動かすのは Antigravity CLI です。デスクトップアプリやエディタ、Google のクラウドで動く Remote Agents には対応していません。",
        "PC が起動していて、スリープしていない必要があります。ノート PC は蓋を閉じるとスリープします。",
        "Veynode は Web アプリです。App Store と Google Play にはありません。",
        "Intel 版の Mac には対応していません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
      ["/ja/codex-from-phone", "Codex をスマホから操作する"],
      ["/ja/remote-desktop", "スマホからパソコンを遠隔操作"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "Antigravity のスマホアプリはありますか？",
        answer:
          "はい。Antigravity Mobile が 2026 年 12 月に出ました。Android 14 以降か iOS 26 以降が必要です。欧州経済領域、英国、スイスでは提供されていません。",
      },
      {
        asks: "アプリなしでスマホから操作できますか？",
        answer:
          "できます。PC で Remote Control をオンにして、スマホのブラウザで Google のダッシュボードを開きます。Veynode で Antigravity CLI を使う方法もあります。",
      },
      {
        asks: "Linux サーバーの Antigravity もスマホから操作できますか？",
        answer:
          "できます。Google の方法は agy remote-control start で、Linux では起動時に自動で始まります。Veynode なら、サーバーに Antigravity CLI と Veynode を入れます。どちらもデスクトップ環境は不要です。",
      },
      {
        asks: "Veynode では Google のプランがそのまま使えますか？",
        answer: "はい。自分で入れた Antigravity CLI を、そのサインイン状態で動かします。プランの制限は変わりません。",
      },
    ],
    cta: CTA,
  },
  "claude-code-linux-app": {
    title: "Claude Code と Codex の Linux 版アプリ：Ubuntu・Fedora・Arch",
    description:
      "Claude Code と Codex に Linux 版のデスクトップアプリはある？Claude Desktop、ChatGPT アプリ、Veynode の対応ディストリビューション、Linux でまだ使えない機能、画面のないサーバーで GUI を使う方法をまとめました。",
    headline: "Linux で Claude Code と Codex を GUI で使う",
    lead: "今はどちらにも公式の Linux 版があります。Ubuntu か Debian で Claude を使うなら Claude Desktop（ベータ版）、Ubuntu・Debian・Fedora・Arch で Codex を使うなら ChatGPT デスクトップアプリ（プレビュー版）です。Fedora や Arch で Claude Code を GUI で使いたい、両方を 1 か所で使いたい、画面のないサーバーで使いたいなら Veynode が向いています。",
    disclosure:
      "私たちは Veynode を開発しています。Claude Desktop と ChatGPT に関する記載は公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "3 つのアプリの比較",
      label: "Linux で使えるコーディングエージェントのアプリ 3 つ",
      names: ["Veynode", "Claude Desktop", "ChatGPT"],
      rows: [
        [
          "ディストリビューション",
          "glibc を使うもの（Ubuntu・Debian・Fedora・Arch など）",
          ["Ubuntu 22.04 以降、Debian 12 以降。Fedora と Arch は非対応", CLAUDE_LINUX],
          ["Ubuntu 24.04・26.04、Debian 13、Fedora 43・44、Arch", CHATGPT_LINUX],
        ],
        ["エージェント", "Claude Code・Codex・OpenCode・Antigravity など", "Claude Code", "Codex"],
        [
          "形式",
          "ブラウザの画面、または専用ウィンドウ",
          ["デスクトップアプリ（ベータ版）", CLAUDE_LINUX],
          ["デスクトップアプリ（プレビュー版）", CHATGPT_LINUX],
        ],
        [
          "画面のないサーバー",
          "サーバーで動かし、どこからでも開ける",
          ["別の PC のアプリから SSH で接続", CLAUDE_SSH],
          ["別の PC のアプリから SSH で接続", CHATGPT_REMOTE],
        ],
        [
          "エージェントによる他のアプリの操作",
          "対応（X11 が必要）",
          ["Linux ではまだ非対応", CLAUDE_LINUX],
          ["Linux ではまだ非対応", CHATGPT_LINUX],
        ],
        [
          "スマホから",
          "操作できる",
          ["Claude Code は Remote Control で可", REMOTE_CONTROL],
          ["OpenAI のガイドの対象は Mac と Windows", CHATGPT_REMOTE],
        ],
      ],
    },
    setup: {
      heading: "Linux に Veynode を入れる",
      command: SHELL_LINE,
      steps: [
        "Claude Code か Codex の CLI を入れてサインインします。",
        "上のコマンドを実行します。どのディストリビューションでも同じで、x64 と arm64 に対応しています。",
        "表示されたアドレスを開きます。専用ウィンドウで使うなら vn desktop を実行します。",
        "New からフォルダとエージェントを選びます。",
        "他の端末からも使うなら、app.veynode.com で無料アカウントを作り、vn login を実行します。",
      ],
      outro:
        "1 台だけで使うならアカウントは不要です。チャットの横で Git、ターミナル、ファイル、エージェントが作った Web ページを開けます。",
      picture: { shows: "desk", says: "PC のデスクトップ全体をスマホで表示" },
    },
    more: [
      {
        heading: "ディストリビューション別の選び方",
        intro: "",
        items: [
          ["Ubuntu・Debian:", "新しいバージョンなら 3 つとも使えます。"],
          ["Fedora:", "Codex は ChatGPT アプリ、Claude Code は CLI か Veynode。"],
          ["Arch:", "Codex は ChatGPT アプリ、Claude Code は CLI か Veynode。"],
          ["Alpine:", "3 つとも使えません。Veynode には glibc が必要ですが、Alpine は musl です。"],
        ],
      },
      {
        heading: "画面のないサーバーで使う",
        intro: "SSH だけで設定できます。",
        items: [
          [
            "インストール:",
            "同じコマンドを実行してから vn login を実行し、表示されたページを手元の端末で開いてサーバーをアカウントに追加します。",
          ],
          ["使い方:", "ノート PC やスマホからチャットを始めます。接続を切っても作業は続きます。"],
          [
            "ログアウト後も動かす:",
            "ログアウトで終了すると表示されたら、案内された loginctl のコマンドを一度実行します。",
          ],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "他の端末から画面全体を見るには X11 が必要です。Fedora 43 や Ubuntu 26.04 の新しい GNOME には X11 のセッションがありません。",
        "Ubuntu 24.04 以降では、Veynode 付属のブラウザに一度だけ許可が必要な場合があります。コマンドは Veynode が表示します。",
        "glibc のないディストリビューションには対応していません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
      ["/ja/codex-from-phone", "Codex をスマホから操作する"],
      ["/ja/claude-code-laptop-closed", "PC を閉じても Claude Code は動き続ける？"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "Claude Desktop の Linux 版はありますか？",
        answer:
          "はい、ベータ版です。Ubuntu 22.04 以降と Debian 12 以降に対応し、Claude Code も入っています。Fedora や Arch では、Anthropic は CLI を案内しています。",
      },
      {
        asks: "Codex の Linux 版アプリはありますか？",
        answer:
          "はい。Codex は ChatGPT デスクトップアプリに入っています。Linux 版はプレビューで、Ubuntu 24.04・26.04、Debian 13、Fedora 43・44、Arch に対応しています。",
      },
      {
        asks: "Fedora や Arch に Claude Desktop を入れられますか？",
        answer:
          "2026 年 12 月 28 日の時点で、公式の対応は Debian 系だけです。他のパッケージは第三者が作ったものです。Claude Code CLI をそのまま使うか、Veynode で使う方法があります。",
      },
      {
        asks: "Wayland でも使えますか？",
        answer:
          "Veynode のチャット、ターミナル、Git、Web ページは使えます。他の端末から画面全体を見て操作する機能だけは X11 が必要です。",
      },
    ],
    cta: CTA,
  },
  "claude-code-codex-on-server": {
    title: "Claude Code・Codex をサーバーで動かす：SSH・VPS・スマホ接続",
    description:
      "VPS や自宅サーバーで Claude Code と Codex を動かし、PC やスマホから使う方法を比較。SSH が切れたとき、画像を貼り付けできないとき、Codex の SSH 接続ができないときの対処法も。",
    headline: "サーバーの Claude Code と Codex を PC やスマホから使う",
    lead: "ターミナルに慣れているなら、SSH と tmux で十分です。Claude Code だけなら、公式の Remote Control がサーバーでも使えます。Codex を公式のスマホアプリから使うには、間に Mac か Windows PC が必要です。Veynode はサーバーに直接入れて両方を動かし、ブラウザから開けます。",
    disclosure:
      "私たちは Veynode を開発しています。他のツールに関する記載は Anthropic と OpenAI の公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "4 つの方法の比較",
      label: "サーバーでコーディングエージェントを使う 4 つの方法",
      names: ["Veynode", "SSH と tmux", "Claude Code の標準機能", "ChatGPT アプリと SSH"],
      rows: [
        [
          "エージェント",
          "Claude Code・Codex・OpenCode などを 1 つの一覧で",
          "ターミナルで動くものすべて",
          "Claude Code",
          "Codex",
        ],
        [
          "スマホから",
          "ブラウザで使える",
          "SSH アプリのターミナルで操作",
          ["Remote Control で使える", RC],
          ["ChatGPT アプリを開いた Mac か Windows PC を経由", CHATGPT_REMOTE],
        ],
        [
          "接続を切ったあと",
          "動き続ける",
          "tmux の中なら動き続ける",
          ["動き続ける。Remote Control は tmux の中で起動", RC_LIMITS],
          "ドキュメントに記載なし",
        ],
        [
          "ポートと VPN",
          "開放は不要",
          "SSH でサーバーに届くこと",
          ["Remote Control は不要。Claude Desktop は SSH", RC],
          ["SSH でサーバーに届くこと", CHATGPT_SSH],
        ],
        [
          "画像の貼り付け",
          "メッセージに貼り付けできる",
          "失敗しやすい。サーバーから手元のクリップボードは見えない",
          "Claude アプリでは可",
          "ドキュメントに記載なし",
        ],
      ],
    },
    setup: {
      heading: "Veynode での設定",
      command: SHELL_LINE,
      steps: [
        "サーバーに Claude Code か Codex の CLI を入れてサインインします。ブラウザなしで Codex にサインインするには codex login --device-auth を使います。",
        "SSH のまま、上のコマンドを実行します。",
        "続けて vn login を実行します。表示されたページを手元の端末で開き、無料アカウントを作ってサーバーを追加します。",
        "PC かスマホで app.veynode.com を開き、New からサーバー・フォルダ・エージェントを選びます。",
      ],
      outro:
        "これで SSH を切っても大丈夫です。ログアウトで終了すると表示されたら、案内された loginctl のコマンドを一度実行します。",
      picture: { shows: "home", says: "サーバーと他の PC を 1 つの一覧で確認" },
    },
    more: [
      {
        heading: "SSH と tmux を使う",
        intro: "サーバーに接続し、切断しても残るセッションを開きます。",
        command: "tmux new -s work",
        items: [
          ["起動:", "その中で claude か codex を実行します。"],
          ["離れる:", "Ctrl+B のあとに D を押します。作業は続きます。"],
          ["戻る:", "tmux attach -t work を実行します。スマホの SSH アプリからも戻れます。"],
          ["Claude のスマホアプリから使う:", "この tmux の中で claude remote-control を実行します。"],
        ],
      },
      {
        heading: "SSH で画像を貼り付けできないとき",
        intro:
          "Ctrl+V が読むのは、Claude Code が動いているマシンのクリップボードです。SSH ではサーバーのものになり、手元のスクリーンショットは見えません。",
        items: [
          [
            "ファイルを送る:",
            "手元の PC で scp shot.png you@server:/tmp/ を実行し、メッセージに /tmp/shot.png と書きます。",
          ],
          [
            "ブラウザやアプリから送る:",
            "Veynode ではメッセージに画像を貼り付けると、一緒にサーバーへ送られます。スマホからは写真を追加できます。",
          ],
        ],
      },
      {
        heading: "Codex の SSH 接続ができないとき",
        intro: "ChatGPT アプリからサーバーにつながらないときは、OpenAI のガイドに沿って順に確認します。",
        items: [
          ["SSH:", "アプリを入れた PC のターミナルから、ssh でサーバーに入れる。"],
          ["設定:", "~/.ssh/config にそのサーバー専用の項目がある。ワイルドカードの項目は無視されます。"],
          ["サーバー側の Codex:", "インストールとサインインが済んでいて、ログインシェルの PATH に codex がある。"],
        ],
      },
      {
        heading: "エージェントに任せる前に",
        intro: "",
        items: [
          ["ユーザー:", "root ではなく専用のユーザーを使い、必要な鍵だけを置きます。"],
          ["SSH:", "パスワードではなく鍵だけでログインできるようにします。"],
          ["Git:", "こまめに push しておくと、壊れても戻せます。"],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "Veynode には Ubuntu、Debian、Fedora など glibc の Linux が必要です。Alpine では動きません。",
        "デスクトップのないサーバーには表示できる画面がありません。チャット、ターミナル、Git、Web ページは使えます。",
        "Veynode は Web アプリです。App Store と Google Play にはありません。",
      ],
    },
    moreLinks: [
      ["/ja/several-computers", "別の PC で会話の続きをする"],
      ["/ja/codex-from-phone", "Codex をスマホから操作する"],
      ["/ja/claude-code-laptop-closed", "PC を閉じても Claude Code は動き続ける？"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "Mac や Windows を経由せず、スマホから Linux サーバーの Codex を使えますか？",
        answer:
          "Veynode なら使えます。サーバーで動かし、スマホのブラウザで開きます。ChatGPT のスマホアプリがつながるのは Mac か Windows PC で、そこから SSH でサーバーに接続します。直接つなぐ方法がないことは、2026 年 10 月に OpenAI のサポートが回答しています。",
      },
      {
        asks: "サーバーのメモリはどのくらい必要ですか？",
        answer: "Claude Code の要件は 4 GB 以上、x64 か ARM64 です。ビルドやテストの分は別に見込んでください。",
      },
      {
        asks: "SSH が切れると Claude Code は止まりますか？",
        answer:
          "SSH で直接起動した場合は、ターミナルと一緒に終了します。tmux か screen の中で起動するか、裏で動く Veynode を使えば続きます。",
      },
      {
        asks: "ブラウザのないサーバーではどうサインインしますか？",
        answer:
          "Claude Code は URL を表示します。手元の端末で開き、表示されたコードを貼り付けます。Codex は codex login --device-auth を実行します。先に ChatGPT のセキュリティ設定でデバイスコードを有効にしてください。",
      },
      {
        asks: "VPS は必須ですか？",
        answer: "いいえ。つけたままにできる PC なら使えます。Linux を入れた古いノート PC や Mac mini でも構いません。",
      },
    ],
    cta: CTA,
  },
  "several-computers": {
    title: "Claude Code・Codex の会話を別の PC で続ける：複数端末で同期",
    description:
      "Claude Code や Codex の会話を別の PC で続けるには？Remote Control、Codex の Hand off、同期ツール、Veynode を比較し、Claude Code のセッションを手動で移す手順も説明します。",
    headline: "Claude Code と Codex の会話を別の PC で続ける",
    lead: "会話は、始めた PC に残ります。別の PC で続けるには、ファイルをコピーするより、離れた場所から開くのが簡単です。Claude Code も Codex も、自分の会話ならこれができます。Veynode は両方に対応し、すべての PC の会話を 1 つの一覧で開けます。コミットしていない変更ごと、会話を別の PC に移すこともできます。",
    disclosure:
      "私たちは Veynode を開発しています。他のツールに関する記載は Anthropic と OpenAI の公式ドキュメントに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "4 つの方法の比較",
      label: "会話を別の PC で続ける 4 つの方法",
      names: ["Veynode", "Claude Code", "ChatGPT アプリの Codex", "ファイル同期ツール"],
      rows: [
        [
          "続け方",
          "別の PC から開く。Continue on で移すこともできる",
          ["同じ（Remote Control）", RC],
          ["同じ。Hand off で移すこともできる", HAND_OFF],
          "会話のファイルをコピー",
        ],
        [
          "元の PC をつけておく",
          "必要。Continue on のあとは不要",
          ["必要", RC],
          ["必要。Hand off のあとは不要", CHATGPT_REMOTE],
          "コピー後は不要",
        ],
        [
          "2 台目のコード",
          "Continue on のときだけ、Git リポジトリが必要。移動先になければ一緒に移る",
          "不要",
          ["Hand off のときだけ、同じ Git リポジトリが必要", HAND_OFF],
          "必要。同じパスが望ましい",
        ],
        ["エージェント", "Claude Code・Codex・OpenCode などを 1 つの一覧で", "Claude Code", "Codex", "ツールによる"],
        [
          "対応 PC",
          "Mac（Apple シリコン）・Windows 11・Linux",
          "Mac・Windows・Linux",
          ["Mac と Windows。他は SSH", CHATGPT_REMOTE],
          "ツールによる",
        ],
        ["スマホからも続ける", "できる", ["できる", RC], ["できる", CHATGPT_REMOTE], "できない"],
      ],
    },
    setup: {
      heading: "Veynode での設定",
      command: SHELL_LINE,
      steps: [
        "app.veynode.com で無料アカウントを作ります。PC の台数に制限はありません。",
        "1 台目：Mac・Linux は上のコマンドを実行し、続けて vn login を実行します。Windows 11 は Microsoft Store から入れてサインインします。",
        "他の PC でも同じようにします。デスクトップのないサーバーも使えます。",
        "1 台でチャットを始め、別の PC かスマホで同じチャットを開きます。",
      ],
      outro:
        "エージェントはコードのある PC で動き続け、その PC のプランとサインインを使います。端末間の通信はエンドツーエンドで暗号化されます。",
      picture: { shows: "home", says: "3 台の PC の会話を 1 つの一覧で確認" },
    },
    more: [
      {
        heading: "Veynode で会話を別の PC に移す",
        intro: "元の PC を閉じたいときや、別の PC で続けたいときの方法です。Git リポジトリ内の会話が対象です。",
        items: [
          [
            "PC を選ぶ:",
            "チャットのメニューで Continue on を押し、移動先を選びます。移動中は両方の PC が起動し、ネットにつながっている必要があります。",
          ],
          [
            "フォルダとエージェントを選ぶ:",
            "そのままでもかまいません。移動先にプロジェクトがなければ、一緒に移ります。",
          ],
          ["Move chat を押す:", "エージェントが作業中ならボタンは Move when done になり、終わると自動で移ります。"],
          [
            "移動先で続ける:",
            "これまでの会話とコミットしていない変更がそろい、元の PC は切ってかまいません。同じメニューから戻せます。とても大きなファイルなど、移らないものは画面に表示されます。",
          ],
        ],
      },
      {
        heading: "Claude Code のセッションを手動で移す",
        intro:
          "Veynode を使わずに、元の PC を止めるときや買い替えるときの方法です。まず元の PC でセッションのファイルを探します。",
        command: "ls -t ~/.claude/projects/*/*.jsonl",
        items: [
          [
            "先に終了する:",
            "セッションを終え、コードは Git で新しい PC に移します。ファイルにコードは入っていません。",
          ],
          ["バージョンをそろえる:", "ファイル形式はバージョンで変わるため、両方の PC で同じ Claude Code を使います。"],
          [
            "コピーして再開する:",
            "ファイルを新しい PC に置き、プロジェクトのフォルダで claude --resume に続けてファイルのフルパスを指定します。",
          ],
          ["公開しない:", "会話と読み込んだ内容がすべて入っているため、公開リポジトリには置かないでください。"],
        ],
      },
      {
        heading: "それぞれの PC でできること",
        intro: "",
        items: [
          ["チャットの横のタブ:", "ターミナル、Git、ファイル、その PC の localhost の Web ページ。"],
          ["デスクトップ全体:", "画面のある PC なら、見て操作できます。"],
          ["別の PC のアプリをエージェントが使う:", "チャットで @ に続けて PC を選びます。先に確認が出ます。"],
        ],
      },
    ],
    limits: {
      heading: "制限事項",
      items: [
        "Veynode は会話やコードを常に同期するものではありません。会話があるのは一度に 1 台だけで、両方で変更があっても自動では統合しません。",
        "会話を開くには、その PC が起動してネットにつながっている必要があります。",
        "Intel 版の Mac と、Alpine など glibc のない Linux には対応していません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-codex-on-server", "サーバーの Claude Code と Codex を使う"],
      ["/ja/claude-code-laptop-closed", "PC を閉じても Claude Code は動き続ける？"],
      ["/ja/claude-code-on-phone", "Claude Code をスマホから操作する"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "コミットしていない変更ごと、会話を別の PC に移せますか？",
        answer:
          "はい。Veynode なら、Git リポジトリ内の会話を移せます。メニューの Continue on から PC を選びます。移動中は両方の PC が起動している必要があり、終われば元の PC は切ってかまいません。",
      },
      {
        asks: "Claude Code のセッションは PC 間で同期されますか？",
        answer:
          "PC で動くセッションは同期されず、その PC の .claude フォルダに残ります。元の PC がついていれば、Remote Control で他の端末から開けます。クラウドのセッションは Anthropic のサーバーにあり、どの端末からも開けます。",
      },
      {
        asks: "Codex のチャットは複数の PC で同期されますか？",
        answer:
          "ローカルのチャットは元の PC に残ります。ChatGPT アプリで他の端末から開くか、同じ Git リポジトリのある接続済みの PC へ Hand off で移せます。",
      },
      {
        asks: "ターミナルで始めた Claude Code のセッションを続けられますか？",
        answer:
          "はい。Veynode で New、Continue an earlier chat の順に進んで選ぶと、他の端末からも開けます。同時に書き込まないよう、先にターミナル側を終了してください。",
      },
      {
        asks: "ポート開放や VPN は必要ですか？",
        answer: "Veynode では不要です。各 PC が自分からゲートウェイに接続し、ゲートウェイは中身を読めません。",
      },
    ],
    cta: CTA,
  },
  "cmux-windows-linux": {
    title: "cmux は Windows・Linux で使える？現状と代わりになるツール",
    description:
      "cmux のデスクトップアプリは macOS 専用です。Windows は順番待ち、Linux ではターミナル版の npx cmux が使えます。Windows と Linux で動く Herdr・wmux・Veynode を比較し、選び方をまとめました。",
    headline: "cmux の Windows 版と Linux 版：現状と代わりになるツール",
    lead: "cmux のデスクトップアプリは macOS 専用です。Windows でインストールできる版はまだなく、順番待ちリストだけがあります。Linux では、ターミナルの中で動く版を npx cmux で使えます。cmux にいちばん近いのは Herdr、Windows 中心なら wmux も候補です。チャット画面で使い、スマホのブラウザからも続けたいなら Veynode が合います。",
    disclosure:
      "私たちは Veynode を開発しています。他のツールに関する記載は、各公式サイトとリポジトリに基づいています（2026 年 12 月 28 日確認）。",
    comparison: {
      heading: "Windows と Linux で使えるもの",
      label: "Windows と Linux で使える cmux の代替ツールの比較",
      names: ["Veynode", "Herdr", "wmux", "cmux 本体"],
      rows: [
        [
          "Windows",
          "Windows 11",
          ["対応（x64）", HERDR],
          ["Windows 10 と 11", WMUX],
          ["未対応。順番待ちリストあり", CMUX_LINUX],
        ],
        [
          "Linux",
          "対応（x64・ARM64）",
          ["対応（x64・ARM64）", HERDR],
          ["試験版", WMUX],
          ["ターミナル版の npx cmux。アプリは順番待ち", CMUX_TUI],
        ],
        [
          "画面",
          "チャット。横のタブにターミナル・Git・ファイル・Web ページ",
          ["エージェントごとのターミナル", HERDR],
          ["分割したターミナル。タスクごとに Git worktree", WMUX],
          ["ターミナル・チャット・ブラウザのタブ", CMUX_SITE],
        ],
        [
          "スマホから",
          "どのスマホのブラウザでも",
          ["iPhone と Android のアプリ", HERDR_MOBILE],
          ["iPhone アプリ", WMUX],
          ["iPhone アプリ。Mac に接続", CMUX_IOS],
        ],
        ["ライセンス", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
      ],
    },
    setup: {
      heading: "Veynode での設定",
      command: SHELL_LINE,
      steps: [
        "Claude Code か Codex の CLI を入れてサインインします。",
        "Windows 11 では Microsoft Store から Veynode を入れます。Linux では上のコマンドを実行します。",
        "app.veynode.com で無料アカウントを作ります。Linux では続けて vn login を実行し、Windows ではアプリでサインインします。",
        "New からパソコン・フォルダ・エージェントを選びます。スマホでも同じアドレスを開けば続きから使えます。",
      ],
      outro:
        "タブは分割でき、チャットの横に最大 4 つまで並べられます。エージェントが返事を待っているときは、パソコンにもスマホにも通知が届きます。",
      picture: { shows: "home", says: "Windows・Linux・Mac のチャットを 1 つの一覧で確認" },
    },
    more: [
      {
        heading: "Linux のターミナルで cmux を使う",
        intro: "cmux はターミナル版を npm で公開しています。x64 と ARM64 の Linux に対応し、Node.js が必要です。",
        command: "npx cmux",
        items: [
          ["キー操作を見る:", "Ctrl+B のあとに ? を押します。"],
          ["離れる:", "Ctrl+B のあとに D を押します。"],
          [
            "cmux Browser は別のもの:",
            "cmux.com/linux にあるのは、エージェントを備えたブラウザの試験版（nightly）です。Mac アプリの移植ではありません。",
          ],
        ],
      },
      {
        heading: "どれを選ぶか",
        intro: "",
        items: [
          [
            "Herdr:",
            "cmux にいちばん近い選択肢です。本物のターミナルで、全エージェントをサイドバーで見られ、3 つの OS に対応します。",
          ],
          ["wmux:", "Windows が中心で、タスクごとの worktree で並行して進め、残す変更を選びたい場合。"],
          [
            "tmux か psmux:",
            "画面分割と、切断後も動き続けることだけが必要な場合。psmux は Windows ネイティブの tmux です。",
          ],
          ["cmux:", "Mac もある場合。SSH で Linux マシン上にワークスペースを開けます。"],
          ["Veynode:", "ターミナルよりチャットがよい、OS の違うパソコンが何台かある、スマホからもよく使う場合。"],
        ],
      },
    ],
    limits: {
      heading: "Veynode の制限",
      items: [
        "ターミナルエミュレータではありません。Ghostty の設定は読み込まず、cmux のようなコマンド操作もできません。",
        "Windows は Windows 11、Linux は glibc を使うものが必要です。Alpine では動きません。",
        "Web アプリなので、App Store と Google Play にはありません。",
      ],
    },
    moreLinks: [
      ["/ja/claude-code-linux-app", "Linux で Claude Code と Codex を使う"],
      ["/ja/claude-code-codex-on-server", "サーバーで Claude Code と Codex を動かす"],
      ["/ja/several-computers", "別のパソコンでチャットを続ける"],
    ],
    faqHeading: "よくある質問",
    faqs: [
      {
        asks: "cmux に Windows 版はありますか？",
        answer:
          "2026 年 12 月 28 日の時点ではありません。cmux.com で Windows の順番待ちに登録できます。GitHub の要望（1012 番）は未完了のままで、公開日も発表されていません。",
      },
      {
        asks: "cmux は Linux で動きますか？",
        answer:
          "Mac アプリは動きません。ターミナル版は npx cmux で使え、x64 と ARM64 に対応しています。Mac の cmux から SSH で Linux マシンにつなぐこともできます。",
      },
      {
        asks: "WSL で cmux は使えますか？",
        answer:
          "WSL の中は Linux なので、npx cmux を試せます。ただし cmux は WSL を対応環境に挙げておらず、私たちも試していません。",
      },
      {
        asks: "Veynode は cmux の代わりになりますか？",
        answer:
          "使い方によります。複数のエージェントを並行して動かし、通知を受け取り、横でターミナルや Web ページを見たいなら代わりになります。速いネイティブのターミナルが欲しいなら、Herdr か wmux が合います。",
      },
    ],
    cta: CTA,
  },
};
