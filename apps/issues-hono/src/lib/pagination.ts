/** 列表分页约定（docs/api-contract.md §4）：服务端钳制，page ≥ 1、per_page 默认 20、上限 100 */
const DEFAULT_PER_PAGE = 20
const MAX_PER_PAGE = 100

export interface Pagination {
  page: number
  perPage: number
  offset: number
}

export function parsePagination(searchParams: URLSearchParams): Pagination {
  const pageRaw = Number(searchParams.get('page'))
  const perPageRaw = Number(searchParams.get('per_page'))
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
  const perPage =
    Number.isInteger(perPageRaw) && perPageRaw >= 1 ? Math.min(perPageRaw, MAX_PER_PAGE) : DEFAULT_PER_PAGE
  return { page, perPage, offset: (page - 1) * perPage }
}
