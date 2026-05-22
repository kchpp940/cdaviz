# dashboard/lib 依赖说明

本目录放置的是数据看板用到的公共工具、第三方库和各图表渲染脚本。
为了避免新增脚本时形成"隐式全局变量依赖"或加载顺序出错，目录内
脚本采用两层校验机制：

1. **运行时（浏览器端）**：`declareDashboardScript()` 声明即校验 + `checkDashboardDeps()` 启动期总检
2. **静态（Node.js）**：`npm run check-dashboard-deps` 读取 `deps.manifest.json`，验证 HTML 加载顺序

> **本 README 仅作为人类可读文档，不参与机器校验。
> **唯一真源**是 `dashboard/lib/deps.manifest.json`，所有元数据（脚本元数据、页面必需脚本集合）都在其中定义。

---

## 一、Manifest 结构（`deps.manifest.json`）

```json
{
  "scripts": {
    "脚本文件名.js": {
      "requires": ["依赖的全局符号"],
      "provides": ["本脚本暴露的全局符号"]
    }
  },
  "pages": {
    "页面文件名.htm": {
      "required": ["该页面必须加载的脚本文件名"]
    }
  }
}
```

- `scripts`：每个脚本的 `requires` / `provides` 元数据
- `pages`：每个页面的 `required` 必需脚本集合
- 运行时和静态检查都读取同一份 manifest

---

## 二、分层与加载顺序（固定）

所有页面的 `<head>` 中必须按下列顺序加载 `<script>`，**禁止调换或省略**：

| 层级 | 文件 | 全局符号 | 说明 |
| --- | --- | --- | --- |
| 1 公共工具 | `common.js` | `getBaseUrl`, `declareDashboardScript`, `checkDashboardDeps` | 最先加载，提供 URL 辅助和依赖检查机制 |
| 2 第三方库 | `d3.v3.min.js`（CDN） | `d3` | 所有图表脚本的基础依赖 |
| 3 第三方插件 | `d3.legend.js` | `d3.legend` | d3 插件，必须在 d3 之后、用到它的图表之前 |
| 4 第三方库 | `jstat.min.js`（CDN） | `jStat` | 仅 `generic_histogram.js` 使用 |
| 5 第三方库 | `regression.min.js` | `regression` | 仅 `generic_trendplot.js` 使用 |
| 6 图表脚本 | `generic_histogram.js` | `renderGenericHistogram`, `histogramSizing` | 依赖 d3 + jStat |
| 7 图表脚本 | `generic_table.js` | `renderGenericTable`, `tableStyle` | 依赖 d3 |
| 8 图表脚本 | `generic_timeseries.js` | `renderGenericTimeseries`, `chartSizing` | 依赖 d3 + d3.legend |
| 9 图表脚本 | `generic_trendplot.js` | `renderGenericTrendplot`, `chartSizing` | 依赖 d3 + d3.legend + regression |

层级 6-9 之间没有互相依赖，顺序可以互换；但必须都在 1-5 之后。

---

## 三、运行时校验（两层）

### 第 1 层：声明即校验 — `declareDashboardScript()`

每个图表脚本文件的**第一行**调用：

```js
declareDashboardScript("generic_xxx.js");
```

只需传入脚本名（basename），`requires` / `provides` 自动从 manifest 中读取。
此函数在**调用当下**即检查 `requires` 中每个符号是否已在 `window` 上存在。
若有缺失，立即 `throw`，错误信息格式：

```text
[dashboard/lib] [generic_trendplot.js] 声明即校验失败：以下全局符号尚未定义，
可能是脚本加载顺序错误或脚本缺失：regression
```

这样可以在脚本**定义自身函数之前**就阻断，避免隐式全局变量依赖
延迟到运行时才暴露。

### 第 2 层：启动期总检 — `checkDashboardDeps()`

每个 HTML 页面的 `</head>` 之前，必须调用一次：

```html
<script>
  checkDashboardDeps();
</script>
```

此函数遍历所有已声明脚本的 `requires`，做一次最终完整性校验。
如果第 1 层漏网（例如某脚本声明时依赖恰好存在但后续被覆盖），
这里会兜住。错误信息格式：

```text
[dashboard/lib] 依赖检查失败，请核对脚本加载顺序与是否缺失：
  - [generic_trendplot.js] requires 'regression' but it is not defined
```

---

## 四、静态校验 — `npm run check-dashboard-deps`

脚本位于 `scripts/check-dashboard-deps.js`，通过 Node.js 运行：

```bash
npm run check-dashboard-deps
```

它会：

1. 读取 `deps.manifest.json`，验证 manifest 自身一致性（格式、引用完整性）。
2. 解析 `dashboard/` 下各 HTML 页面 `<head>` 中所有 `<script src="...">` 标签。
3. 按加载顺序逐个检查：
   - **依赖未就绪** → ERROR（退出码 1），脚本 requires 的符号
     尚未被前序脚本 provides
   - **未知脚本** → ERROR（HTML 加载了 manifest 未声明的脚本）
   - **缺少必需脚本** → ERROR（页面未加载 manifest 中 pages.required 声明的脚本）
   - **未加载脚本** → WARNING（manifest 中有声明但本页面未加载，
     如 `index.htm` 只加载子集是合法的）

在 CI 或本地开发中可定期运行，确保新增脚本后 HTML 顺序不会悄悄出错。

---

## 五、新增脚本的流程

1. 放到 `dashboard/lib/` 下，命名 `generic_<xxx>.js`。
2. 在 `deps.manifest.json` 的 `scripts` 中添加条目：

   ```json
   "generic_xxx.js": {
       "requires": ["d3"],
       "provides": ["renderGenericXxx"]
   }
   ```

3. 如果该脚本是某个页面必需的，在 `deps.manifest.json` 的 `pages` 中
   对应页面的 `required` 数组中添加它。
4. 文件顶部调用：

   ```js
   declareDashboardScript("generic_xxx.js");
   ```

5. 在目标页面的 `<head>` 中，把它**插入到对应的层级位置
   （依赖在它之前，被它依赖的在它之后）。
6. 运行 `npm run check-dashboard-deps` 确认静态校验通过。

---

## 六、相关资源清单（历史说明，保留）

历史上需要手动下载的第三方库：

- `d3.legend.js` — <https://gist.github.com/ZJONSSON/3918369#file-d3-legend-js>
- `jstat.js` / `jstat.min.js`（如果不走 CDN）— <https://github.com/jstat/jstat>
