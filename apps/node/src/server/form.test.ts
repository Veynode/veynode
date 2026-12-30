import { expect, test } from "bun:test";

import { formOfMac, formOfPc, hashMachineId, macModelOf, parseMacPlatformUuid, parseWindowsMachineGuid } from "./form";

test("a PC is in a cloud when its maker, environment, container, or case says so", () => {
  expect(formOfPc({ maker: "Hetzner", product: "vServer", chassis: 1 })).toBe("cloud");
  expect(formOfPc({ maker: "Amazon EC2", product: "t3.micro", chassis: 1 })).toBe("cloud");
  expect(formOfPc({ uuid: "EC2A1B2C-0000-1111" })).toBe("cloud");
  expect(formOfPc({ bios: "Amazon" })).toBe("cloud");
  expect(formOfPc({ maker: "Google", product: "Google Compute Engine", chassis: 1 })).toBe("cloud");
  const microsoft = { maker: "Microsoft Corporation", product: "Virtual Machine", chassis: 3 };
  expect(formOfPc({ ...microsoft, asset: "7783-7084-3265-9085-8269-3286-77" })).toBe("cloud");
  expect(formOfPc(microsoft)).toBeUndefined();
  expect(formOfPc({ maker: "Google", product: "Eve", chassis: 9 })).toBe("laptop");
  expect(formOfPc({ env: { CODESPACES: "true" } })).toBe("cloud");
  expect(formOfPc({ env: { KUBERNETES_SERVICE_HOST: "10.0.0.1" } })).toBe("cloud");
  expect(formOfPc({ container: true })).toBe("cloud");
  // Non-containerized WSL is treated as local Linux, whereas a container inside WSL is cloud.
  expect(formOfPc({ ...microsoft, wsl: true })).toBeUndefined();
  expect(formOfPc({ container: true, wsl: true })).toBe("cloud");
});

test("else it goes by its case, and one that says nothing is not known", () => {
  expect(formOfPc({ maker: "LENOVO", product: "20XW", chassis: 10 })).toBe("laptop");
  expect(formOfPc({ maker: "Dell Inc.", product: "PowerEdge R640", chassis: 23 })).toBe("server");
  expect(formOfPc({ maker: "ASUSTeK", product: "NUC", chassis: 35 })).toBe("mini");
  expect(formOfPc({ product: "Raspberry Pi 5 Model B Rev 1.0" })).toBe("mini");
  expect(formOfPc({ maker: "QEMU", product: "Standard PC", chassis: 1 })).toBeUndefined();
  expect(formOfPc({})).toBeUndefined();
});

test("a Mac goes by the name of its model, and identifies MacBook Pro/Air and Mac mini/Studio", () => {
  expect(["MacBook Air", "Mac mini", "Mac Studio", "iMac", "Mac Pro", ""].map(formOfMac)).toEqual([
    ...["laptop", "mini", "mini", "desktop", "desktop", "desktop"],
  ] as ReturnType<typeof formOfMac>[]);

  expect(macModelOf('"product-name" = <"MacBook Pro (14-inch, 2021)">')).toBe("macbook-pro");
  expect(macModelOf('"product-name" = <"MacBook Air (15-inch, M3)">')).toBe("macbook-air");
  expect(macModelOf('"product-name" = <"Mac mini (M4, 2024)">')).toBe("mac-mini");
  expect(macModelOf('"product-name" = <"Mac Studio (2023)">')).toBe("mac-studio");
  expect(macModelOf('"product-name" = <"iMac (24-inch, M3)">')).toBeUndefined();
  expect(macModelOf(undefined, '"model" = <"MacBookPro18,3">')).toBe("macbook-pro");
  expect(macModelOf(undefined, '"model" = <"Mac14,13">')).toBe("mac-studio");
  expect(macModelOf(undefined, '"model" = <"Mac16,10">')).toBe("mac-mini");
  expect(macModelOf(undefined, '"model" = <"Mac15,12">')).toBe("macbook-air");
  expect(macModelOf(undefined, '"model" = <"Mac99,1">')).toBeUndefined();
});

test("hashMachineId and OS UUID parsers produce stable irreversible fingerprints", () => {
  const raw = "A1B2C3D4-E5F6-7890-ABCD-EF1234567890";
  const a = hashMachineId(raw);
  expect(a).toMatch(/^[0-9a-f]{16}$/);
  expect(a).toBe(hashMachineId(`  ${raw.toLowerCase()}\n`));
  expect(a).not.toContain("a1b2c3d4");
  expect(hashMachineId("   ")).toBeUndefined();

  expect(parseMacPlatformUuid('"IOPlatformUUID" = "550E8400-E29B-41D4-A716-446655440000"')).toBe(
    "550E8400-E29B-41D4-A716-446655440000",
  );
  expect(parseWindowsMachineGuid("    MachineGuid    REG_SZ    12345678-90ab-cdef-1234-567890abcdef\r\n")).toBe(
    "12345678-90ab-cdef-1234-567890abcdef",
  );
});
