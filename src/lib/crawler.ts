/**
 * Link-preview crawlers fetch links as soon as they're sent or posted. Don't count them as clicks.
 * Instagram's and Facebook's in-app browsers are not matched (their UA has "Instagram" / "FBAN").
 */
const CRAWLER = /facebookexternalhit|meta-externalagent|facebot|whatsapp|twitterbot|slackbot|telegrambot|discordbot|googlebot|bingbot|\bbot\b|crawler|spider|preview/i;

export function isCrawler(request: Request) {
  return CRAWLER.test(request.headers.get("user-agent") ?? "");
}
