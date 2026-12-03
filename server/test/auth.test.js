import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkPassword,
  createSession,
  decryptSecret,
  encryptSecret,
  isValidEmail,
  isValidPassword,
  makePasswordHash,
  normalizeEmail,
  publicUser,
  verifySession,
} from "../src/auth.js";

process.env.AUTH_SECRET = "test-session-secret-with-more-than-32-characters";
process.env.SECRET_ENCRYPTION_KEY = "51".repeat(32);

test("passwords verify only against their salted hash", async () => {
  const credentials = await makePasswordHash("long-test-password");
  assert.notEqual(credentials.hash, "long-test-password");
  assert.equal(await checkPassword("long-test-password", credentials.salt, credentials.hash), true);
  assert.equal(await checkPassword("wrong-password", credentials.salt, credentials.hash), false);
});

test("session signatures reject tampering", () => {
  const token = createSession({ _id: "507f1f77bcf86cd799439011" });
  assert.deepEqual(verifySession(token), {
    userId: "507f1f77bcf86cd799439011",
    authVersion: 0,
  });
  assert.equal(verifySession(`${token}x`), null);
});

test("admin-managed API secrets encrypt and decrypt", () => {
  const encrypted = encryptSecret("test-api-key-never-logged");
  assert.notEqual(encrypted, "test-api-key-never-logged");
  assert.equal(decryptSecret(encrypted), "test-api-key-never-logged");
});

test("public account data never includes password material", () => {
  const user = publicUser({
    _id: "507f1f77bcf86cd799439011",
    email: "person@example.com",
    role: "user",
    passwordHash: "private-hash",
    passwordSalt: "private-salt",
  });
  assert.deepEqual(user, {
    _id: "507f1f77bcf86cd799439011",
    email: "person@example.com",
    role: "user",
    createdAt: undefined,
  });
});

test("sign-up validation normalizes email and enforces password length", () => {
  const email = normalizeEmail("  Person@Example.com ");
  assert.equal(email, "person@example.com");
  assert.equal(isValidEmail(email), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidPassword("short"), false);
  assert.equal(isValidPassword("long-enough-password"), true);
  assert.equal(isValidPassword("x".repeat(257)), false);
});
