"use client";
// 내 계정 화면 (/me, 2026-10-04): 로그인 전 = 구글·네이버 버튼, 로그인 뒤 = 닉네임·응원팀 정하기·로그인 연결·즐겨찾기·로그아웃·탈퇴(+ 관리자면 관리자 화면).
// 2026-12-08 2차 "내 계정 첫 화면 정리": 맨 위 카드 = 닉네임 배지 + 응원팀 로고 + "바꾸기"(누르면 같은 카드 안에 닉네임·응원팀 칸, 닉네임 없으면 처음부터 펼침,
//   GA filter_change screen=me filter=profile open/close) → 즐겨찾기 → 54-0 → 로그인 연결 → 로그아웃·회원 목록(관리자)·탈퇴. 숫자 세 칸 요약은 삭제.
// 2026-12-08 사용자 "즐겨찾기 목록을 내 계정에서 찾기 힘들다" → 순서: 요약(닉네임 배지·로그인 회사) → 즐겨찾기 목록(FavoritesView, 별 해제) → 54-0 내 기록
//   → 닉네임·응원팀 → 로그인 연결 → 관리자 → 로그아웃·탈퇴. 닉네임을 아직 안 정했으면 닉네임·응원팀 칸이 요약 바로 아래. 로그인 전·로그인 꺼진 빌드도 이 브라우저 즐겨찾기를 보여 준다.
// GA4: login_success{provider}(돌아온 직후) · profile_save{team_code} · favorites_sync{count} · logout · account_delete · login_error{reason}
//      account_link_start{provider} · account_link{provider, result}(돌아온 직후) · account_unlink{provider}
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  canUnlink, enabledLoginProviders, linkResultMessage, MAX_TEAMS, NICKNAME_MAX, NICKNAME_MIN, parseLoginProviders, PROVIDER_LABELS, validateNickname,
  type LoginProvider, type MemberView,
} from "@/lib/account";
import type { TeamColor } from "@/lib/types";
import { clearSuggestion, deleteAccount, fetchMe, forgetAccount, saveProfile, startLink, syncFavorites, unlinkProvider } from "./account-client";
import LoginButtons from "./LoginButtons";
import GameHistoryCard from "./GameHistoryCard";
import FavoritesView from "./FavoritesView";
import MemberBadge from "./MemberBadge";
import Skeleton from "./Skeleton";
import TeamLogo from "./TeamLogo";
import { trackEvent, trackFilters } from "./track";

export interface AccountTeam {
  teamCode: string;
  name: string;
  logoUrl: string | null;
  color: TeamColor;
}

type State = { kind: "loading" } | { kind: "signed_out" } | { kind: "error" } | { kind: "signed_in"; member: MemberView; suggested: string | null };

/** next-auth 가 /me?error=… 로 돌려보낸 이유 → 안내 문구 */
function loginErrorText(code: string): string {
  if (code === "AccessDenied" || code === "OAuthCallback") return "로그인을 마치지 못했어요. 동의 화면에서 취소했거나 시간이 지났을 수 있어요. 다시 해 주세요.";
  return "로그인 중 문제가 생겼어요. 잠시 뒤 다시 해 주세요.";
}

function Card({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`surface-card scroll-mt-20 rounded-container p-4 ${className}`}>
      {children}
    </section>
  );
}

export default function AccountView({ teams }: { teams: AccountTeam[] }) {
  const providers = enabledLoginProviders();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (providers.length === 0) return;
    const q = new URLSearchParams(window.location.search);
    const justLinked = parseLoginProviders(q.get("link"))[0] ?? null;
    const justLoggedIn = q.get("login") ?? justLinked;
    const error = q.get("error");
    if (error) {
      setNotice(loginErrorText(error));
      trackEvent("login_error", { reason: error.slice(0, 40) });
    }
    if (q.get("deleted")) setNotice("탈퇴했어요. 계정 정보는 바로 지웠습니다.");
    if (justLoggedIn || error || q.get("deleted")) window.history.replaceState(null, "", "/me");
    void fetchMe(true).then(async (r) => {
      if (r.status === "signed_in") {
        if (r.linkResult) {
          setNotice(linkResultMessage(r.linkResult, justLinked));
          trackEvent("account_link", { provider: justLinked ?? "unknown", result: r.linkResult });
          void clearSuggestion(); // 결과 표시는 한 번만 (로그인 쿠키에서 지움)
        } else if (justLoggedIn && !justLinked) trackEvent("login_success", { provider: justLoggedIn.slice(0, 10) });
        const count = await syncFavorites(r.member, !!justLoggedIn);
        if (justLoggedIn) trackEvent("favorites_sync", { count });
        const again = await fetchMe();
        setState({ kind: "signed_in", member: again.status === "signed_in" ? again.member : r.member, suggested: r.suggestedNickname ?? null });
      } else setState({ kind: r.status });
    });
    // providers 는 빌드 때 정해진 값이라 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (providers.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <h2 className="text-h2 font-bold">로그인 준비 중</h2>
          <p className="mt-2 text-body text-ink-2">구글·네이버 로그인을 준비하고 있어요. 지금은 즐겨찾기가 이 브라우저에만 저장됩니다.</p>
        </Card>
        <FavoritesSection />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notice && <p role="status" className="surface-card rounded-container px-4 py-3 text-body text-ink">{notice}</p>}
      {state.kind === "loading" && <Skeleton className="h-48 w-full rounded-container" />}
      {state.kind === "error" && (
        <Card>
          <p className="text-body text-ink-2">계정 정보를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
        </Card>
      )}
      {state.kind === "signed_out" && (
        <>
          <SignedOut providers={providers} />
          <FavoritesSection />
        </>
      )}
      {state.kind === "signed_in" && (
        <SignedIn member={state.member} suggested={state.suggested} teams={teams} onChange={(member) => setState({ kind: "signed_in", member, suggested: null })} />
      )}
    </div>
  );
}

/** 즐겨찾기 목록 (이 브라우저 + 로그인하면 계정) — 내 소식 화면과 같은 목록 */
function FavoritesSection() {
  return (
    <section aria-labelledby="me-favorites" className="pt-2 [&_h2]:scroll-mt-20">
      <FavoritesView screen="me" titleId="me-favorites" />
    </section>
  );
}

function SignedOut({ providers }: { providers: LoginProvider[] }) {
  return (
    <Card>
      <h2 className="text-h2 font-bold">로그인</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-body text-ink-2">
        <li>닉네임과 응원팀을 정하면 이름 옆에 팀 색 배지가 붙어요.</li>
        <li>즐겨찾기한 선수가 폰·PC 어디서 로그인해도 같이 보여요.</li>
      </ul>
      <div className="mt-4">
        <LoginButtons providers={providers} />
      </div>
      <p className="mt-3 text-sub text-ink-3">
        로그인 회사가 주는 고유 번호만 저장하고 이메일·이름·사진은 받지 않아요.{providers.includes("naver") ? " 네이버 별명은 처음 닉네임 칸에 미리 채우는 데만 써요." : ""}{" "}
        <Link href="/privacy" className="hit-y focus-ring rounded-md underline underline-offset-2">
          개인정보 처리 안내
        </Link>
      </p>
    </Card>
  );
}

function SignedIn({ member, suggested, teams, onChange }: { member: MemberView; suggested: string | null; teams: AccountTeam[]; onChange: (m: MemberView) => void }) {
  // 닉네임을 아직 안 정했으면 네이버 별명을 칸에 미리 채운다 (저장을 눌러야 저장)
  const fromNaver = !member.nickname && !!suggested;
  const [nickname, setNickname] = useState(member.nickname ?? suggested ?? "");
  const [teamCodes, setTeamCodes] = useState<string[]>(member.teamCodes);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 닉네임·응원팀 고치는 칸 — 닉네임을 아직 안 정했으면 처음부터 펼침 (2026-12-08 첫 화면 정리)
  const [editing, setEditing] = useState(!member.nickname);
  const first = useMemo(() => teams.find((t) => t.teamCode === teamCodes[0]) ?? null, [teams, teamCodes]);
  const check = validateNickname(nickname);
  // 오류는 칸을 떠나거나 저장을 누른 뒤에만 보이고, 맞게 고치면 바로 사라진다 (쓰는 중에는 재촉하지 않는다)
  const [checked, setChecked] = useState(false);
  const nicknameError = checked && !check.ok ? check.error : null;
  const nicknameRef = useRef<HTMLInputElement>(null);
  const changed = nickname.trim() !== (member.nickname ?? "") || teamCodes.join(",") !== member.teamCodes.join(",");
  const toggleTeam = (code: string) => setTeamCodes((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code].slice(0, MAX_TEAMS)));

  async function save() {
    if (!check.ok) {
      setMessage(null);
      setChecked(true);
      nicknameRef.current?.focus();
      return;
    }
    setSaving(true);
    setMessage(null);
    const r = await saveProfile({ nickname: check.value, teamCodes });
    setSaving(false);
    if (!r.ok) return setMessage({ ok: false, text: r.message });
    trackEvent("profile_save", { team_code: teamCodes[0] ?? "none", team_count: teamCodes.length });
    if (fromNaver) void clearSuggestion();
    onChange(r.member);
    setMessage({ ok: true, text: "저장했어요." });
    setEditing(false);
  }

  async function logout() {
    trackEvent("logout");
    forgetAccount();
    await signOut({ callbackUrl: "/me" });
  }

  async function remove() {
    const ok = await deleteAccount();
    if (!ok) return setMessage({ ok: false, text: "탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요." });
    trackEvent("account_delete");
    await signOut({ callbackUrl: "/me?deleted=1" });
  }

  const myTeams = member.teamCodes.flatMap((c) => teams.filter((t) => t.teamCode === c));
  const toggleEditing = () => {
    trackFilters("me", { profile: editing ? "close" : "open" });
    setEditing((v) => !v);
  };
  const profileForm = (
    <div id="me-profile-form" className="mt-4 border-t border-line pt-4">
      <label className="block text-sub font-semibold text-ink-2" htmlFor="nickname">
        닉네임 <span className="font-normal text-ink-3">({NICKNAME_MIN}~{NICKNAME_MAX}자, 한글·영문·숫자·_)</span>
      </label>
      <input
        ref={nicknameRef}
        id="nickname"
        value={nickname}
        onChange={(e) => {
          setNickname(e.target.value);
          if (validateNickname(e.target.value).ok) setChecked(false);
        }}
        onBlur={() => nickname !== "" && setChecked(true)}
        maxLength={NICKNAME_MAX + 4}
        autoComplete="off"
        className="focus-ring mt-1 h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink"
        aria-invalid={nicknameError !== null}
        aria-describedby="nickname-help"
      />
      <p id="nickname-help" aria-live="polite" className={`mt-1 min-h-5 text-sub ${nicknameError ? "font-semibold text-hot-ink" : "text-ink-3"}`}>
        {nicknameError ? nicknameError : fromNaver && nickname === suggested ? "네이버 별명을 미리 넣어 두었어요. 바꿔서 저장해도 돼요." : ""}
      </p>

      <p className="mt-3 text-sub font-semibold text-ink-2">
        응원팀 <span className="font-normal text-ink-3">(여러 팀 고를 수 있어요)</span>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <button
          type="button"
          aria-pressed={teamCodes.length === 0}
          onClick={() => setTeamCodes([])}
          className={`focus-ring flex h-11 min-w-0 cursor-pointer items-center gap-2 rounded-control border px-3 text-sub font-semibold transition-colors duration-200 ${
            teamCodes.length === 0 ? "border-ink bg-surface-2 text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2"
          }`}
        >
          응원팀 없음
        </button>
        {teams.map((t) => {
          const at = teamCodes.indexOf(t.teamCode);
          const on = at >= 0;
          return (
            <button
              key={t.teamCode}
              type="button"
              aria-pressed={on}
              onClick={() => toggleTeam(t.teamCode)}
              className={`focus-ring flex h-11 min-w-0 cursor-pointer items-center gap-2 rounded-control border px-2 text-sub font-semibold transition-colors duration-200 ${
                on ? "border-ink bg-surface-2 text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2"
              }`}
            >
              <TeamLogo logoUrl={t.logoUrl} shortName={t.name} color={t.color} size={24} />
              <span className="min-w-0 flex-1 truncate text-left">{t.name}</span>
              {on && <span className="shrink-0 text-caption text-ink-3 tabular">{at + 1}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sub text-ink-3">
        {first ? `첫 번째로 고른 ${first.name} 색이 닉네임 옆에 붙어요. 다시 누르면 해제.` : "응원팀 없이도 쓸 수 있어요."}
      </p>

      <button
        type="button"
        onClick={save}
        disabled={saving || !changed}
        className="focus-ring mt-4 h-11 w-full cursor-pointer rounded-control bg-ink text-body font-bold text-bg transition-colors duration-200 disabled:cursor-default disabled:bg-surface-2 disabled:text-ink-3"
      >
        {saving ? "저장 중…" : "저장"}
      </button>
      {message && (
        <p role="status" className={`mt-2 text-sub ${message.ok ? "text-ink-2" : "font-semibold text-ink"}`}>
          {message.text}
        </p>
      )}
    </div>
  );

  return (
    <>
      <Card id="me-profile">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sub text-ink-3">{member.provider ? `${PROVIDER_LABELS[member.provider]} 계정으로 로그인됨` : "로그인됨"}</p>
            <div className="mt-1 text-h2">
              {member.nickname ? <MemberBadge nickname={member.nickname} teamColor={teams.find((t) => t.teamCode === member.teamCode)?.color} /> : <span className="font-bold">닉네임을 정해 주세요</span>}
            </div>
            {myTeams.length > 0 && (
              <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="응원팀">
                {myTeams.map((t) => (
                  <li key={t.teamCode} className="flex items-center gap-1.5 text-sub font-semibold text-ink-2">
                    <TeamLogo logoUrl={t.logoUrl} shortName={t.name} color={t.color} size={20} />
                    {t.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {member.nickname && (
            <button
              type="button"
              aria-expanded={editing}
              aria-controls="me-profile-form"
              onClick={toggleEditing}
              className="focus-ring h-10 shrink-0 cursor-pointer rounded-control border border-line bg-surface px-3 text-sub font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
            >
              {editing ? "닫기" : "바꾸기"}
            </button>
          )}
        </div>
        {editing && profileForm}
        {!editing && message?.ok && (
          <p role="status" className="mt-2 text-sub text-ink-2">
            {message.text}
          </p>
        )}
      </Card>

      <FavoritesSection />

      <GameHistoryCard />

      <LinkCard member={member} onChange={onChange} />

      <Card>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={logout}
            className="focus-ring h-11 cursor-pointer rounded-control border border-line bg-surface px-4 text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
          >
            로그아웃
          </button>
          {member.isAdmin && (
            <Link
              href="/admin"
              className="focus-ring inline-flex h-11 items-center rounded-control border border-line bg-surface px-4 text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
            >
              회원 목록
            </Link>
          )}
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="focus-ring h-11 cursor-pointer rounded-control px-4 text-body font-semibold text-ink-3 transition-colors duration-200 hover:text-ink"
            >
              회원 탈퇴
            </button>
          ) : (
            <div className="w-full rounded-card border border-line p-3">
              <p className="text-body text-ink">탈퇴하면 닉네임·응원팀·계정의 즐겨찾기·54-0 기록이 바로 지워지고 되돌릴 수 없어요. 이 브라우저의 즐겨찾기는 남아요.</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={remove}
                  className="focus-ring h-11 cursor-pointer rounded-control bg-ink px-4 text-body font-bold text-bg transition-colors duration-200"
                >
                  탈퇴하기
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="focus-ring h-11 cursor-pointer rounded-control border border-line bg-surface px-4 text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}

/** 로그인 연결: 구글·네이버를 한 계정으로. 연결 = 그 회사 로그인을 한 번 거친다, 이미 따로 가입했으면 합친다 */
function LinkCard({ member, onChange }: { member: MemberView; onChange: (m: MemberView) => void }) {
  const providers = enabledLoginProviders();
  const [confirm, setConfirm] = useState<LoginProvider | null>(null);
  const [busy, setBusy] = useState<LoginProvider | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  if (providers.length < 2) return null;

  async function link(p: LoginProvider) {
    setBusy(p);
    setMessage(null);
    trackEvent("account_link_start", { provider: p });
    if (!(await startLink(p))) {
      setBusy(null);
      setMessage("연결을 시작하지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  }

  async function unlink(p: LoginProvider) {
    setBusy(p);
    setMessage(null);
    const m = await unlinkProvider(p);
    setBusy(null);
    if (!m) return setMessage("연결을 해제하지 못했어요. 잠시 뒤 다시 해 주세요.");
    trackEvent("account_unlink", { provider: p });
    onChange(m);
    setMessage(`${PROVIDER_LABELS[p]} 연결을 해제했어요.`);
  }

  return (
    <Card>
      <h2 className="text-body font-bold">로그인 연결</h2>
      <p className="mt-1 text-sub text-ink-3">구글·네이버를 연결하면 어느 쪽으로 로그인해도 같은 계정이에요.</p>
      <ul className="mt-3 divide-y divide-line">
        {providers.map((p) => {
          const linked = member.logins.includes(p);
          const current = member.provider === p;
          return (
            <li key={p} className="py-2">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-body font-semibold text-ink">{PROVIDER_LABELS[p]}</p>
                  <p className="text-sub text-ink-3">{linked ? (current ? "연결됨 · 지금 이걸로 로그인" : "연결됨") : "연결 안 됨"}</p>
                </div>
                {!linked && (
                  <button
                    type="button"
                    onClick={() => setConfirm(confirm === p ? null : p)}
                    disabled={busy !== null}
                    aria-expanded={confirm === p}
                    className="focus-ring h-10 shrink-0 cursor-pointer rounded-control border border-line bg-surface px-3 text-sub font-semibold text-ink transition-colors duration-200 hover:bg-surface-2 disabled:cursor-wait"
                  >
                    연결하기
                  </button>
                )}
                {linked && canUnlink(member.logins, member.provider, p) && (
                  <button
                    type="button"
                    onClick={() => unlink(p)}
                    disabled={busy !== null}
                    className="focus-ring h-10 shrink-0 cursor-pointer rounded-control px-3 text-sub font-semibold text-ink-3 transition-colors duration-200 hover:text-ink disabled:cursor-wait"
                  >
                    {busy === p ? "해제 중…" : "연결 해제"}
                  </button>
                )}
              </div>
              {confirm === p && !linked && (
                <div className="mt-2 rounded-card border border-line p-3">
                  <p className="text-sub text-ink-2">
                    {PROVIDER_LABELS[p]} 로그인 화면으로 이동해요. 그 {PROVIDER_LABELS[p]} 계정으로 이미 따로 가입했다면 두 계정을 이 계정으로 합쳐요. 즐겨찾기는 합치고, 닉네임·응원팀은 이 계정 것을 남겨요(비어 있으면 그쪽 것).
                  </p>
                  <button
                    type="button"
                    onClick={() => link(p)}
                    disabled={busy !== null}
                    className="focus-ring mt-2 h-10 cursor-pointer rounded-control bg-ink px-4 text-sub font-bold text-bg transition-colors duration-200 disabled:cursor-wait"
                  >
                    {busy === p ? `${PROVIDER_LABELS[p]}로 이동 중…` : `${PROVIDER_LABELS[p]}로 계속`}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {member.logins.length > 1 && <p className="mt-2 text-sub text-ink-3">지금 로그인한 수단은 해제할 수 없어요. 다른 수단으로 로그인한 뒤 해제해 주세요.</p>}
      {message && (
        <p role="status" className="mt-2 text-sub text-ink">
          {message}
        </p>
      )}
    </Card>
  );
}
