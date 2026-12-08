import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 静态资源自托管（docs/architecture.md §2 / §6.8）：启动时 readFileSync 注入静态路由，
 * 运行时零文件 IO；不使用 CDN。
 */

const PUBLIC_DIR = fileURLToPath(new URL('../../public/', import.meta.url))

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}

export interface StaticAsset {
  body: Buffer
  contentType: string
}

/** 路由路径 → 资源。htmx 取自 node_modules（npm 包 `htmx.org`，勿装占位包 `htmx`） */
export function loadStaticAssets(): Map<string, StaticAsset> {
  const assets = new Map<string, StaticAsset>()
  const htmxPath = fileURLToPath(import.meta.resolve('htmx.org/dist/htmx.min.js'))
  assets.set('/assets/htmx.min.js', {
    body: readFileSync(htmxPath),
    contentType: CONTENT_TYPES['.js']!,
  })
  for (const entry of readdirSync(PUBLIC_DIR, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const absolute = join(entry.parentPath, entry.name)
    const urlPath = `/${relative(PUBLIC_DIR, absolute).split(sep).join('/')}`
    const contentType = CONTENT_TYPES[extname(absolute)]
    if (contentType === undefined) continue
    assets.set(urlPath, { body: readFileSync(absolute), contentType })
  }
  return assets
}
