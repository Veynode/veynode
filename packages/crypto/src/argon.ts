import { argon2id } from "hash-wasm";

export type Cost = { m: number; t: number; p: number; dkLen: number };

/** Argon2id in WebAssembly: the same bytes as in JavaScript, and much sooner, most of all on a phone. */
export const stretchFast = async (password: string, salt: Uint8Array, { m, t, p, dkLen }: Cost): Promise<Uint8Array> =>
  await argon2id({
    password,
    salt,
    memorySize: m,
    iterations: t,
    parallelism: p,
    hashLength: dkLen,
    outputType: "binary",
  });
