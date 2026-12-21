#!/usr/bin/env node
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

const verifyOnly = process.argv.slice(2).includes("--verify-only");
const unknownArgs = process.argv.slice(2).filter((arg) => arg !== "--verify-only");
if (unknownArgs.length > 0) {
  console.error(`Argumento(s) no reconocido(s): ${unknownArgs.join(" ")}`);
  process.exit(2);
}

const sourceDir = resolve(".output/public");
const assetDir = resolve(".cloudflare/output/v1/workers/default/assets");
const serviceWorker = "sw.js";

async function requireFile(path, description) {
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new Error("no es un archivo regular");
  } catch (error) {
    throw new Error(`${description} no encontrado en ${path}: ${error.message}`);
  }
}

async function main() {
  await requireFile(resolve(assetDir, "manifest.webmanifest"), "El Build Output de Cloudflare");
  try {
    const assetBundle = await stat(resolve(assetDir, "assets"));
    if (!assetBundle.isDirectory()) throw new Error("assets/ no es un directorio");
  } catch (error) {
    throw new Error(
      `El directorio de recursos del Build Output no está presente: ${error.message}`,
    );
  }
  await requireFile(resolve(sourceDir, serviceWorker), "El service worker PWA");

  const workerSourcePath = resolve(sourceDir, serviceWorker);
  const workerContents = await readFile(workerSourcePath, "utf8");
  const workboxFiles = [
    ...new Set(
      [...workerContents.matchAll(/\.\/(workbox-[A-Za-z0-9_-]+)(?:\.js)?/g)].map(
        (match) => `${match[1]}.js`,
      ),
    ),
  ];

  if (workboxFiles.length === 0) {
    throw new Error("sw.js no contiene una referencia externa verificable a workbox-*.js.");
  }

  const precacheAssets = [...workerContents.matchAll(/\{url:"([^"]+)",revision:/g)].map(
    (match) => match[1],
  );
  if (precacheAssets.length === 0) {
    throw new Error(
      "sw.js no contiene entradas de precache; revisa globDirectory/globPatterns de Workbox.",
    );
  }

  for (const asset of precacheAssets) {
    const assetPath = resolve(assetDir, decodeURIComponent(asset));
    if (!assetPath.startsWith(`${assetDir}${sep}`)) {
      throw new Error(`La URL precacheada sale del directorio de assets: ${asset}`);
    }
    await requireFile(assetPath, `Recurso precacheado (${asset})`);
  }

  const files = [serviceWorker, ...workboxFiles];
  for (const file of workboxFiles) {
    await requireFile(resolve(sourceDir, file), `Workbox referenciado (${file})`);
  }

  if (!verifyOnly) await mkdir(assetDir, { recursive: true });

  for (const file of files) {
    const sourcePath = resolve(sourceDir, file);
    const destinationPath = resolve(assetDir, file);

    if (!verifyOnly) {
      await mkdir(dirname(destinationPath), { recursive: true });
      await copyFile(sourcePath, destinationPath);
    }

    await requireFile(destinationPath, `Asset PWA empaquetable (${file})`);
    const [sourceBytes, destinationBytes] = await Promise.all([
      readFile(sourcePath),
      readFile(destinationPath),
    ]);
    if (!sourceBytes.equals(destinationBytes)) {
      throw new Error(`${file} difiere entre ${sourcePath} y ${destinationPath}.`);
    }
  }

  console.log(
    `${verifyOnly ? "Verificación" : "Sincronización"} PWA OK: ${files.length} archivos PWA y ${precacheAssets.length} recursos precacheados en ${assetDir}`,
  );
}

main().catch((error) => {
  console.error(`Error sincronizando/verificando assets PWA: ${error.message}`);
  process.exitCode = 1;
});
