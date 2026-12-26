"use strict";

function showInspector(container, graph, id) {
  const node = graph.nodes.find((n) => n.id === id) ?? graph.nodes[0];
  container.replaceChildren();
  if (!node) return;
  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const head = add(container, "div", "ck-ins-head", "");
  add(head, "span", "ck-ins-pill", node.role);
  add(head, "h3", "", node.label);
  if (node.description || node.subLabel)
    add(container, "p", "ck-ins-sub", node.description || node.subLabel);
  const placeLabel = node.kind === "character" ? "位置" : "归属或位置";
  if (node.place) add(container, "p", "ck-ins-meta", placeLabel + " · " + node.place);
  if (node.status) add(container, "p", "ck-ins-meta", "状态 · " + node.status);
  if (node.recent) add(container, "p", "ck-ins-meta", "最新动态 · " + node.recent);

  function list(title, entries, warn = false) {
    const box = add(container, "div", "ck-ins-block" + (warn ? " is-red" : ""), "");
    add(box, "strong", "", title + "（" + entries.length + "）");
    if (!entries.length) return add(box, "p", "ck-ins-sub", "暂无记录");
    const ul = add(box, "ul", "", "");
    for (const entry of entries) add(ul, "li", "", entry);
  }
  if (node.kind === "character") {
    list("已知情报", node.knows);
    list("尚不知情", node.doesNotKnow, true);
  }
  // Keep every original relation in the inspector, even when the SVG merges a pair.
  const names = new Map(graph.nodes.map((n) => [n.id, n.label]));
  const related = graph.edges.filter((e) => e.source === node.id || e.target === node.id);
  list(
    "直接关联",
    related.map((e) => {
      const other = names.get(e.source === node.id ? e.target : e.source);
      return other + (e.label ? " · " + e.label : "") + (e.confidence === "inferred" ? "（推断）" : "");
    }),
  );
}

function createViewer(canvas, inspector, title, filters) {
  let graph;
  function render(filter) {
    const visible = filterGraph(graph, filter);
    for (const button of filters)
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    const inspect = (id) => showInspector(inspector, visible, id);
    renderInteractiveTopologySvg(canvas, visible, inspect);
    inspect(null);
  }
  for (const button of filters) button.addEventListener("click", () => render(button.dataset.filter));
  return function load(data) {
    graph = readGraph(data);
    title.textContent = "《" + graph.title + "》";
    render("all");
  };
}

function init() {
  const get = (id) => document.getElementById(id);
  const load = createViewer(
    get("canvas"),
    get("inspector"),
    get("title"),
    document.querySelectorAll("[data-filter]"),
  );
  const file = get("file");
  const error = get("error");
  let revision = 0;
  get("open").onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    file.value = "";
    if (!selected) return;
    const current = ++revision;
    try {
      if (selected.size > 2 * 1024 * 1024) throw Error("请选择不超过 2 MB 的 JSON 文件。");
      const data = JSON.parse(await selected.text());
      if (current !== revision) return;
      load(data);
      error.textContent = "";
    } catch (e) {
      if (current === revision)
        error.textContent = e instanceof SyntaxError ? "JSON 格式有误，请检查文件内容。" : e.message;
    }
  };
  get("reset").onclick = () => {
    revision++;
    load(sampleGraph);
    error.textContent = "";
  };
  get("download").onclick = () => {
    const file = new Blob([JSON.stringify(sampleGraph, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "sample-graph.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  load(sampleGraph);
}

if (document.getElementById("canvas")) init();
