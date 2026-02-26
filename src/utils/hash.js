// src/utils/hash.js
import crypto from "crypto";

/*
FIRST PRINCIPLE:
Hash = deterministic fingerprint of content.
Same input → same hash.
Tiny change → completely different hash.
*/
export function generateHash(text) {
  return crypto
    .createHash("sha256")
    .update(text)
    .digest("hex");
}