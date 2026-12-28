const digest = async (salt: string, password: string): Promise<string> => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * How passwords are kept where a request may take 10 ms of the processor, as on Cloudflare's free plan: better-auth's own
 * scrypt takes 40. It protects no less here. What comes in is no password but 256 bits that the device made of one with
 * Argon2id (`keysOfPassword` in packages/crypto), and whoever reads the table has to do that again for each guess.
 */
export const lightPasswords = {
  hash: async (password: string): Promise<string> => {
    const salt = crypto.randomUUID();
    return `${salt}:${await digest(salt, password)}`;
  },
  verify: async ({ hash, password }: { hash: string; password: string }): Promise<boolean> => {
    const sep = hash.indexOf(":");
    if (sep <= 0) return false;
    return equal(hash.slice(sep + 1), await digest(hash.slice(0, sep), password));
  },
};
