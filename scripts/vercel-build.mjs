// Build script that Vercel runs instead of `npm run build` (package.json "vercel-build").
//
// Production deploys first sync the database schema with `prisma db push` (FEATURES.md rule 4.5.4),
// so a merged schema change can never go live before its tables/columns exist.
// Preview deploys skip this: they share the production database, and an unmerged PR must not
// change the production schema. `db push` refuses changes that would lose data unless
// --accept-data-loss is given, so such a change fails the build instead of dropping data.
import { execSync } from "node:child_process";

const run = (command) => execSync(command, { stdio: "inherit" });

if (process.env.VERCEL_ENV === "production") {
  console.log("[vercel-build] Production deploy: syncing database schema (prisma db push)...");
  run("npx prisma db push");
} else {
  console.log(`[vercel-build] ${process.env.VERCEL_ENV ?? "local"} build: skipping prisma db push.`);
}

run("npx next build");
