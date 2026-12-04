# 追踪器集成走 HTTP API + Tracker Doc，不做文件适配层

aihero/mattpocock 技能的一等追踪器后端只有 GitHub / GitLab / 本地 markdown 三种，其余一律经 setup 的 Other 选项以自由 prose 接入。本系统定位为独立部署、面向其他项目的远程 issue tracker（需求 6），接入面定为 JSON REST API + 一份随产品交付的 Tracker Doc 模板（逐操作 curl 命令、分节对齐上游模板）。

文件适配层（把 sqlite 数据投影成消费者仓库里的 markdown 文件、供文件工具直接操作、双向同步）不做。理由：**选用远程追踪器这个行为本身，就是「不想用本地文件管理」的表达**——想用本地文件管理的开发者会直接沿用 local-markdown 模式，不会成为本系统的消费者；为一类需求自相矛盾的假想用户去造双向同步子系统（并发写、编号分配、状态行原子性），复杂度不亚于追踪器本体，却没有正当性。
