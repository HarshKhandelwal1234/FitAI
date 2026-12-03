import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const cookieName = "fitai_session";
const sessionLifetimeSeconds = 12 * 60 * 60;

export const normalizeEmail = (email) => typeof email === "string" ? email.trim().toLowerCase() : "";
export const isValidEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const isValidPassword = (password) => typeof password === "string" && password.length >= 12 && password.length <= 256;
export const publicUser = (user) => ({
  _id: String(user._id),
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
});

export async function makePasswordHash(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 64, { maxmem: 64 * 1024 * 1024 });
  return { salt, hash: hash.toString("hex") };
}

export async function checkPassword(password, salt, expectedHash) {
  const actualHash = await scrypt(password, salt, 64, { maxmem: 64 * 1024 * 1024 });
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actualHash.length && timingSafeEqual(actualHash, expected);
}

function sessionSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    const error = new Error("AUTH_SECRET must contain at least 32 characters.");
    error.status = 503;
    throw error;
  }
  return secret;
}

function sessionSignature(payload) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function createSession(user) {
  const payload = Buffer.from(JSON.stringify({
    sub: String(user._id),
    ver: user.authVersion || 0,
    exp: Math.floor(Date.now() / 1000) + sessionLifetimeSeconds,
  })).toString("base64url");
  return `${payload}.${sessionSignature(payload)}`;
}

export function verifySession(token) {
  if (typeof token !== "string") return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  let expected;
  try {
    expected = Buffer.from(sessionSignature(payload));
  } catch {
    return null;
  }
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof data.sub !== "string" ||
      !Number.isInteger(data.ver) ||
      !Number.isInteger(data.exp) ||
      data.exp <= Date.now() / 1000
    ) return null;
    return { userId: data.sub, authVersion: data.ver };
  } catch {
    return null;
  }
}

function cookieOptions(maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export function setSessionCookie(response, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionLifetimeSeconds}${secure}`,
  );
}

export function clearSessionCookie(response) {
  response.setHeader("Set-Cookie", cookieOptions(0));
}

export function getSessionCookie(request) {
  const header = request.headers.cookie || "";
  for (const part of header.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === cookieName) {
      try {
        return decodeURIComponent(valueParts.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function encryptionKey() {
  const encoded = process.env.SECRET_ENCRYPTION_KEY || "";
  if (!/^[\da-f]{64}$/i.test(encoded)) {
    const error = new Error("SECRET_ENCRYPTION_KEY must be a 32-byte hexadecimal value.");
    error.status = 503;
    throw error;
  }
  return Buffer.from(encoded, "hex");
}

export function encryptSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(value) {
  const [version, ivHex, tagHex, encryptedHex] = value.split(":");
  if (version !== "v1" || !ivHex || !tagHex || !encryptedHex) {
    throw new Error("Stored secret has an unsupported format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}
