import type { UserRow } from '../services/auth.ts'

/** API 轨的 hono 环境变量：认证中间件注入当前用户与会话, 错误信封注入请求标识 */
export interface ApiEnv {
  Variables: {
    user: UserRow
    sessionId: string
    requestId: string
  }
}
