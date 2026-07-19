import { XMLParser } from "fast-xml-parser";
import https from "node:https";

export type NewsItem = {
  sourceType: "newsdata" | "antara-rss" | "gdelt";
  sourceName: string;
  sourceUrl: string;
  title: string;
  description: string;
  publishedAt: string;
};

export type SourceScanResult = {
  source: NewsItem["sourceType"];
  fetched: number;
  items: NewsItem[];
  error?: string;
};

function withDeadline(source: NewsItem["sourceType"], task: Promise<SourceScanResult>, timeoutMs = 7_000) {
  return Promise.race<SourceScanResult>([
    task,
    new Promise((resolve) => {
      setTimeout(() => resolve({ source, fetched: 0, items: [], error: "Sumber melewati batas waktu" }), timeoutMs);
    })
  ]);
}

const incidentTerms = [
  "copet",
  "pencopetan",
  "pelecehan",
  "penjambretan",
  "jambret",
  "kekerasan",
  "keributan",
  "perkelahian",
  "penipuan",
  "pencurian",
  "kehilangan",
  "menguntit",
  "ancaman"
];

const transitTerms = [
  "krl",
  "commuter line",
  "transjakarta",
  "stasiun",
  "halte",
  "terminal",
  "mrt",
  "lrt",
  "kereta",
  "bus"
];

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function cleanText(value: unknown) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isoDate(value: unknown) {
  const parsed = new Date(String(value || ""));
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function isRelevant(item: NewsItem) {
  const text = `${item.title} ${item.description}`.toLowerCase();
  return incidentTerms.some((term) => text.includes(term)) && transitTerms.some((term) => text.includes(term));
}

function requestText(url: string, timeoutMs = 8_000, redirects = 0): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: { "User-Agent": "SIAGA-Jakarta-Safety-Network/0.1" },
        rejectUnauthorized: process.env.NEWS_TLS_REJECT_UNAUTHORIZED !== "false",
        timeout: timeoutMs
      },
      (response) => {
        if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
          response.resume();
          if (redirects >= 3) {
            reject(new Error("Terlalu banyak redirect"));
            return;
          }
          const nextUrl = new URL(response.headers.location, url).toString();
          requestText(nextUrl, timeoutMs, redirects + 1).then(resolve, reject);
          return;
        }
        if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
          response.resume();
          reject(new Error(`HTTP ${response.statusCode || 500}`));
          return;
        }

        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      }
    );
    request.on("timeout", () => request.destroy(new Error("Request timeout")));
    request.on("error", reject);
  });
}

async function fetchJson(url: string, timeoutMs = 12_000) {
  return JSON.parse(await requestText(url, timeoutMs));
}

async function scanNewsData(): Promise<SourceScanResult> {
  const source = "newsdata" as const;
  const apiKey = process.env.NEWSDATA_API_KEY;
  if (!apiKey) return { source, fetched: 0, items: [], error: "API key belum dikonfigurasi" };

  try {
    const query = "Jakarta AND (KRL OR TransJakarta OR stasiun OR halte OR MRT OR LRT)";
    const url = new URL("https://newsdata.io/api/1/latest");
    url.searchParams.set("apikey", apiKey);
    url.searchParams.set("country", "id");
    url.searchParams.set("language", "id");
    url.searchParams.set("q", query);

    const payload = (await fetchJson(url.toString())) as {
      results?: Array<Record<string, unknown>>;
      message?: string;
    };
    const raw = payload.results || [];
    const items = raw
      .map((article): NewsItem => ({
        sourceType: source,
        sourceName: cleanText(article.source_name || article.source_id || "NewsData.io"),
        sourceUrl: String(article.link || ""),
        title: cleanText(article.title),
        description: cleanText(article.description || article.content),
        publishedAt: isoDate(article.pubDate)
      }))
      .filter((item) => item.sourceUrl && item.title && isRelevant(item));
    return { source, fetched: raw.length, items };
  } catch (error) {
    return { source, fetched: 0, items: [], error: error instanceof Error ? error.message : "Scan gagal" };
  }
}

async function scanAntara(): Promise<SourceScanResult> {
  const source = "antara-rss" as const;
  const feeds = [
    "https://www.antaranews.com/rss/terkini.xml",
    "https://www.antaranews.com/rss/metro.xml"
  ];

  try {
    const parser = new XMLParser({ ignoreAttributes: false, processEntities: true });
    const responses = await Promise.all(
      feeds.map(async (url) => {
        return requestText(url);
      })
    );

    const rawItems = responses.flatMap((xml) => {
      const parsed = parser.parse(xml) as { rss?: { channel?: { item?: unknown | unknown[] } } };
      return asArray(parsed.rss?.channel?.item) as Array<Record<string, unknown>>;
    });
    const unique = new Map<string, NewsItem>();
    rawItems.forEach((article) => {
      const item: NewsItem = {
        sourceType: source,
        sourceName: "ANTARA News",
        sourceUrl: String(article.link || article.guid || ""),
        title: cleanText(article.title),
        description: cleanText(article.description),
        publishedAt: isoDate(article.pubDate)
      };
      if (item.sourceUrl && item.title && isRelevant(item)) unique.set(item.sourceUrl, item);
    });
    return { source, fetched: rawItems.length, items: [...unique.values()] };
  } catch (error) {
    return { source, fetched: 0, items: [], error: error instanceof Error ? error.message : "Scan gagal" };
  }
}

async function scanGdelt(): Promise<SourceScanResult> {
  const source = "gdelt" as const;
  try {
    const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
    url.searchParams.set("query", "Jakarta (stasiun OR KRL OR TransJakarta OR halte OR MRT OR LRT)");
    url.searchParams.set("mode", "artlist");
    url.searchParams.set("format", "json");
    url.searchParams.set("maxrecords", "50");
    url.searchParams.set("timespan", "7d");

    const payload = (await fetchJson(url.toString(), 8_000)) as {
      articles?: Array<Record<string, unknown>>;
    };
    const raw = payload.articles || [];
    const items = raw
      .map((article): NewsItem => ({
        sourceType: source,
        sourceName: cleanText(article.domain || "GDELT"),
        sourceUrl: String(article.url || ""),
        title: cleanText(article.title),
        description: cleanText(article.socialimage ? "Artikel terpantau melalui GDELT." : ""),
        publishedAt: isoDate(article.seendate)
      }))
      .filter((item) => item.sourceUrl && item.title && isRelevant(item));
    return { source, fetched: raw.length, items };
  } catch (error) {
    return { source, fetched: 0, items: [], error: error instanceof Error ? error.message : "Scan gagal" };
  }
}

export async function scanPublicNews() {
  const sources = await Promise.all([
    withDeadline("newsdata", scanNewsData()),
    withDeadline("antara-rss", scanAntara()),
    withDeadline("gdelt", scanGdelt())
  ]);
  const unique = new Map<string, NewsItem>();
  sources.flatMap((result) => result.items).forEach((item) => unique.set(item.sourceUrl, item));
  return { sources, items: [...unique.values()] };
}
