import { Hono } from 'hono'

/** htmx 服务端渲染子应用：layout / pages / fragments（docs/architecture.md §3–§4） */
export const uiApp = new Hono()
