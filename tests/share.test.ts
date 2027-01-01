// 공유 미리보기 규칙 검증 (2026-10-04): 페이지 메타 한 벌·이미지 경로·GA 화면 이름. 실행: npm run test:share
import assert from "node:assert/strict";
import { ogImagePath, OG_HEIGHT, OG_WIDTH, SITE_URL, shareMetadata, sharePageOf } from "../lib/share";

assert.match(SITE_URL, /^https:\/\//); // 카카오톡은 절대 https 주소의 이미지만 읽는다
const m = shareMetadata({ title: "이정현 · KBL 선수 기록", description: "설명", path: "/player/1", image: ogImagePath.player("1") });
const og = m.openGraph as { url: string; images: { url: string; width: number; height: number }[]; title: string; locale: string };
assert.equal(og.url, "/player/1");
assert.equal(og.title, "이정현 · KBL 선수 기록");
assert.equal(og.locale, "ko_KR");
assert.deepEqual([og.images[0].url, og.images[0].width, og.images[0].height], ["/og/player/1.png", OG_WIDTH, OG_HEIGHT]);
assert.equal((m.twitter as { card: string }).card, "summary_large_image");
// 이미지를 안 주면 사이트 기본 이미지
assert.equal((shareMetadata({ title: "t", description: "d", path: "/" }).openGraph as typeof og).images[0].url, ogImagePath.default());
assert.equal(ogImagePath.leaders(47), "/og/leaders/47.png");

assert.equal(sharePageOf("/"), "home");
assert.equal(sharePageOf("/player/290381"), "player");
assert.equal(sharePageOf("/season/47/leaders"), "leaders");
assert.equal(sharePageOf("/records/game"), "records");

// 검색 엔진 안내 (2026-10-27): sitemap·robots·소유 확인
import { buildRobots, buildSitemap, PRIVATE_PATHS, verificationMeta } from "../lib/seo";
const map = buildSitemap({ siteUrl: "https://x.app/", playerNos: ["290381", "1"], teamCodes: ["16"], seasonCodes: [49, 47], ongoingSeason: 49, updateSlugs: ["2026-10-27-a"], asOf: "2026-10-26" });
const urls = map.map((e) => e.url);
assert.ok(urls.includes("https://x.app/") && urls.includes("https://x.app/player/290381") && urls.includes("https://x.app/team/16"));
assert.ok(urls.includes("https://x.app/season/47/leaders") && urls.includes("https://x.app/updates/2026-10-27-a"));
assert.equal(new Set(urls).size, urls.length); // 겹치는 주소 없음
assert.ok(urls.every((u) => !PRIVATE_PATHS.some((p) => u.startsWith(`https://x.app${p}`)))); // 개인 화면은 목록에 없음
assert.equal(map.find((e) => e.url.endsWith("/season/49/leaders"))!.changeFrequency, "daily"); // 진행 중 시즌
assert.equal(map.find((e) => e.url.endsWith("/season/47/leaders"))!.changeFrequency, "monthly");
assert.ok(map.find((e) => e.url.endsWith("/season/49/leaders"))!.lastModified instanceof Date);
assert.equal(map.find((e) => e.url.endsWith("/season/47/leaders"))!.lastModified, undefined);
const robots = buildRobots("https://x.app");
assert.equal(robots.sitemap, "https://x.app/sitemap.xml");
assert.ok((robots.rules as { disallow: string[] }[])[0].disallow.includes("/me"));
assert.equal(verificationMeta({ google: "", naver: " " }), undefined);
assert.deepEqual(verificationMeta({ naver: "abc" }), { other: { "naver-site-verification": "abc" } });

// 이미지 저장용 중계 주소 (2026-10-28)
{
  const { proxiedImageUrl, proxySourceUrl } = await import("../lib/images");
  const site = (await import("../data/codes/site.json")).default;
  const o = site.imageProxy.origin;
  assert.equal(proxiedImageUrl(`${o}/files/kbl/players-photo/290239.png`), "/img-proxy/files/kbl/players-photo/290239.png");
  assert.equal(proxiedImageUrl(`${o}/assets/img/ico/logo/ic-sk.svg`), "/img-proxy/assets/img/ico/logo/ic-sk.svg");
  assert.equal(proxiedImageUrl(`${o}/secret/x.png`), null); // 허용 밖 경로
  assert.equal(proxiedImageUrl("https://example.com/files/kbl/players-photo/1.png"), null); // 다른 사이트
  assert.equal(proxiedImageUrl(null), null);
  assert.equal(proxySourceUrl("/files/kbl/players-photo/1.png"), `${o}/files/kbl/players-photo/1.png`);
  assert.equal(proxySourceUrl("/files/kbl/../../etc"), null); // 상위 폴더 이동 막음
  assert.equal(proxySourceUrl("/api/x"), null);
}

console.log("share: 통과");

// ── 검색어에 맞춘 제목·AI 안내 파일 (2027-01-01) ──
{
  const { seasonSearchLabel, playerSeoTitle, buildLlmsTxt } = await import("../lib/seo");
  assert.equal(seasonSearchLabel("2026-2027"), "2026-27");
  assert.equal(seasonSearchLabel("1997"), "1997");
  assert.ok(playerSeoTitle("허훈").startsWith("허훈 기록"));
  const txt = buildLlmsTxt({ siteUrl: "https://example.com/", siteName: "KBL - Stats Reference", seasonCode: 49, seasonLabel: "2026-2027", playerCount: 1338 });
  assert.ok(txt.startsWith("# KBL - Stats Reference\n"));
  assert.ok(txt.includes("https://example.com/season/49/leaders"));
  assert.ok(txt.includes("1,338명"));
  assert.ok(!txt.includes("example.com//"));
  const none = buildLlmsTxt({ siteUrl: "https://example.com", siteName: "x", seasonCode: null, seasonLabel: null, playerCount: 1 });
  assert.ok(!none.includes("이번 시즌 ("));
}

// ── 첫 문장·구조화 데이터 (2027-01-01 검색 노출 2차) ──
{
  const L = await import("../lib/lead");
  const { breadcrumbNode, playerNode } = await import("../lib/seo");
  const rows = [{ rank: 1, name: "서장훈", value: "13,231점" }, { rank: 2, name: "가", value: "10점" }, { rank: 2, name: "나", value: "10점" }];
  assert.equal(L.topThreeLead("KBL 통산 득점", rows), "KBL 통산 득점 1위는 서장훈(13,231점), 2위 가·나(10점)이에요.");
  assert.equal(L.topThreeLead("x", []), null);
  assert.equal(L.leadersLead("2026-27", [{ label: "득점", rows }, { label: "리바운드", rows: [{ rank: 1, name: "다", value: "경기당 12.0개" }] }, { label: "없음", rows: [] }]), "2026-27 KBL 득점 1위는 서장훈(13,231점), 리바운드 1위는 다(경기당 12.0개)예요.");
  assert.equal(L.standingsLead("2026-27", [{ rank: 1, name: "삼성", wins: 2, losses: 1 }]), "2026-27 KBL 팀 순위 1위는 삼성(2승 1패)예요.");
  const g = { home: "KCC", away: "LG", homeScore: 68, awayScore: 103, ended: true };
  assert.equal(L.scheduleLead({ date: "2026-10-03", games: [g] }, null), "10월 3일 (토) 결과: KCC 68-103 LG.");
  assert.equal(L.draftLead(2025, [{ nameKo: "문유현", round: 1, pick: 1 }]), "2025년 KBL 신인 드래프트 1순위는 문유현이에요.");
  const crumb = breadcrumbNode("https://x.app/", [{ name: "홈", path: "/" }, { name: "선수", path: "/players" }]);
  assert.deepEqual((crumb.props.itemListElement as { props: object }[])[1].props, { position: 2, name: "선수", item: "https://x.app/players" });
  const person = playerNode("https://x.app", { id: "1", nameKo: "가", nameEn: "", image: "/og/player/1.png", teamName: null, teamCode: null });
  assert.equal(person.props.memberOf, null); // 은퇴 선수는 소속 팀 없음
}
