# Codex StudyView

一个轻量的本地阅读器：在终端与 Codex 交流，在固定网页阅读 Markdown、表格和排版后的 LaTeX。只更新内容，不反复生成页面或 PDF。

## 启动

需要 Python 3.9 或更新版本，无需安装依赖。

```sh
python3 server.py
```

打开 http://127.0.0.1:5541/ 。按 Ctrl+C 停止。

要让服务与终端会话独立运行，可在项目目录执行：

```sh
nohup python3 server.py > /tmp/studyview.log 2>&1 &
```

重启电脑后需重新启动。端口被占用时可用 `python3 server.py --port 5542`。

## 使用

让 Codex 在这个项目中工作，并说：“把讲解写到 content.md”。根目录 `AGENTS.md` 已说明输出约定。首次打开时载入当前内容。关闭“跟随最新内容”后，页面会保留正在阅读的版本；点击“查看新内容”可手动更新。开启跟随后会自动显示新版并滚动到底部。

### 在网页答题

练习 Markdown 首行写 `<!-- studyview:quiz -->`，每题以独占一行的 `## Q1. Title` 等二级标题开始，题号唯一。页面在每题末尾显示答题框，按内容版本在当前浏览器保存草稿。普通笔记仍按原方式展示。

每个答题框下的“提交 Q1”等按钮可单独交题，其余题可留空。填完整组后也可点击“提交整组答案”。每次提交的题面和所选答案一起保存到本机 `~/.local/share/studyview/submissions/<receipt>.json`，相同答卷重试得到相同回执。在对话说“判题”即可让 Codex 读取对应答卷；有多份时可用页面显示的回执前缀指定。

也可手动编辑 `content.md`，或启动时指定其他文件：

```sh
python3 server.py --content /absolute/path/notes.md
```

支持 `\(x\)`、`$x$`、`\[x\]`、`$$x$$`，代码块中的公式保持源码。美元金额如果与公式混用，建议写为 `\$10`。LaTeX 由 KaTeX 排版，支持常用数学命令，不编译完整 `.tex` 文档。

这个服务只展示内容，不运行 Codex、不读取聊天数据库。跨项目使用时，写入权限取决于该会话的可写工作区；本项目中的普通内容更新无需额外审批，但权限规则仍适用于网络访问或其他目录。

## 本地资源

KaTeX 0.16.22、Marked 15.0.12、DOMPurify 3.2.6 与 WOFF2 字体均位于 `web/vendor/`，相应许可证随附。页面无需联网。Markdown 输出经过 DOMPurify 清理；服务仅提供 `web/` 中的静态文件和当前内容 API，绑定本机回环地址。
