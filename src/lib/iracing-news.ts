import { isSafeHttpUrl } from "@/validators/post";

const IRACING_FEED_URL = "https://www.iracing.com/feed/";
const MAX_NEWS_ITEMS = 12;
const FETCH_TIMEOUT_MS = 4000;
const SUMMARY_MAX_LENGTH = 240;

export type IracingNewsItem = {
  title: string;
  link: string;
  publishedAt: string | null;
  summary: string;
};

function unwrapCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#039;/gi, "'");
}

function toPlainText(raw: string, maxLength?: number): string {
  const withoutCdata = unwrapCdata(raw);
  const withoutTags = withoutCdata.replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(withoutTags)
    .replace(/\s+/g, " ")
    .trim();

  if (!maxLength || decoded.length <= maxLength) {
    return decoded;
  }

  return `${decoded.slice(0, maxLength - 1).trimEnd()}…`;
}

function extractTagContent(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i");
  const match = regex.exec(block);
  return match ? match[1] : "";
}

function formatRssDate(rawDate: string): string | null {
  const trimmed = toPlainText(rawDate);
  if (!trimmed) {
    return null;
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return null;
  }

  return new Date(parsed).toISOString();
}

export function parseIracingRss(xml: string): IracingNewsItem[] {
  const items: IracingNewsItem[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;

  for (const match of xml.matchAll(itemRegex)) {
    if (items.length >= MAX_NEWS_ITEMS) {
      break;
    }

    const block = match[1];
    const title = toPlainText(extractTagContent(block, "title"));
    const rawLink = unwrapCdata(extractTagContent(block, "link"));
    const rawDescription =
      extractTagContent(block, "description") ||
      extractTagContent(block, "content:encoded");
    const summary = toPlainText(rawDescription, SUMMARY_MAX_LENGTH);
    const publishedAt = formatRssDate(extractTagContent(block, "pubDate"));

    if (!title || !isSafeHttpUrl(rawLink)) {
      continue;
    }

    items.push({
      title,
      link: rawLink,
      publishedAt,
      summary,
    });
  }

  return items;
}

export async function getIracingNews(): Promise<IracingNewsItem[]> {
  try {
    const response = await fetch(IRACING_FEED_URL, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
      },
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return [];
    }

    const xml = await response.text();
    return parseIracingRss(xml);
  } catch {
    return [];
  }
}
