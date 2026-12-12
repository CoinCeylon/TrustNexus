import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(testsDir, "..", "src");

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2).replace(/\//g, path.sep);
    const fullPath =
      rel.endsWith(".ts") || rel.endsWith(".tsx")
        ? path.join(srcRoot, rel)
        : path.join(srcRoot, `${rel}.ts`);
    return nextResolve(pathToFileURL(fullPath).href, context);
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !specifier.endsWith(".ts") &&
    !specifier.endsWith(".mjs") &&
    !specifier.endsWith(".js") &&
    context.parentURL
  ) {
    const parentPath = fileURLToPath(context.parentURL);
    const candidateTs = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
    if (fs.existsSync(candidateTs)) {
      return nextResolve(pathToFileURL(candidateTs).href, context);
    }
  }

  return nextResolve(specifier, context);
}
