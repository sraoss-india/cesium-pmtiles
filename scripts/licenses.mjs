import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Shorter texts than any licence that has to be reproduced. */
const MIN_LICENSE_LENGTH = 400;

/** Names of the npm packages with code in the result of an esbuild with `metafile: true`. */
export function bundledPackages({ outputs }) {
  const inputs = Object.values(outputs).flatMap((output) =>
    Object.entries(output.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0),
  );
  const names = inputs.map(([path]) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(path)?.[1]);
  return new Set(names.filter(Boolean));
}

async function licenseText(name) {
  const directory = join(root, "node_modules", name);
  const entries = await readdir(directory).catch(() => []);
  const file = entries.find((entry) => /^licen[cs]e(\.\w+)?$/i.test(entry));
  // Some packages are published without the file; those have a copy from their repository here.
  const path = file
    ? join(directory, file)
    : join(root, "scripts/licenses", `${name.replace("/", "__")}.txt`);
  const text = (await readFile(path, "utf8").catch(() => "")).replaceAll("\r\n", "\n").trim();
  if (text.length < MIN_LICENSE_LENGTH || !/copyright/i.test(text)) {
    throw new Error(`No complete licence text for the bundled package ${name}: ${path}`);
  }
  return text;
}

/**
 * The licences of all bundled packages, which require their text to accompany
 * the code. Throws if one is missing or empty.
 */
export async function thirdPartyLicenses(packages) {
  const sections = [];
  for (const name of [...packages].sort()) {
    const text = await licenseText(name);
    const manifest = await readFile(join(root, "node_modules", name, "package.json"), "utf8");
    const { version, license } = JSON.parse(manifest);
    sections.push(`${name} ${version} (${license})\n${"-".repeat(72)}\n\n${text}\n`);
  }
  if (sections.length === 0) {
    throw new Error("Found no bundled packages");
  }
  return `The JavaScript files next to this one contain code from the following packages.\n\n\n${sections.join("\n\n")}`;
}
