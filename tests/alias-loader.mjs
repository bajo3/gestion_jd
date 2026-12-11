// Resuelve "@/..." a src/... (.ts) para probar módulos del front con node --test.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const base = new URL(specifier.slice(2), src);
    for (const ext of [".ts", ".tsx", "/index.ts"]) {
      const candidate = fileURLToPath(base) + ext;
      if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
    }
  }
  return nextResolve(specifier, context);
}
