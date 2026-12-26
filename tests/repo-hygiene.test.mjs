import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");

test("repository hygiene: zip archive and duplicate HTML are removed", () => {
  assert.equal(fs.existsSync(path.join(root, "Saarthi-ClinicOS-Update.zip")), false);
  assert.equal(
    fs.existsSync(path.join(root, "index-69af40515d8c4d048b9259ad67185bd0.html")),
    false,
  );
  assert.equal(fs.existsSync(path.join(root, "public", "policy-assistant.html")), true);
});

test("no hardcoded dead Supabase project URL remains in source code", () => {
  const supabaseFile = fs.readFileSync(
    path.join(root, "src", "lib", "supabase.ts"),
    "utf8",
  );
  assert.doesNotMatch(supabaseFile, /lonrewrntcyuvnmyhunn\.supabase\.co/);
  assert.doesNotMatch(supabaseFile, /sb_publishable_PbwUK8Pjnj7We/);
});
