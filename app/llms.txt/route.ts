// /llms.txt — AI 검색이 읽는 사이트 안내 (2027-01-01, 내용은 lib/seo buildLlmsTxt). 빌드 때 한 번 만드는 정적 파일
import { buildLlmsTxt } from "@/lib/seo";
import { SITE_NAME, SITE_URL } from "@/lib/share";
import { listSeasonsWithPlayers, loadPlayersIndex } from "@/lib/data";

export const dynamic = "force-static";

export function GET(): Response {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons.reduce<(typeof seasons)[number] | null>((a, s) => (!a || s.seasonCode > a.seasonCode ? s : a), null);
  const body = buildLlmsTxt({
    siteUrl: SITE_URL,
    siteName: SITE_NAME,
    seasonCode: latest?.seasonCode ?? null,
    seasonLabel: latest?.seasonLabel ?? null,
    playerCount: loadPlayersIndex().length,
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
