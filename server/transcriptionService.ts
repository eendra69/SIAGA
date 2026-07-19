import https from "node:https";

function multipartField(boundary: string, name: string, value: string) {
  return Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
    "utf8"
  );
}

export async function transcribeWithWhisper(file: Express.Multer.File) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY belum dikonfigurasi di backend.");

  const boundary = `siaga-${crypto.randomUUID()}`;
  const extension = file.mimetype.includes("ogg") ? "ogg" : file.mimetype.includes("wav") ? "wav" : "webm";
  const body = Buffer.concat([
    multipartField(boundary, "model", "whisper-1"),
    multipartField(boundary, "language", "id"),
    multipartField(boundary, "response_format", "json"),
    multipartField(
      boundary,
      "prompt",
      "Laporan insiden keamanan komuter Jakarta. Pertahankan nama stasiun, halte, koridor, dan moda transportasi dengan tepat."
    ),
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="siaga-recording.${extension}"\r\nContent-Type: ${file.mimetype}\r\n\r\n`,
      "utf8"
    ),
    file.buffer,
    Buffer.from(`\r\n--${boundary}--\r\n`, "utf8")
  ]);

  const payload = await new Promise<{ text?: string }>((resolve, reject) => {
    const request = https.request(
      "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
          "Content-Length": body.length,
          "User-Agent": "SIAGA-Jakarta-Safety-Network/0.1"
        },
        rejectUnauthorized: process.env.NEWS_TLS_REJECT_UNAUTHORIZED !== "false",
        timeout: 60_000
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed: { text?: string; error?: { message?: string } } = {};
          try {
            parsed = JSON.parse(text) as typeof parsed;
          } catch {
            reject(new Error("OpenAI mengembalikan respons yang tidak valid."));
            return;
          }
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(parsed.error?.message || `OpenAI HTTP ${response.statusCode || 500}`));
            return;
          }
          resolve(parsed);
        });
      }
    );
    request.on("timeout", () => request.destroy(new Error("Transkripsi Whisper timeout.")));
    request.on("error", reject);
    request.write(body);
    request.end();
  });

  const text = payload.text?.trim();
  if (!text) throw new Error("Whisper tidak mendeteksi ucapan pada rekaman.");
  return text;
}
