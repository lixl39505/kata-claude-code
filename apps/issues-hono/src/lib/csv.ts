/**
 * 逗号分隔值解析（labels 两轨三处的同形逻辑下沉: API 列表参数 / UI 筛选
 * 归一 / UI 详情表单）。'none' 等特殊值语义由调用方判定, 本函数只管切分。
 */
export function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
}
