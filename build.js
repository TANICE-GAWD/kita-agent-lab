import { build } from "esbuild";
import { copyFile, cp } from "node:fs/promises";
await build({
  entryPoints: ["app.ts"],
  bundle: true,
  format: "esm",
  splitting: true,
  outdir: "dist",
  minify: true,
});
for (const file of ["index.html", "style.css"])
  await copyFile(file, "dist/" + file);
await cp("pages", "dist/pages", { recursive: true });
