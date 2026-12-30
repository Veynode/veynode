# A throwaway Ubuntu with its usual desktop, as one more computer in your Veynode account. README.md beside it says how to run it.
# `--target dev` brings the tools to write software with.
FROM ubuntu:24.04 AS desktop
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates curl git sudo tini locales less nano unzip procps xz-utils \
    xvfb xauth x11-utils xdg-utils dbus-x11 at-spi2-core \
    ubuntu-session gnome-session gnome-shell libgl1-mesa-dri gir1.2-dbusmenu-glib-0.4 \
    gnome-shell-extension-ubuntu-dock gnome-shell-extension-appindicator gnome-shell-extension-desktop-icons-ng \
    yaru-theme-gnome-shell yaru-theme-gtk yaru-theme-icon yaru-theme-sound ubuntu-settings ubuntu-wallpapers \
    nautilus gnome-terminal gnome-text-editor gnome-control-center gnome-system-monitor gnome-calculator eog \
    fonts-ubuntu fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji \
    pulseaudio pulseaudio-utils \
    libnss3 libgbm1 libgtk-3-0t64 libasound2t64 libxss1 libxtst6 \
  && locale-gen en_US.UTF-8 \
  # Ubuntu's own Firefox is a snap, which does not run in a container.
  && curl -fsSL https://packages.mozilla.org/apt/repo-signing-key.gpg -o /etc/apt/keyrings/mozilla.asc \
  && echo "deb [signed-by=/etc/apt/keyrings/mozilla.asc] https://packages.mozilla.org/apt mozilla main" > /etc/apt/sources.list.d/mozilla.list \
  && printf 'Package: firefox*\nPin: origin packages.mozilla.org\nPin-Priority: 1000\n' > /etc/apt/preferences.d/mozilla \
  && apt-get update && apt-get install -y --no-install-recommends firefox \
  && rm -rf /var/lib/apt/lists/* \
  && userdel -r ubuntu && useradd -m -s /bin/bash -u 1000 person \
  && echo 'person ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/person \
  && mkdir -p /tmp/.X11-unix /run/dbus && chmod 1777 /tmp/.X11-unix \
  # GNOME takes this empty folder for a systemd that runs, and ends when that does not answer.
  && rm -rf /run/systemd/seats
COPY --chmod=755 start.sh /usr/local/bin/start-desktop
COPY desktop.gschema.override /usr/share/glib-2.0/schemas/99_veynode.gschema.override
RUN glib-compile-schemas /usr/share/glib-2.0/schemas
USER person
WORKDIR /home/person
ENV LANG=en_US.UTF-8 SHELL=/bin/bash PATH=/home/person/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ARG VEYNODE_VERSION=latest
# start.sh goes by it too: the latest is looked for at each start, and one that is named here stays.
ENV VEYNODE_VERSION=$VEYNODE_VERSION
RUN curl -fsSL https://app.veynode.com/install.sh -o /tmp/install.sh \
  && VEYNODE_NO_START=1 sh /tmp/install.sh && rm /tmp/install.sh
ENTRYPOINT ["tini", "--", "start-desktop"]

FROM desktop AS dev
USER root
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    build-essential cmake pkg-config python3-dev python3-venv openssh-client \
    ripgrep fd-find jq sqlite3 zip file \
  && rm -rf /var/lib/apt/lists/* \
  # Debian and Ubuntu call it fdfind, which nobody looks for.
  && ln -s /usr/bin/fdfind /usr/local/bin/fd
# Both images are made for x64 and arm64, and Docker checks what comes.
COPY --from=node:26-bookworm-slim /usr/local/bin/node /usr/local/bin/
COPY --from=node:26-bookworm-slim /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
COPY --from=node:26-bookworm-slim /usr/local/include/node /usr/local/include/node
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /uvx /usr/local/bin/
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
USER person
# `npm install -g` without sudo.
ENV NPM_CONFIG_PREFIX=/home/person/.local
# As Veynode installs it. It has free models, which need no account. The link: its installer only tells shells of a person.
RUN curl -fsSL https://opencode.ai/v2/install -o /tmp/install && bash /tmp/install && rm /tmp/install \
  && ln -s ../../.opencode/bin/opencode .local/bin/opencode

# What is built without --target.
FROM desktop
