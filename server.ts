import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const ENV_PASSWORD_SALT = crypto.randomBytes(16).toString("hex");

interface AdminClaimRecord {
  email: string;
  salt: string;
  hash: string;
}

let claimedAdminRecord: AdminClaimRecord | null = null;
const revokedTokens = new Set<string>();

function hashPasswordScrypt(password: string, salt: string): Buffer {
  return crypto.scryptSync(password, salt, 64);
}

function constantTimeEqualsString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      role: "admin",
      jti: crypto.randomUUID(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { email: string; jti: string } | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  if (!constantTimeEqualsString(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; role?: string; jti?: string; exp?: number };
    if (
      parsed.role !== "admin" ||
      !parsed.email ||
      !parsed.exp ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { email: parsed.email, jti: parsed.jti || "" };
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim();
}

const app = express();
app.use(express.json({ limit: "10mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

app.get("/api/admin/auth/status", (_req, res) => {
  const envPasswordSet = Boolean(
    process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0
  );
  const configured = envPasswordSet || Boolean(claimedAdminRecord);
  res.json({
    configured,
    mode: envPasswordSet ? "env" : claimedAdminRecord ? "claimed" : "claim_required",
  });
});

app.post("/api/admin/auth/claim", (req, res) => {
  const envPasswordSet = Boolean(
    process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0
  );
  if (envPasswordSet || claimedAdminRecord) {
    res.status(409).json({ error: "Admin credentials have already been configured." });
    return;
  }

  const { email, password } = req.body as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Email/username and password are required." });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length < 3 || normalizedEmail.length > 200) {
    res.status(400).json({ error: "Enter a valid admin email or username (at least 3 characters)." });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    return;
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPasswordScrypt(password, salt).toString("hex");
  claimedAdminRecord = { email: normalizedEmail, salt, hash };

  const token = signAdminToken(normalizedEmail);
  res.json({ token, email: normalizedEmail, role: "admin" });
});

app.post("/api/admin/auth/login", (req, res) => {
  const { email, password } = req.body as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Email/username and password are required." });
    return;
  }

  const normalizedInputEmail = email.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim() || "";
  const envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();

  if (envPassword.length > 0) {
    if (envEmail && !constantTimeEqualsString(normalizedInputEmail, envEmail)) {
      res.status(401).json({ error: "Invalid admin credentials." });
      return;
    }
    const expectedHash = hashPasswordScrypt(envPassword, ENV_PASSWORD_SALT);
    const inputHash = hashPasswordScrypt(password, ENV_PASSWORD_SALT);
    if (!crypto.timingSafeEqual(expectedHash, inputHash)) {
      res.status(401).json({ error: "Invalid admin credentials." });
      return;
    }
    const token = signAdminToken(envEmail || normalizedInputEmail);
    res.json({ token, email: envEmail || normalizedInputEmail, role: "admin" });
    return;
  }

  if (!claimedAdminRecord) {
    res.status(403).json({ error: "Admin account has not been claimed yet." });
    return;
  }

  if (!constantTimeEqualsString(normalizedInputEmail, claimedAdminRecord.email)) {
    res.status(401).json({ error: "Invalid admin credentials." });
    return;
  }

  const candidateHash = hashPasswordScrypt(password, claimedAdminRecord.salt);
  const storedHash = Buffer.from(claimedAdminRecord.hash, "hex");
  if (
    candidateHash.length !== storedHash.length ||
    !crypto.timingSafeEqual(candidateHash, storedHash)
  ) {
    res.status(401).json({ error: "Invalid admin credentials." });
    return;
  }

  const token = signAdminToken(claimedAdminRecord.email);
  res.json({ token, email: claimedAdminRecord.email, role: "admin" });
});

app.get("/api/admin/auth/me", (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Missing authorization token." });
    return;
  }
  const verified = verifyAdminToken(token);
  if (!verified) {
    res.status(401).json({ error: "Invalid or expired session token." });
    return;
  }
  res.json({ email: verified.email, role: "admin" });
});

app.post("/api/admin/auth/logout", (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    revokedTokens.add(token);
  }
  res.json({ ok: true });
});

app.post("/api/extract-questions", upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Please upload a PDF, Word (.docx/.doc), or image file." });
      return;
    }

    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    let extractedRawText = "";
    let useMultimodal = false;
    let multimodalMime = mime;

    if (ext === ".docx" || mime.includes("wordprocessingml")) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      extractedRawText = (result.value || "").trim();
    } else if (ext === ".doc" || mime === "application/msword") {
      const WordExtractorModule = await import("word-extractor");
      const WordExtractor = (WordExtractorModule.default || WordExtractorModule) as new () => {
        extract: (buf: Buffer) => Promise<{ getBody: () => string }>;
      };
      const extractor = new WordExtractor();
      const doc = await extractor.extract(file.buffer);
      extractedRawText = (doc.getBody() || "").trim();
    } else if (ext === ".pdf" || mime === "application/pdf") {
      try {
        const { PDFParse } = await import("pdf-parse");
        const parser = new PDFParse({ data: file.buffer });
        const textResult = await parser.getText();
        extractedRawText = (textResult.text || "").trim();
        await parser.destroy();
      } catch {
        extractedRawText = "";
      }
      if (extractedRawText.length < 80) {
        useMultimodal = true;
        multimodalMime = "application/pdf";
      }
    } else if (
      [".png", ".jpg", ".jpeg", ".webp"].includes(ext) ||
      mime.startsWith("image/")
    ) {
      useMultimodal = true;
      multimodalMime = mime || (ext === ".png" ? "image/png" : "image/jpeg");
    } else {
      res.status(400).json({
        error: "Unsupported file format. Upload a PDF, Word (.docx/.doc), or image file.",
      });
      return;
    }

    const ai = getGeminiClient();

    const extractionPrompt = `You are an exam question extractor with OCR.
TASK:
1. Read the entire uploaded file. Use OCR if it is a scan/image.
2. Extract ONLY the questions that are explicitly written in the file. Do NOT invent questions. Do NOT rephrase. Copy word-for-word.
3. Return at most 30 questions (up to 30). If the file has fewer than 30, return all of them.
4. Ignore answers, memos, instructions, headers, footers, page numbers, and examples.
5. Keep multi-line questions together.
6. If any word is illegible, replace ONLY that word with [illegible].
7. If a question clearly includes multiple-choice options (e.g. A, B, C, D) written in the file, include them in the options array; otherwise return an empty options array and type "short_answer".`;

    const parts = useMultimodal
      ? [
          {
            inlineData: {
              mimeType: multimodalMime,
              data: file.buffer.toString("base64"),
            },
          },
          { text: extractionPrompt },
        ]
      : [
          {
            text: `${extractionPrompt}\n\nDOCUMENT TEXT:\n${extractedRawText}`,
          },
        ];

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  text: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ["number", "text", "options"],
              },
            },
          },
          required: ["questions"],
        },
      },
    });

    const rawJson = (response.text ?? "{}").trim();
    const parsed = JSON.parse(rawJson) as {
      questions?: Array<{ number?: number; text?: string; options?: string[] }>;
    };

    const items = (parsed.questions || [])
      .filter((q) => typeof q.text === "string" && q.text.trim().length > 0)
      .slice(0, 30)
      .map((q, idx) => ({
        number: idx + 1,
        text: (q.text || "").trim(),
        options: Array.isArray(q.options)
          ? q.options.map((o) => String(o).trim()).filter(Boolean)
          : [],
      }));

    const formattedLines = items.map((q) => `Question ${q.number}: ${q.text}`);
    if (items.length < 30) {
      formattedLines.push(`NOTE: File only contained ${items.length} questions`);
    }
    formattedLines.push(
      "SELECT MARKING: Reply with [1] for 1 mark each, [2] for 2 marks each, or [Custom: X marks] to set your own"
    );

    res.json({
      questions: items,
      count: items.length,
      formattedText: formattedLines.join("\n"),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to extract questions.";
    res.status(500).json({ error: message });
  }
});

app.post("/api/grade-short-answer", async (req, res) => {
  try {
    const {
      questionText,
      studentAnswer,
      correctAnswer,
      markingRubric,
      expectedResponse,
      maxMarks,
    } = req.body as {
      questionText?: string;
      studentAnswer?: string;
      correctAnswer?: string;
      markingRubric?: string;
      expectedResponse?: string;
      maxMarks?: number;
    };

    if (!studentAnswer || !studentAnswer.trim()) {
      res.json({ marksAwarded: 0, isCorrect: false, feedback: "No response submitted." });
      return;
    }

    const total = Number(maxMarks) > 0 ? Number(maxMarks) : 1;
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Grade this Botswana driving theory short-answer response strictly using the provided marking key.
Question: ${questionText || ""}
Correct Answer Key: ${correctAnswer || ""}
Expected Response: ${expectedResponse || ""}
Marking Rubric: ${markingRubric || ""}
Maximum Marks: ${total}
Student Answer: ${studentAnswer}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            marksAwarded: { type: Type.NUMBER },
            isCorrect: { type: Type.BOOLEAN },
            feedback: { type: Type.STRING },
          },
          required: ["marksAwarded", "isCorrect", "feedback"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim()) as {
      marksAwarded?: number;
      isCorrect?: boolean;
      feedback?: string;
    };
    const clamped = Math.max(0, Math.min(total, Number(parsed.marksAwarded) || 0));

    res.json({
      marksAwarded: clamped,
      isCorrect: Boolean(parsed.isCorrect ?? clamped >= total * 0.5),
      feedback: String(parsed.feedback || ""),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Grading service unavailable.";
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
