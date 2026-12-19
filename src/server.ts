import http from "http";

const PORT = Number(process.env.PORT || 5000);
const API_KEY = process.env.API_KEY || "";
const DEFAULT_THRESHOLD = clamp(
  Number(process.env.CONFIDENCE_THRESHOLD || 0.5),
  0,
  1,
);

const DEFAULT_WORDS = [
  "fuck",
  "fucking",
  "f#ck",
  "f*ck",
  "f_ck",
  "shit",
  "sh*t",
  "s#it",
  "bitch",
  "bi*tch",
  "b*tch",
  "asshole",
  "a$$hole",
  "a#shole",
  "damn",
  "damnit",
  "damn it",
  "d@mn",
  "d##n",
  "god damn",
  "goddamn",
  "goddamnit",
  "goddamned",
  "g#d d@mn",
  "g#d d##n",
  "god d@mn",
  "god d##n",
  "hell",
  "h3ll",
  "crap",
  "cr*p",
  "c*r@p",
  "bullshit",
];

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function parseWords(value: string | undefined): string[] {
  if (!value) return DEFAULT_WORDS;
  return value
    .split(/[\n,]/)
    .map((w) => w.trim())
    .filter(Boolean);
}

function escapeWord(word: string): string {
  let out = "";
  for (const ch of word.toLowerCase()) {
    if (ch === "*" || ch === "#" || ch === "$" || ch === "_") {
      out += "[*#_$]";
    } else if (ch === " ") {
      out += "\\s+";
    } else {
      out += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return out;
}

function buildMatcher(words: string[]): RegExp | null {
  const patterns = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean))).map(escapeWord).filter(Boolean);
  if (patterns.length === 0) return null;
  return new RegExp(`(?<!\\w)(?:${patterns.join("|")})(?!\\w)`, "giu");
}

function detect(text: string, customWords: string[], threshold: number) {
  const matcher = buildMatcher(customWords);
  if (!matcher) {
    return { isProfane: false, confidence: 0, detectedWords: [] as string[], source: "local" };
  }
  const matches = Array.from(text.matchAll(matcher)).map((m) => m[0].toLowerCase());
  const detectedWords = Array.from(new Set(matches));
  const confidence = detectedWords.length === 0 ? 0 : Math.min(1, 0.9 + (detectedWords.length - 1) * 0.05);
  return {
    isProfane: confidence >= threshold,
    confidence,
    detectedWords,
    source: "local",
  };
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const method = (req.method || "GET").toUpperCase();

  if (method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    return sendJson(res, 200, {
      status: "ok",
      service: "jellyfin-profanity-filter-ai",
      endpoints: ["/api/filter", "/api/status", "/health"],
    });
  }

  if (method === "GET" && url.pathname === "/api/status") {
    return sendJson(res, 200, {
      status: "ok",
      defaultThreshold: DEFAULT_THRESHOLD,
      defaultWordsCount: parseWords(process.env.CUSTOM_WORDS).length,
      model: process.env.MODEL || process.env.MODEL_PATH || "local-matcher",
    });
  }

  if (method === "POST" && url.pathname === "/api/filter") {
    const providedKey = req.headers["x-api-key"];
    if (API_KEY && providedKey !== API_KEY) {
      return sendJson(res, 401, { error: "Unauthorized" });
    }
    try {
      const raw = await readBody(req);
      const data = raw ? JSON.parse(raw) : {};
      const text = String(data.text || "");
      const threshold = clamp(Number(data.confidenceThreshold ?? DEFAULT_THRESHOLD), 0, 1);
      const words = Array.isArray(data.words) && data.words.length > 0
        ? data.words.map((w: unknown) => String(w))
        : parseWords(process.env.CUSTOM_WORDS);
      return sendJson(res, 200, detect(text, words, threshold));
    } catch (error) {
      return sendJson(res, 400, {
        error: "Invalid request body",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`jellyfin-profanity-filter-ai listening on 0.0.0.0:${PORT}`);
});
