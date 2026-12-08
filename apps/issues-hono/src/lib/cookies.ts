/** 会话 cookie 横切件（docs/architecture.md §5）：双轨共用同一 cookie 名与属性 */
export const SESSION_COOKIE = 'issues_session'

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60

/** httpOnly + SameSite=Lax, 生产叠加 Secure */
export function sessionCookieOptions(secure: boolean) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: SESSION_TTL_SECONDS,
    ...(secure ? { secure: true } : {}),
  } as const
}
