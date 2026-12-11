import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function validatePublicConfig(env) {
  const url = (env.VITE_SUPABASE_URL ?? "").trim();
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  if (!url || !key)
    throw new Error(
      "Deployment needs VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Configure .env.local or the hosting build variables first.",
    );
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "The Supabase project URL is invalid. Copy the HTTPS project URL from the dashboard.",
    );
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname.endsWith(".supabase.co") ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !["", "/"].includes(parsed.pathname)
  )
    throw new Error(
      "Use the standard HTTPS Supabase project URL. Custom domains need a separate security-header configuration.",
    );
  if (key.startsWith("sb_secret_"))
    throw new Error(
      "A secret key was placed in public client configuration. Replace it with a publishable key and rotate any exposed secret.",
    );
  if (
    key.startsWith("sb_publishable_") &&
    /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)
  )
    return;
  if (key.split(".").length === 3) {
    let payload;
    try {
      payload = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString("utf8"),
      );
    } catch {
      throw new Error(
        "The legacy public key is malformed. Copy a publishable or anon key from the dashboard.",
      );
    }
    if (payload.role === "anon") return;
    throw new Error(
      "Only a publishable key or a legacy anon key may be included in the frontend.",
    );
  }
  throw new Error(
    "The public key is missing, malformed, or a placeholder. Copy the publishable key from the dashboard.",
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    for (const name of [".env", ".env.local"])
      if (existsSync(name)) process.loadEnvFile(name);
    validatePublicConfig(process.env);
    console.log(
      "Public deployment configuration is present and valid in format. Live access must still be verified after sign-in.",
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
