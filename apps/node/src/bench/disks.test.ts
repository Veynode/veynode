import { expect, test } from "bun:test";

import { disksOf } from "./disks";

test("the disks of a Mac are those that the Finder shows, whatever they are called", () => {
  const mounts = `/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)
/dev/disk3s3 on /Volumes/Recovery (apfs, local, journaled, nobrowse)
/dev/disk5s1 on /Volumes/Work on (2) (apfs, local, nodev, nosuid, journaled, noowners)
//ada@nas._smb._tcp.local/Films on /Volumes/Films (smbfs, nodev, nosuid, mounted by ada)
`;
  expect(disksOf(mounts, "darwin").map(({ path }) => path)).toEqual(["/Volumes/Films", "/Volumes/Work on (2)"]);
});

test("the disks of Linux are where those that are plugged in go, with their names as they are written", () => {
  const mounts = `/dev/sda2 / ext4 rw,relatime 0 0
tmpfs /run/user/1000 tmpfs rw 0 0
/dev/sdb1 /media/ada/My\\040Stick vfat rw 0 0
/dev/sdc1 /mnt/data ext4 rw 0 0
`;
  expect(disksOf(mounts, "linux")).toEqual([
    { name: "My Stick", path: "/media/ada/My Stick" },
    { name: "data", path: "/mnt/data" },
  ]);
});
