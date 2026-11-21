const crypto = require("node:crypto");

const key = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "")
  .replace(/\\n/g, "\n")
  .trim();

try {
  const privateKey = crypto.createPrivateKey(key);
  console.log("PRIVATE KEY VALID:", privateKey.asymmetricKeyType);
} catch (error) {
  console.log("PRIVATE KEY INVALID:", error.message);
  process.exitCode = 1;
}
