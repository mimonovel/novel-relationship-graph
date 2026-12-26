"use strict";

const KIND_NAMES = { character: "人物", item: "物品", location: "地点", faction: "势力", lore: "词条" };
const ROLES = {
  protagonist: "主角",
  deuteragonist: "核心配角",
  antagonist: "对手",
  supporting: "配角",
};

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function notes(value) {
  return Array.isArray(value) ? value.map(cleanText).filter(Boolean) : [];
}

// Accept a standalone graph or the relevant portion of a checkup result.
// Copy only fields used by the viewer. Never interpolate imported styles or markup.
function readGraph(input) {
  const result = input?.result ?? input;
  const graph = result?.topology ?? result;
  if (!Array.isArray(graph?.nodes) || !Array.isArray(graph?.edges))
    throw Error("请提供包含 nodes 和 edges 数组的关系图谱 JSON。");
  if (!graph.nodes.length) throw Error("图谱中没有节点。");
  if (graph.nodes.length > 300 || graph.edges.length > 1500)
    throw Error("单张图谱最多容纳 300 个节点和 1500 条关系，请拆分后打开。");

  function index(cards) {
    return new Map(
      (Array.isArray(cards) ? cards : []).filter((c) => cleanText(c?.id)).map((c) => [c.id, c]),
    );
  }
  const people = index(result.characters);
  const objects = index(result.items);
  const byId = new Map();
  const nodes = graph.nodes.map((raw, i) => {
    const id = cleanText(raw?.id);
    const kind = cleanText(raw?.kind);
    const label = cleanText(raw?.label);
    if (!id || !label || !Object.hasOwn(KIND_NAMES, kind))
      throw Error(`第 ${i + 1} 个节点需要有效的 id、kind 和 label。`);
    if (byId.has(id)) throw Error(`节点 id 重复：${id}`);
    const person = kind === "character";
    const card = (person ? people : objects).get(cleanText(raw.entityId) || id) ?? raw;
    const knows = notes(card.knows);
    const doesNotKnow = notes(card.doesNotKnow);
    const description = cleanText(person ? card.identity : card.staticCore);
    const node = {
      id,
      kind,
      label,
      degree: 0,
      subLabel: cleanText(raw.subLabel) || cleanText(raw.roleOrStatus) || description,
      description,
      knows,
      doesNotKnow,
      infoGapCount:
        Number.isSafeInteger(raw.infoGapCount) && raw.infoGapCount >= 0
          ? raw.infoGapCount
          : doesNotKnow.length,
      role:
        person && Object.hasOwn(ROLES, cleanText(card.role))
          ? ROLES[cleanText(card.role)]
          : KIND_NAMES[kind],
      place: cleanText(person ? card.location : card.holderOrRegion),
      status: cleanText(person ? card.physicalStatus : card.condition),
      recent: cleanText(card.currentStatus),
      color: /^#[0-9a-f]{6}$/i.test(cleanText(raw.avatarColor)) ? raw.avatarColor.trim() : "",
    };
    byId.set(id, node);
    return node;
  });
  const edges = graph.edges.map((raw, i) => {
    const source = cleanText(raw?.source);
    const target = cleanText(raw?.target);
    if (!byId.has(source) || !byId.has(target) || source === target)
      throw Error(`第 ${i + 1} 条关系需要指向两个不同的已有节点。`);
    const confidence = raw.confidence ?? "explicit";
    if (confidence !== "explicit" && confidence !== "inferred")
      throw Error(`第 ${i + 1} 条关系的 confidence 应为 explicit 或 inferred。`);
    byId.get(source).degree++;
    byId.get(target).degree++;
    return { source, target, label: cleanText(raw.label), confidence };
  });
  return { title: cleanText(result.title) || "未命名图谱", nodes, edges };
}

function filterGraph(graph, filter) {
  const nodes = graph.nodes.filter(
    (n) =>
      filter === "all" ||
      n.kind === "character" ||
      (filter === "item" ? n.kind === "item" : filter === "world" && n.kind !== "item"),
  );
  const visible = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => visible.has(e.source) && visible.has(e.target));
  return { nodes, edges };
}
