import assert from "node:assert/strict";
import test from "node:test";
import { validateQaStagingTarget } from "./qa-staging-target.mjs";

test("rejects remote QA without an explicit staging URL", () => {
  assert.throws(
    () => validateQaStagingTarget(undefined, "abcdefghijklmnopqrst"),
    /TEST_SUPABASE_URL/,
  );
});

test("rejects remote QA without an explicit expected project ref", () => {
  assert.throws(
    () => validateQaStagingTarget("https://abcdefghijklmnopqrst.supabase.co", undefined),
    /TEST_STAGING_PROJECT_REF/,
  );
});

test("blocks the only connected, unconfirmed Supabase project", () => {
  assert.throws(
    () =>
      validateQaStagingTarget("https://nvbrgayfxauqbzwhynmb.supabase.co", "nvbrgayfxauqbzwhynmb"),
    /Destino bloqueado/,
  );
});

test("rejects URL/ref mismatch", () => {
  assert.throws(
    () =>
      validateQaStagingTarget("https://abcdefghijklmnopqrst.supabase.co", "uvwxyzabcdefghijklmn"),
    /no coincide/,
  );
});

test("rejects non-HTTPS project URLs", () => {
  assert.throws(
    () =>
      validateQaStagingTarget("http://abcdefghijklmnopqrst.supabase.co", "abcdefghijklmnopqrst"),
    /HTTPS/,
  );
});

test("accepts only the exact explicitly confirmed isolated Supabase ref", () => {
  assert.equal(
    validateQaStagingTarget("https://abcdefghijklmnopqrst.supabase.co", "abcdefghijklmnopqrst"),
    "abcdefghijklmnopqrst",
  );
});
