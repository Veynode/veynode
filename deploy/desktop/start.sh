#!/bin/bash
# Starts the desktop and Veynode in it, puts this computer into the account of the login code, and takes it out again
# when the container is stopped. Without a code it shows a page to sign in on, which needs `docker run -it`.
set -u
export DISPLAY=:0 XDG_RUNTIME_DIR=/tmp/run-person XDG_SESSION_TYPE=x11
# What Ubuntu's own session sets: its dock, colours and settings go by these.
export XDG_CURRENT_DESKTOP=ubuntu:GNOME XDG_SESSION_DESKTOP=ubuntu DESKTOP_SESSION=ubuntu GNOME_SHELL_SESSION_MODE=ubuntu
export XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share
mkdir -p -m 700 "$XDG_RUNTIME_DIR"
rm -f /tmp/.X0-lock /tmp/.X11-unix/X0
logs=$HOME/.cache/desktop
mkdir -p "$logs" "$HOME/Desktop"

is_in=
end() {
  trap '' INT TERM HUP
  if [ -n "$is_in" ]; then timeout 7 vn logout -y || echo "It is still in your account: remove it in Settings, Computers" >&2; fi
  exit "$1"
}
trap 'end 0' INT TERM HUP

fail() {
  echo "$1" >&2
  end 1
}

sudo rm -f /run/dbus/pid
sudo dbus-daemon --system --fork
# Not dbus-run-session around this script: docker stop would end that one first, and this could not log out any more.
# And at its usual place: a program that is not told of it, as from GNOME's terminal, looks there, and would else start
# another one, after which no agent sees what is in the windows.
export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
rm -f "$XDG_RUNTIME_DIR/bus"
setsid dbus-daemon --session --fork --address="$DBUS_SESSION_BUS_ADDRESS" 2>"$logs/bus.log"

# An image gets old, and vn does not update itself where it runs in the foreground. It takes its time while the desktop
# starts. What fails leaves the version that is there.
update() {
  curl -fsSL --connect-timeout 5 --max-time 20 https://app.veynode.com/install.sh -o "$logs/install.sh" &&
    VEYNODE_NO_START=1 sh "$logs/install.sh"
}
export -f update
export logs
before=$(vn version)
timeout 120 bash -c update >"$logs/update.log" 2>&1 &
updating=$!

# Each in a session of its own (setsid): Ctrl+C in the terminal is to reach only this script, which logs out first.
setsid Xvfb "$DISPLAY" -screen 0 "${SCREEN:-1440x900}x24" -nolisten tcp >"$logs/screen.log" 2>&1 &
for _ in $(seq 100); do
  xdpyinfo >/dev/null 2>&1 && break
  sleep 0.1
done
xdpyinfo >/dev/null 2>&1 || fail "The screen did not start: $(tail -n 3 "$logs/screen.log")"
pulseaudio --start --exit-idle-time=-1 >"$logs/sound.log" 2>&1
# Without systemd there is no gnome-session: the shell itself, and what gives the apps their theme.
setsid /usr/libexec/gsd-xsettings >"$logs/settings.log" 2>&1 &
setsid gnome-shell --x11 >"$logs/shell.log" 2>&1 &

# `wait` and not the command itself: docker stop is heard at once.
if ! wait "$updating"; then
  echo "Could not look for a newer Veynode, so this is $before: $(tail -n 1 "$logs/update.log")" >&2
elif [ "$(vn version)" != "$before" ]; then
  echo "Updated Veynode from $before to $(vn version)"
fi
unset VEYNODE_VERSION
# This makes the key by which vn knows a Veynode that runs. Two that make it at once, the one below and the first look
# for it, would each have another one, and it would never be found.
vn status >/dev/null 2>&1
setsid vn start --foreground >"$logs/veynode.log" 2>&1 &
veynode=$!
for _ in $(seq 150); do
  vn status >/dev/null 2>&1 && break
  kill -0 "$veynode" 2>/dev/null || break
  sleep 0.2
done
vn status >/dev/null 2>&1 || fail "Veynode did not start: $(tail -n 5 "$logs/veynode.log")"

is_in=1
if [ $# -gt 0 ]; then vn login --no-open -y "$@"; else vn login --no-open; fi || {
  is_in=
  fail "This computer is in no account, so it ends"
}
echo "Ctrl+C, or docker stop, takes this computer out of your account and ends it"
wait "$veynode"
fail "Veynode has ended: $(tail -n 5 "$logs/veynode.log")"
