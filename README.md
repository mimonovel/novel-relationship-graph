# 小说关系图谱 · Novel Relationship Graph

从[米默小说「旧稿体检」](https://mimo.work/tools/novel-checkup/)拆出的交互式 SVG 图谱。可以沿着人物查到关联的物品、地点和势力，也可以核对一件事谁已经知道、谁还不知道。

**[下载 ZIP](https://github.com/mimonovel/novel-relationship-graph/archive/refs/heads/main.zip)**，解压后用现代浏览器打开 `index.html`。无需安装依赖、启动服务器或登录。文件由浏览器在本地读取，刷新后回到示例。

![《灯塔末班船》示例图谱，按世界设定、人物和物品分层排列](preview.svg)

## 试一试

1. 打开示例《灯塔末班船》，点击「林澜」查看她掌握的情报和还不知道的秘密。再点「黄铜怀表」，核对它在谁手里。
2. 悬停可高亮相邻节点。点击、按 Enter 或空格可锁定，再次选择或点击空白处取消。实线表示明确关系，虚线表示推断。
3. 点「下载示例 JSON」，修改后通过「打开本地 JSON」载入。也可以将下面的内容保存成 UTF-8 编码的 `story.json`。

```json
{
  "title": "渡口",
  "nodes": [
    { "id": "a", "kind": "character", "label": "阿南", "knows": ["船已离港"], "doesNotKnow": ["信封是空的"] },
    { "id": "b", "kind": "item", "label": "信封", "holderOrRegion": "阿南" },
    { "id": "c", "kind": "faction", "label": "船行" }
  ],
  "edges": [
    { "source": "a", "target": "b", "label": "保管" },
    { "source": "c", "target": "b", "label": "寄出", "confidence": "inferred" }
  ]
}
```

## 数据格式

| 字段 | 说明 |
| --- | --- |
| `nodes[].id`、`label` | 必填字符串。ID 唯一，显示名称可以重复。 |
| `nodes[].kind` | 必填。人物 `character`、物品 `item`、势力 `faction`、地点 `location`、词条 `lore`。 |
| `nodes[].subLabel` | 卡片上的简短说明。 |
| 人物详情 | `identity`、`location`、`physicalStatus` 为字符串，`knows` 和 `doesNotKnow` 为字符串数组。 |
| 其他节点详情 | `staticCore`、`holderOrRegion`、`condition`、`currentStatus` 为字符串。 |
| `edges[].source`、`target` | 必填，分别指向两个不同的节点 ID。 |
| `edges[].label`、`confidence` | 关系说明与可信度。默认为 `explicit`，推断关系填 `inferred`。 |

也可以传入包含 `topology: { nodes, edges }` 的体检结果对象。节点的 `entityId` 对应 `characters` 或 `items` 中的 `id`。只需图谱和相关档案，请勿将含有原稿、访问凭据或私人资料的文件提交到公开仓库。

图谱只负责展示结构化数据，不包含稿件上传、AI 提取、穿帮分析或手动绘图。单个文件上限为 2 MB，最多 300 个节点、1,500 条关系。同一对节点在画布上合并为一条线，详情保留当前筛选范围内的各条关系。连线密集时会隐藏部分标签，建议按类别筛选或按章节拆分。

## 开发与测试

- `graph.js` 校验数据、匹配档案并筛选节点。
- `topology.js` 负责分层布局、连线路径、SVG 渲染和交互高亮。
- `app.js` 连接文件选择器、筛选按钮与详情面板。`sample.js` 提供虚构示例。
- 在浏览器中打开 `tests.html` 可运行测试。修改后刷新页面即可。

## English

Download the ZIP, extract it and open **index.html** in a modern browser. This offline viewer uses the interactive graph from MimoNovel’s manuscript checkup. Select a character to explore connections and see what they know. Solid lines show explicit relationships and dashed lines show inferred ones. Load structured JSON using the example above. The interface is in Chinese. No manuscript analysis, backend, account or build step is required.

## License

[MIT](LICENSE) © 2026 MimoNovel
