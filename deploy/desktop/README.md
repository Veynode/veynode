# A throwaway Ubuntu desktop in Docker

Ubuntu 24.04 with its usual desktop (GNOME, with the dock), Firefox and Veynode, as one more computer in your account: chats, terminals, web pages and its desktop. For letting an agent install and try things away from your own computer, or for a look at Veynode. The image is not published yet, so build it, in this folder:

```sh
docker build -t veynode-desktop .
docker run --rm -it --shm-size=1g --security-opt seccomp=seccomp.json veynode-desktop vn_…
```

`vn_…` is the login code from "Add a computer" in the web app: of the line it shows, take what follows `sh -s --`, with `--server` if it is there. Under Options there, switch on "Only to be controlled" when an agent is to try things in it: else it can use your other computers too. Without a code it shows a page to sign in on.

Ctrl+C or `docker stop` takes it out of your account, and `--rm` deletes all that was in it. After `docker kill` or a power cut it stays in the list of your computers until you remove it there.

- **For writing software**: `docker build --target dev -t veynode-desktop:dev .` has OpenCode too, whose free models need no account, and Node 26, Python with `uv`, C and C++ compilers, CMake, SQLite, `rg`, `fd` and `jq`. `npm install -g` needs no `sudo`. It is 1.1 GB to download instead of 0.8.
- **Its name**: `--name "Trial"` behind the code.
- **The size of the screen**: `-e SCREEN=1920x1080` before the image; else 1440x900.
- **Updates**: at each start it gets the latest Veynode; without a network it takes the one in the image. All else, such as Firefox and Ubuntu's security fixes, is as old as the image: `docker build --pull --no-cache -t veynode-desktop .` makes it anew, and without these two words Docker takes much of the old one.
- **Another version of Veynode**, which then stays: `-e VEYNODE_VERSION=0.2.13` before the image, or `--build-arg VEYNODE_VERSION=0.2.13` when you build it.
- **`seccomp.json`** is Docker's own list of what a container may ask of the kernel, and `clone` and `unshare` in addition. Browsers keep web pages apart from the system with these. Without it Veynode's own browser does not start; do not use `--privileged` instead.
- **`sudo`** asks for no password in it. A container shares the kernel of its host: for software you do not trust at all, use a virtual machine.
- There is no graphics card: the processor draws and encodes the picture, so animations are off. Nor is there systemd: what needs it, such as snaps, `systemctl` and the network in Settings, does not work.
