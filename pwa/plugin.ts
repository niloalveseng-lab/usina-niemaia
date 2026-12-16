import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

/** Gera dist/sw.js com a lista de arquivos do build para abrir o app sem sinal */
export function pwa(): Plugin {
  return {
    name: "usina-pwa",
    apply: "build",
    generateBundle(_o, bundle) {
      const doBuild = Object.keys(bundle).filter((f) => /\.(js|css|html|woff2)$/.test(f) && !f.endsWith(".map"));
      const publico = ["manifest.webmanifest", ...readdirSync("public/brand").filter((f) => /^(icon-|niemaia-mark|niemaia-icon|niemaia-logo-light-420)/.test(f)).map((f) => `brand/${f}`)];
      const lista = [...new Set(["index.html", ...doBuild, ...publico])].sort();
      const versao = createHash("sha256").update(lista.join("|")).digest("hex").slice(0, 10);
      const src = readFileSync(join("pwa", "sw.template.js"), "utf-8").replace("__VERSAO__", versao).replace("__PRECACHE__", JSON.stringify(lista));
      this.emitFile({ type: "asset", fileName: "sw.js", source: src });
    },
  };
}
