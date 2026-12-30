import { expect, test } from "bun:test";

import { formOfMac, formOfPc } from "./form";

test("a PC is in a cloud when its maker is one, or the case says so, whatever the case is", () => {
  expect(formOfPc({ maker: "Hetzner", product: "vServer", chassis: 1 })).toBe("cloud");
  expect(formOfPc({ maker: "Amazon EC2", product: "t3.micro", chassis: 1 })).toBe("cloud");
  expect(formOfPc({ maker: "Google", product: "Google Compute Engine", chassis: 1 })).toBe("cloud");
  const microsoft = { maker: "Microsoft Corporation", product: "Virtual Machine", chassis: 3 };
  expect(formOfPc({ ...microsoft, asset: "7783-7084-3265-9085-8269-3286-77" })).toBe("cloud");
  expect(formOfPc(microsoft)).toBeUndefined();
  expect(formOfPc({ maker: "Google", product: "Eve", chassis: 9 })).toBe("laptop");
});

test("else it goes by its case, and one that says nothing is not known", () => {
  expect(formOfPc({ maker: "LENOVO", product: "20XW", chassis: 10 })).toBe("laptop");
  expect(formOfPc({ maker: "Dell Inc.", product: "PowerEdge R640", chassis: 23 })).toBe("server");
  expect(formOfPc({ maker: "ASUSTeK", product: "NUC", chassis: 35 })).toBe("mini");
  expect(formOfPc({ product: "Raspberry Pi 5 Model B Rev 1.0" })).toBe("mini");
  expect(formOfPc({ maker: "QEMU", product: "Standard PC", chassis: 1 })).toBeUndefined();
  expect(formOfPc({})).toBeUndefined();
});

test("a Mac goes by the name of its model", () => {
  expect(["MacBook Air", "Mac mini", "Mac Studio", "iMac", "Mac Pro", ""].map(formOfMac)).toEqual([
    ...["laptop", "mini", "mini", "desktop", "desktop", "desktop"],
  ] as ReturnType<typeof formOfMac>[]);
});
