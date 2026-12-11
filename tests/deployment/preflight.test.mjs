import test from "node:test";
import assert from "node:assert/strict";
import { validatePublicConfig } from "../../scripts/verification/deploy-ready.mjs";
const good = {
  VITE_SUPABASE_URL: "https://exampleproject.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: `sb_publishable_${"a".repeat(30)}`,
};
test("refuses publishing without connected configuration", () => {
  assert.throws(() => validatePublicConfig({}), /Deployment needs/);
});
test("accepts public publishable configuration", () => {
  assert.doesNotThrow(() => validatePublicConfig(good));
});
test("rejects secret credentials in client variables", () => {
  assert.throws(
    () =>
      validatePublicConfig({
        ...good,
        VITE_SUPABASE_PUBLISHABLE_KEY: `sb_secret_${"a".repeat(30)}`,
      }),
    /secret key/,
  );
});
test("rejects unsafe or unsupported database URLs", () => {
  for (const url of [
    "http://exampleproject.supabase.co",
    "https://exampleproject.supabase.co.evil.example",
    "https://user:pass@exampleproject.supabase.co",
    "https://exampleproject.supabase.co/rest/v1",
  ])
    assert.throws(
      () => validatePublicConfig({ ...good, VITE_SUPABASE_URL: url }),
      /standard HTTPS/,
    );
});
test("accepts a legacy anon key and rejects privileged roles", () => {
  const jwt = (role) =>
    `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.signature`;
  assert.doesNotThrow(() =>
    validatePublicConfig({
      ...good,
      VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
    }),
  );
  assert.throws(
    () =>
      validatePublicConfig({
        ...good,
        VITE_SUPABASE_PUBLISHABLE_KEY: jwt("service_role"),
      }),
    /Only a publishable/,
  );
});
test("rejects placeholders and malformed keys", () => {
  assert.throws(
    () =>
      validatePublicConfig({
        ...good,
        VITE_SUPABASE_PUBLISHABLE_KEY: "YOUR_PUBLIC_PUBLISHABLE_KEY",
      }),
    /placeholder/,
  );
});
