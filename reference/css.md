# Modern CSS 开发规范

## 1. 设计目标

项目采用 Hono + HTMX 的 Server-first、No-build 架构，使用原生 Modern CSS 实现 UI 样式。

核心原则：

- No-build：CSS 由浏览器直接执行，不依赖编译、转译和代码生成。
- AI-friendly：通过明确的分层、命名和设计规范，保证 Code Agent 生成的样式具有一致性和可维护性。
- Native-first：优先使用浏览器原生能力，减少第三方依赖。
- Design System：通过 Design Tokens 统一视觉规范。
- Low Complexity：避免不必要的抽象，不自行实现一套 CSS 框架。

不引入 Tailwind CSS、Sass、Less、PostCSS、CSS-in-JS 等样式工具链。

## 2. 现代 CSS 特性

优先使用以下原生 CSS 特性：

| 特性                          | 用途                          |
| ----------------------------- | ----------------------------- |
| CSS Custom Properties         | Design Tokens、主题、组件参数 |
| Cascade Layers (`@layer`)     | 样式分层与优先级控制          |
| CSS Nesting                   | 组件内部样式组织              |
| `@scope`                      | 局部样式作用域                |
| Flexbox / Grid / Subgrid      | 布局                          |
| Container Queries             | 组件级响应式布局              |
| Media Queries                 | 页面级响应式布局              |
| `:is()` / `:where()`          | 简化选择器、控制权重          |
| `:has()`                      | 关联元素与状态选择            |
| `light-dark()`                | 明暗主题                      |
| `color-mix()`                 | 颜色派生                      |
| OKLCH                         | 色彩系统                      |
| CSS Logical Properties        | 国际化布局                    |
| `clamp()` / `min()` / `max()` | 流式尺寸与响应式设计          |
| View Transitions API          | 页面及元素过渡动画            |
| CSS Transitions / Animations  | 交互动画                      |

使用较新的浏览器特性时，应考虑项目目标浏览器的兼容性。非关键视觉效果允许渐进增强。

## 3. 样式分层

借鉴 Tailwind CSS 的分层设计，使用原生 Cascade Layers 管理样式优先级。

```css
@layer reset, theme, base, components, features, utilities;
```

按照普通样式声明的优先级从低到高排列：

| Layer      | 职责                      |
| ---------- | ------------------------- |
| reset      | 浏览器默认样式重置        |
| theme      | 全局 Design Tokens 和主题 |
| base       | 原生 HTML 元素的基础样式  |
| components | 可复用 UI 组件            |
| features   | 业务模块及页面专属样式    |
| utilities  | 通用工具类及局部覆盖      |

约束：

- 所有项目样式必须归属于明确的 Layer。
- 不随意增加新的 Layer。
- 避免未分层的样式覆盖已有分层规则。
- 不通过提高选择器权重解决层级冲突。
- 原则上不使用 `!important`，注意它会反转 Cascade Layers 的优先顺序。

## 4. 目录结构

```text
public/css/
├── app.css
├── reset.css
├── theme.css
├── base.css
├── components/
│   ├── button.css
│   ├── input.css
│   ├── card.css
│   ├── dialog.css
│   └── table.css
├── features/
│   ├── dashboard.css
│   └── settings.css
└── utilities.css
```

以上为建议结构，按照实际业务需求组织文件，不预先创建无用的样式文件。

使用 `app.css` 作为统一入口：

```css
@layer reset, theme, base, components, features, utilities;

@import './reset.css' layer(reset);
@import './theme.css' layer(theme);
@import './base.css' layer(base);

@import './components/button.css' layer(components);
@import './components/card.css' layer(components);
@import './components/dialog.css' layer(components);

@import './features/dashboard.css' layer(features);

@import './utilities.css' layer(utilities);
```

由 HTML 直接加载：

```html
<link rel="stylesheet" href="/css/app.css" />
```

被导入的 CSS 文件不需要重复声明其所属 Layer。

不强制合并或压缩 CSS。仅在实际出现资源加载性能问题时考虑优化。

## 5. Design Tokens

使用 CSS Custom Properties 建立统一的设计系统。

```css
:root {
  color-scheme: light dark;

  --color-primary: oklch(55% 0.2 255);
  --color-danger: oklch(55% 0.22 25);

  --color-surface: light-dark(#fff, #18181b);
  --color-text: light-dark(#18181b, #fafafa);
  --color-border: light-dark(#e4e4e7, #3f3f46);
  --color-on-primary: #fff;

  --spacing: 0.25rem;

  --spacing-1: calc(var(--spacing) * 1);
  --spacing-2: calc(var(--spacing) * 2);
  --spacing-3: calc(var(--spacing) * 3);
  --spacing-4: calc(var(--spacing) * 4);
  --spacing-6: calc(var(--spacing) * 6);
  --spacing-8: calc(var(--spacing) * 8);

  --font-size-sm: 0.875rem;
  --font-size-md: 1rem;
  --font-size-lg: 1.125rem;
  --font-size-xl: 1.25rem;

  --radius-sm: 0.25rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;

  --duration-fast: 150ms;
  --duration-normal: 250ms;
}
```

约束：

- 优先使用语义化 Design Tokens。
- 颜色、间距、字号、圆角、阴影、动画时长等重复出现的设计属性应统一管理。
- 新增 Token 前先检查是否存在语义相同的 Token。
- 不为仅使用一次的普通 CSS 数值强制创建 Token。
- 组件可定义局部 CSS Variables，用于参数化样式。
- 不在业务样式中重复维护全局设计规范。

## 6. 主题

使用原生 `color-scheme`、CSS Variables 和 `light-dark()` 实现主题。

```css
:root {
  color-scheme: light dark;
}

:root[data-theme='light'] {
  color-scheme: light;
}

:root[data-theme='dark'] {
  color-scheme: dark;
}
```

主题由根元素控制，未明确指定主题时跟随系统设置。

组件通过语义化颜色变量适配主题，不重复定义整套明暗主题样式。

## 7. 组件样式

使用语义化 Class 命名组件，使用 CSS Nesting 组织内部样式。

使用 `data-*` 属性表达组件变体和尺寸，优先使用原生 HTML 属性、ARIA 属性及伪类表达组件状态。

```css
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-2);

  padding: var(--spacing-2) var(--spacing-4);
  border: 1px solid transparent;
  border-radius: var(--radius-md);

  font-size: var(--font-size-sm);
  background: var(--color-primary);
  color: var(--color-on-primary);
  cursor: pointer;

  transition: background var(--duration-fast);

  &:hover:not(:disabled) {
    background: color-mix(in oklch, var(--color-primary), black 10%);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &[data-variant='outline'] {
    background: transparent;
    color: var(--color-primary);
    border-color: currentColor;
  }

  &[data-variant='danger'] {
    background: var(--color-danger);
  }

  &[data-size='lg'] {
    padding: var(--spacing-3) var(--spacing-6);
    font-size: var(--font-size-lg);
  }
}
```

使用方式：

```html
<button class="button">Save</button>

<button class="button" data-variant="outline">Cancel</button>

<button class="button" data-variant="danger">Delete</button>

<button class="button" data-size="lg">Continue</button>
```

约束：

- 优先使用已有组件样式。
- 使用语义化命名，避免依赖具体视觉表现命名组件。
- 避免深层选择器嵌套。
- 避免使用 ID 选择器定义样式。
- 避免组件之间不必要的样式耦合。
- 通用组件不得依赖具体业务页面的 DOM 结构。
- 必要时使用 `@scope` 限制样式作用域。

## 8. Utility Classes

保留少量高频、稳定、可组合的工具类，用于布局和局部样式覆盖。

```css
.hidden {
  display: none;
}

.flex {
  display: flex;
}
.grid {
  display: grid;
}
.flex-col {
  flex-direction: column;
}
.flex-1 {
  flex: 1;
}

.items-center {
  align-items: center;
}
.justify-between {
  justify-content: space-between;
}

.gap-2 {
  gap: var(--spacing-2);
}
.gap-4 {
  gap: var(--spacing-4);
}

.p-2 {
  padding: var(--spacing-2);
}
.p-4 {
  padding: var(--spacing-4);
}

.w-full {
  width: 100%;
}

.text-sm {
  font-size: var(--font-size-sm);
}
.text-center {
  text-align: center;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

约束：

- 不追求完整覆盖 Tailwind CSS 的工具类体系。
- 不引入 Utility Class Generator。
- 根据实际复用需求逐步增加工具类。
- 不为单次使用的样式创建工具类。
- 复杂组件优先使用语义化组件样式，而不是堆叠大量工具类。

## 9. 响应式布局

- 优先使用 Flexbox、Grid、`minmax()`、`clamp()` 等实现自然响应式布局。
- 页面级响应式使用 Media Queries。
- 组件级响应式优先使用 Container Queries。
- 避免不必要的固定宽高和绝对定位。
- 优先使用 CSS Logical Properties，保证国际化布局兼容性。

```css
.card-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: var(--spacing-4);
}
```

## 10. 与 HTMX 协作

- HTMX 负责 HTTP 交互和 DOM 更新，CSS 负责视觉表现。
- 优先使用原生 Dialog、Popover、Details 等 HTML 能力。
- 优先使用 CSS 处理 Hover、Focus、Disabled、Loading 等视觉状态。
- 利用 HTMX 提供的状态类和事件实现加载反馈及过渡效果。
- 不依赖 JavaScript 处理纯样式问题。
- 样式应能够自然应用于 HTMX 动态插入的 HTML。
- 避免在 HTML Fragment 中重复插入全局 CSS。
- 不将交互状态与视觉样式进行不必要的耦合。

## 11. Code Agent 工作原则

新增或修改 UI 时，按照以下顺序进行：

1. 检查现有 Design Tokens。
2. 检查现有组件及 Utility Classes。
3. 优先复用已有实现。
4. 判断新增样式所属的 Layer。
5. 使用原生 Modern CSS 实现。
6. 在实际浏览器中验证渲染效果。

禁止为了减少代码行数而引入新的样式依赖或复杂抽象。

避免：

- 重复定义组件及 Design Tokens。
- 随意硬编码重复出现的设计属性。
- 大量使用内联样式。
- 随意使用 `!important`。
- 创建脱离分层体系的全局样式。
- 使用 JavaScript 实现 CSS 已经能够解决的问题。
- 提前设计没有实际需求的样式抽象。
- 自行实现一套庞大的 CSS 框架。

## 12. UI 验证

UI 修改完成后，根据实际影响范围验证：

- 页面布局与响应式表现。
- 明暗主题与颜色对比度。
- Hover、Focus、Disabled、Loading 等状态。
- 键盘操作及基本可访问性。
- 文本溢出、长内容及空数据场景。
- HTMX 局部更新后的样式表现。
- `prefers-reduced-motion` 等用户偏好。

必要时使用 Playwright 进行浏览器测试。

## 13. 核心设计理念

借鉴 Tailwind CSS 的 Design Tokens、Cascade Layers 和 Utility Classes，但不复刻 Tailwind CSS 的编译体系。

AI 降低了代码编写成本，因此不必为了减少 CSS 代码量而引入额外的工具链。

优先保证架构简单、样式一致、运行时轻量、行为可预测，以及代码可验证、可维护。
