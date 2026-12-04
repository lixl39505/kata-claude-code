// ⚠️ PROTOTYPE — throwaway (wayfinder ticket 06: htmx 交互模式验证). Do not reuse.
// Question: 零构建（hono/html tagged templates + 原生 CSS + htmx 自托管）下列表筛选 /
// 排序 / 分页 / 批量操作 / 视图切换 / 评论锚点的交互模式怎么组织才对。
// Run: node main.ts  →  http://localhost:5175
import { Hono } from 'hono';
import { html } from 'hono/html';
import { serve } from '@hono/node-server';
import { readFileSync } from 'node:fs';

type State = 'OPEN' | 'CLOSED';
type Pri = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
interface Comment { id: number; author: string; text: string }
interface Issue {
  id: number; title: string; state: State; pri: Pri;
  assignee: string | null; project: string; body: string; comments: Comment[];
}

// ---- in-memory "db" (no persistence — the prototype checks interaction, not storage)
let nextCommentId = 100;
const issues: Issue[] = [
  { id: 1, title: '实现登录页', state: 'CLOSED', pri: 'HIGH', assignee: 'alice', project: 'web', body: '支持 email + 密码登录。', comments: [{ id: 5, author: 'alice', text: '已完成并自测。' }] },
  { id: 2, title: 'issue 列表筛选', state: 'OPEN', pri: 'URGENT', assignee: 'alice', project: 'web', body: '按 state / assignee / priority 组合筛选。', comments: [{ id: 6, author: 'bob', text: '@alice 排序那栏也要支持业务权重。' }, { id: 7, author: 'alice', text: '收到，priority 用服务端排序。' }, { id: 8, author: 'carol', text: '@alice 记得空态文案。' }] },
  { id: 3, title: '批量关闭接口', state: 'OPEN', pri: 'MEDIUM', assignee: null, project: 'web', body: 'POST /issues/batch。', comments: [] },
  { id: 4, title: '数据库迁移脚本', state: 'OPEN', pri: 'HIGH', assignee: 'bob', project: 'core', body: 'drizzle-kit generate。', comments: [] },
  { id: 5, title: '通知锚点跳转', state: 'OPEN', pri: 'LOW', assignee: 'carol', project: 'web', body: '通知点击跳到对应评论。', comments: [] },
  { id: 6, title: '审计日志表', state: 'CLOSED', pri: 'MEDIUM', assignee: 'bob', project: 'core', body: '记录关键行为。', comments: [] },
  { id: 7, title: '项目归档保护', state: 'OPEN', pri: 'LOW', assignee: null, project: 'core', body: '归档前校验。', comments: [] },
  { id: 8, title: '保存视图', state: 'OPEN', pri: 'MEDIUM', assignee: 'alice', project: 'web', body: '命名保存当前筛选。', comments: [] },
];
const PRI_W: Record<Pri, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

// ---- fragments
const pill = (s: State) => html`<span class="pill ${s === 'OPEN' ? 'open' : 'closed'}">${s}</span>`;

const row = (i: Issue) => html`
  <tr>
    <td><input type="checkbox" name="ids" value="${i.id}"></td>
    <td><a href="/issues/${i.id}">#${i.id}</a></td>
    <td><a href="/issues/${i.id}">${i.title}</a></td>
    <td>${pill(i.state)}</td>
    <td><span class="pri pri-${i.pri}">${i.pri}</span></td>
    <td>${i.assignee ?? '—'}</td>
    <td>${i.project}</td>
    <td>${i.comments.length}</td>
  </tr>`;

function sortIssues(list: Issue[], sort: string | null, order: string | null) {
  const dir = order === 'desc' ? -1 : 1;
  const by = sort ?? 'number';
  return [...list].sort((a, b) => {
    if (by === 'priority') return (PRI_W[a.pri] - PRI_W[b.pri]) * dir;
    if (by === 'state') return a.state.localeCompare(b.state) * dir;
    return (a.id - b.id) * dir;
  });
}

// THE single swap region: filters / sort / views / pagination / batch all return this.
const region = (q: URLSearchParams) => {
  const view = q.get('view');
  let list = [...issues];
  if (view === 'mine') list = list.filter((i) => i.assignee === 'alice');
  if (view === 'open') list = list.filter((i) => i.state === 'OPEN');
  if (view === 'closed') list = list.filter((i) => i.state === 'CLOSED');
  const st = q.get('state'); if (st) list = list.filter((i) => i.state === st);
  const as = q.get('assignee'); if (as === 'none') list = list.filter((i) => !i.assignee); else if (as) list = list.filter((i) => i.assignee === as);
  const pr = q.get('priority'); if (pr) list = list.filter((i) => i.pri === pr);
  const pj = q.get('project'); if (pj) list = list.filter((i) => i.project === pj);
  list = sortIssues(list, q.get('sort'), q.get('order'));
  const per = 5, pages = Math.max(1, Math.ceil(list.length / per));
  // 变更后钳制：总页数缩小时旧 page 会落空页 —— 服务端不信任客户端页码
  const page = Math.min(Math.max(1, Number(q.get('page') ?? 1)), pages);
  const slice = list.slice((page - 1) * per, page * per);
  const th = (key: string, label: string) => {
    const nextOrder = q.get('sort') === key && q.get('order') !== 'desc' ? 'desc' : 'asc';
    const nq = new URLSearchParams(q); nq.set('sort', key); nq.set('order', nextOrder); nq.delete('page');
    return html`<th><a class="sort" href="/issues?${nq}" hx-get="/issues?${nq}" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">${label}${q.get('sort') === key ? (nextOrder === 'asc' ? ' ↑' : ' ↓') : ''}</a></th>`;
  };
  const pager = () => html`<nav class="pager">${Array.from({ length: pages }, (_, k) => { const n = k + 1; const nq = new URLSearchParams(q); nq.set('page', String(n)); return html`<a class="${n === page ? 'cur' : ''}" href="/issues?${nq}" hx-get="/issues?${nq}" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">${n}</a>`; })}</nav>`;
  return html`
    <div id="issue-region">
      ${q.get('batch') ? html`<div class="toast" role="status">已批量更新 ${q.get('batch')} 条（toast 3s 后淡出）</div>` : ''}
      <p class="meta">当前视图：${view ?? '全部'} · 命中 ${list.length} 条 · 第 ${page}/${pages} 页</p>
      <table>
        <thead><tr>
          <th></th>${th('number', '#')}${th('title', '标题')}${th('state', '状态')}${th('priority', '优先级')}
          <th>负责人</th><th>项目</th><th>评论</th>
        </tr></thead>
        <tbody>${slice.length ? slice.map(row) : html`<tr><td colspan="8" class="empty">无匹配 issue</td></tr>`}</tbody>
      </table>
      ${pager()}
    </div>`;
};

const filters = (q: URLSearchParams) => {
  const sel = (name: string, opts: [string, string][]) => html`<select name="${name}" hx-get="/issues" hx-include="closest form" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">
    <option value="">${name}</option>${opts.map(([v, l]) => html`<option value="${v}" ${q.get(name) === v ? 'selected' : ''}>${l}</option>`)}
  </select>`;
  return html`<form id="filters">
    <span class="fl">筛选</span>
    ${sel('state', [['OPEN', '打开'], ['CLOSED', '关闭']])}
    ${sel('assignee', [['none', '未指派'], ['alice', 'alice'], ['bob', 'bob'], ['carol', 'carol']])}
    ${sel('priority', [['URGENT', '紧急'], ['HIGH', '高'], ['MEDIUM', '中'], ['LOW', '低']])}
    ${sel('project', [['web', 'web'], ['core', 'core']])}
  </form>`;
};

const batchBar = () => html`<div class="batch">
  <select name="action">
    <option value="close">关闭</option><option value="reopen">重开</option>
    <option value="assign:alice">指派 alice</option><option value="assign:bob">指派 bob</option>
  </select>
  <button hx-post="/issues/batch" hx-include="closest form" hx-target="#issue-region" hx-swap="outerHTML">应用到勾选行</button>
</div>`;

// ---- pages
const listPage = (q: URLSearchParams) => layout('Issues', html`
  <nav class="views">
    ${[['', '全部'], ['mine', '我的'], ['open', '打开'], ['closed', '关闭']].map(([v, l]) => { const nq = new URLSearchParams(q); v ? nq.set('view', v) : nq.delete('view'); nq.delete('page'); return html`<a class="${(q.get('view') ?? '') === v ? 'cur' : ''}" href="/issues?${nq}" hx-get="/issues?${nq}" hx-target="#issue-region" hx-swap="outerHTML" hx-push-url="true">${l}</a>`; })}
  </nav>
  ${filters(q)}
  <form id="batch-form">${batchBar()}${region(q)}</form>`);

const detailPage = (i: Issue) => layout(`#${i.id} ${i.title}`, html`
  <article class="issue">
    <h1>#${i.id} ${i.title} ${pill(i.state)} <span class="pri pri-${i.pri}">${i.pri}</span></h1>
    <p>${i.body}</p>
    <section id="comments">
      <h2>评论</h2>
      ${i.comments.map((c) => html`<article class="comment" id="c-${c.id}"><strong>${c.author}</strong> <a class="anchor" href="#c-${c.id}">🔗</a><p>${c.text}</p></article>`)}
    </section>
    <form hx-post="/issues/${i.id}/comments" hx-target="#comments" hx-swap="beforeend" hx-on::after-request="if(event.detail.successful) this.reset()">
      <input name="author" placeholder="你的名字"><textarea name="text" placeholder="评论（试 @alice）"></textarea>
      <button>评论</button>
    </form>
  </article>`);

const notifPage = () => layout('通知', html`
  <h1>通知（3 未读）</h1>
  <ul>
    <li><a href="/issues/2#c-6">bob 在 #2 提到你</a> — 点击跳到评论锚点</li>
    <li><a href="/issues/2#c-8">carol 在 #2 提到你</a></li>
    <li><a href="/issues/5">#5 指派给你</a></li>
  </ul>`);

const layout = (title: string, content: unknown) => html`<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · proto</title>
  <link rel="stylesheet" href="/static/style.css">
  <script src="/static/htmx.min.js"></script>
</head>
<body>
  <header><span class="logo">issues-proto</span>
    <nav><a href="/issues">Issues</a> <a href="/notifications">🔔 通知</a></nav>
  </header>
  <main>${content}</main>
</body>
</html>`;

// ---- app
const app = new Hono();
const JS = readFileSync('node_modules/htmx.org/dist/htmx.min.js');
const CSS = readFileSync('style.css');

app.get('/static/htmx.min.js', (c) => c.body(JS, 200, { 'content-type': 'text/javascript' }));
app.get('/static/style.css', (c) => c.body(CSS, 200, { 'content-type': 'text/css' }));

app.get('/notifications', (c) => c.html(notifPage()));

app.get('/issues/:id', (c) => {
  const i = issues.find((x) => x.id === Number(c.req.param('id')));
  if (!i) return c.notFound();
  return c.html(detailPage(i));
});

app.post('/issues/:id/comments', async (c) => {
  const i = issues.find((x) => x.id === Number(c.req.param('id')))!;
  const f = await c.req.parseBody();
  const cmt: Comment = { id: nextCommentId++, author: String(f.author || 'anon'), text: String(f.text || '') };
  i.comments.push(cmt);
  return c.html(html`<article class="comment" id="c-${cmt.id}"><strong>${cmt.author}</strong> <a class="anchor" href="#c-${cmt.id}">🔗</a><p>${cmt.text}</p></article>`);
});

app.post('/issues/batch', async (c) => {
  const f = await c.req.parseBody();
  const ids = (Array.isArray(f.ids) ? f.ids : [f.ids]).map(Number).filter(Boolean) as number[];
  const action = String(f.action ?? '');
  const q = new URLSearchParams(String(c.req.header('hx-current-url') ?? '/issues').split('?')[1] ?? '');
  q.set('batch', String(ids.length));
  for (const id of ids) {
    const i = issues.find((x) => x.id === id); if (!i) continue;
    if (action === 'close') { i.state = 'CLOSED'; } else if (action === 'reopen') { i.state = 'OPEN'; }
    else if (action.startsWith('assign:')) { i.assignee = action.slice(7); }
  }
  return c.html(region(q));
});

app.get('/issues', (c) => {
  const q = new URLSearchParams(c.req.url.split('?')[1] ?? '');
  // THE pattern: fragment vs full page decided by htmx request headers, URL stays clean.
  if (c.req.header('HX-Request') === 'true' && c.req.header('HX-Target') === 'issue-region') {
    return c.html(region(q));
  }
  return c.html(listPage(q));
});

app.get('/', (c) => c.redirect('/issues'));

serve({ fetch: app.fetch, port: 5175 });
console.log('PROTOTYPE on http://localhost:5175');
