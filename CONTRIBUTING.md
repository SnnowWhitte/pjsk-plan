# 参与维护

欢迎提 issue 和 PR。这个项目刻意保持「零依赖静态站」：**不要引入构建步骤、后端、数据库或 PHP**；只改 `index.html` / `styles.css` / `engine.js` / `app.js` / `tests/` / 文档即可。

## 本地检查

```bash
# 1) 计算逻辑
cd tests
python3 calc_scenarios.py scenarios.json expected.json
node compare.cjs

# 2) 页面
cd ..
python3 -m http.server 8787 --bind 127.0.0.1
# 打开 http://127.0.0.1:8787/ 手动过一遍开始填写 / 看示例结果
```

## 提 PR 前

1. 跑过上面的引擎测试。
2. 在桌面和手机宽度下各看过一遍（改样式时尤其）。
3. 如果改了计算口径，同时更新 `README.md` 的「计算口径」和 `tests/scenarios.json` / `expected.json`。
4. 不要改掉示例数据里已有的字段名（`engine.js` 的 `SHEET_SAMPLE` / `BLANK_STATE`），避免老截图和文档对不上。

## 常见改动在哪

| 想改什么 | 改哪里 |
| --- | --- |
| 月供选项、礼包数值 | `engine.js` → `CATEGORIES` |
| 井抽数、粉票、水晶消耗、火罐火量等机制 | `engine.js` → `RULES` |
| 角色生日 | `engine.js` → `BIRTHDAYS` |
| 题目顺序 / 文案 / 校验 | `app.js` → `STEPS` 和 `validateStep` |
| 结果页卡片 | `app.js` → `renderResult` |
| 颜色、间距、圆角 | `styles.css` 顶部的 `:root` 变量 |

## 提交信息

用简短中文或英文说明「改了什么、为什么」。涉及计算口径变化时，写清原表口径和新的口径。
