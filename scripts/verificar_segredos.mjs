#!/usr/bin/env node
// Critério de aceite 7: nenhuma chave ou segredo no código do front ou no repositório.
// Varre os arquivos versionados (git ls-files) e o build (dist/). Sai com erro se achar algo.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const PADROES = [
  [/sk-ant-[A-Za-z0-9_-]{20,}/, "chave da API da Anthropic"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "chave privada"],
  [/SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']?[A-Za-z0-9_.-]{20,}/, "service_role preenchida"],
  [/ANTHROPIC_API_KEY\s*=\s*["']?[A-Za-z0-9_-]{20,}/, "ANTHROPIC_API_KEY preenchida"],
  [/ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/, "token do GitHub"],
  [/postgres(?:ql)?:\/\/[^:\s]+:[^@\s]{6,}@(?!127\.0\.0\.1|localhost)[^\s"']+/, "senha de banco em URL"],
];
// JWT com role service_role (a anon pode ir para o front; a service_role nunca)
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
const papelJwt = (t) => { try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).role; } catch { return null; } };

const arquivos = execSync("git ls-files", { encoding: "utf-8" }).split("\n").filter(Boolean);
const listar = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? listar(p) : [p]; });
if (existsSync("dist")) arquivos.push(...listar("dist"));
const proibidos = arquivos.filter((f) => /(^|\/)\.env(\.|$)(?!example)/.test(f) || /\.xlsx$/i.test(f));

const achados = proibidos.map((f) => `${f}: arquivo que não pode ser versionado/publicado`);
for (const f of arquivos) {
  if (!existsSync(f) || statSync(f).size > 5_000_000 || /\.(png|jpe?g|webp|woff2?|mp4|webm|zip|pdf)$/i.test(f)) continue;
  const txt = readFileSync(f, "utf-8");
  for (const [re, nome] of PADROES) if (re.test(txt)) achados.push(`${f}: ${nome}`);
  for (const t of txt.match(JWT) ?? []) if (papelJwt(t) === "service_role") achados.push(`${f}: JWT service_role`);
}
if (achados.length) { console.error("Segredos encontrados:\n" + achados.map((a) => ` - ${a}`).join("\n")); process.exit(1); }
console.log(`OK: ${arquivos.length} arquivos verificados, nenhum segredo.`);
