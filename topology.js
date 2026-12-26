"use strict";

const KIND_STYLE = {
  character: { label: "人物", bg: "#fbf9f4", border: "#173f35", text: "#17231f" },
  item: { label: "物品", bg: "#fff9ef", border: "#b56727", text: "#3d2410" },
  location: { label: "地点", bg: "#f3f8f6", border: "#2c6d5c", text: "#15362d" },
  faction: { label: "势力", bg: "#f6f3fa", border: "#664985", text: "#2b1d3b" },
  lore: { label: "词条", bg: "#f4f6f9", border: "#355b7d", text: "#1a2f42" },
};

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncateText(text, maxLen) {
  const chars = [...text.trim()];
  if (chars.length <= maxLen) return text.trim();
  return `${chars.slice(0, maxLen - 1).join("")}…`;
}

function collapseVisualEdges(edges) {
  const byPair = new Map();
  for (const edge of edges) {
    if (edge.source === edge.target) continue;
    const key = JSON.stringify([edge.source, edge.target].sort());
    const existing = byPair.get(key);
    const cleanLabel = edge.label.trim();
    if (!existing) {
      byPair.set(key, { ...edge, label: cleanLabel });
    } else {
      if (edge.confidence === "inferred" && existing.confidence === "explicit") continue;
      if (edge.confidence === "explicit" && existing.confidence === "inferred") {
        existing.confidence = "explicit";
        existing.label = cleanLabel;
      } else if (
        cleanLabel &&
        existing.label &&
        !existing.label.includes(cleanLabel) &&
        !cleanLabel.includes(existing.label) &&
        existing.label.length + cleanLabel.length <= 9
      ) {
        existing.label = `${existing.label} / ${cleanLabel}`;
      } else if (!existing.label && cleanLabel) {
        existing.label = cleanLabel;
      }
    }
  }
  return [...byPair.values()];
}

function placeNodesInRows(nodes, width, startY, nodeW, nodeH, gapX = 22, gapY = 24, maxCols = 5) {
  if (nodes.length === 0) return { items: [], endY: startY };
  const padX = 28;
  const fitCols = Math.max(2, Math.floor((width - padX * 2 + gapX) / (nodeW + gapX)));
  const cols = Math.min(fitCols, maxCols, nodes.length);
  const rows = Math.ceil(nodes.length / cols);
  const items = [];

  for (let row = 0; row < rows; row++) {
    const slice = nodes.slice(row * cols, (row + 1) * cols);
    const rowW = slice.length * nodeW + (slice.length - 1) * gapX;
    const rowStartX = (width - rowW) / 2 + nodeW / 2;
    const y = startY + nodeH / 2 + row * (nodeH + gapY);
    slice.forEach((node, col) => {
      items.push({
        node,
        x: rowStartX + col * (nodeW + gapX),
        y,
        w: nodeW,
        h: nodeH,
      });
    });
  }

  return {
    items,
    endY: startY + rows * nodeH + Math.max(0, rows - 1) * gapY,
  };
}

function computeBandedTopologyLayout(graph, width) {
  const visibleNodes = graph.nodes;
  const edges = collapseVisualEdges(graph.edges);
  if (visibleNodes.length === 0) {
    return { nodes: [], edges: [], bands: [], usedHeight: 420 };
  }

  const nodeW = 148;
  const nodeH = 60;
  const bands = [];
  const positioned = [];
  let cursorY = 22;

  const worldNodes = visibleNodes
    .filter((n) => n.kind === "faction" || n.kind === "location" || n.kind === "lore")
    .sort((a, b) => {
      const order = { faction: 0, location: 1, lore: 2 };
      return (order[a.kind] ?? 3) - (order[b.kind] ?? 3) || b.degree - a.degree;
    });
  const charNodes = visibleNodes
    .filter((n) => n.kind === "character")
    .sort((a, b) => b.degree - a.degree);
  const itemNodes = visibleNodes.filter((n) => n.kind === "item").sort((a, b) => b.degree - a.degree);

  // Band 1: World anchors (Factions / Locations / Lore)
  if (worldNodes.length > 0) {
    const bandTop = cursorY;
    const contentTop = bandTop + 34;
    const placed = placeNodesInRows(worldNodes, width, contentTop, nodeW, nodeH, 22, 22, 5);
    positioned.push(...placed.items);
    const bandHeight = placed.endY - bandTop + 20;
    bands.push({ label: `势力 · 地点 · 规则（${worldNodes.length}）`, y: bandTop, height: bandHeight });
    cursorY = bandTop + bandHeight + 18;
  }

  // Band 2: Core Character Relationship Stage (generous height, protagonist-centered ring)
  if (charNodes.length > 0) {
    const bandTop = cursorY;
    const contentTop = bandTop + 38;
    const cx = width / 2;

    if (charNodes.length <= 2) {
      const placed = placeNodesInRows(charNodes, width, contentTop + 24, nodeW, nodeH, 90, 24, 2);
      positioned.push(...placed.items);
      const bandHeight = placed.endY - bandTop + 34;
      bands.push({ label: `核心人物关系网（${charNodes.length}）`, y: bandTop, height: bandHeight });
      cursorY = bandTop + bandHeight + 18;
    } else if (charNodes.length <= 13) {
      // Center the top protagonist, arrange remaining characters on a spacious non-overlapping oval ring.
      const centerChar = charNodes[0];
      const ringChars = charNodes.slice(1);
      const ringCount = ringChars.length;
      const stageHeight = ringCount >= 9 ? 470 : ringCount >= 6 ? 410 : 340;
      const cy = contentTop + stageHeight / 2;
      const rx = Math.min(width * 0.4, ringCount >= 9 ? 380 : 340);
      const ry = Math.min(stageHeight * 0.41, ringCount >= 9 ? 196 : 165);

      const stageNodes = [{ node: centerChar, x: cx, y: cy, w: nodeW, h: nodeH }];
      ringChars.forEach((node, idx) => {
        const angle = -Math.PI / 2 + (idx / ringCount) * Math.PI * 2;
        stageNodes.push({
          node,
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
          w: nodeW,
          h: nodeH,
        });
      });

      // Strict collision resolution confined cleanly inside Band 2
      const minX = nodeW / 2 + 22;
      const maxX = width - nodeW / 2 - 22;
      const minY = contentTop + nodeH / 2 + 8;
      const maxY = contentTop + stageHeight - nodeH / 2 - 8;
      const minDx = nodeW + 24;
      const minDy = nodeH + 22;
      for (let iter = 0; iter < 60; iter++) {
        let moved = false;
        for (let i = 0; i < stageNodes.length; i++) {
          for (let j = i + 1; j < stageNodes.length; j++) {
            const a = stageNodes[i];
            const b = stageNodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const ox = minDx - Math.abs(dx);
            const oy = minDy - Math.abs(dy);
            if (ox > 0 && oy > 0) {
              moved = true;
              const weightA = i === 0 ? 0.15 : 0.5;
              const weightB = i === 0 ? 0.85 : 0.5;
              if (ox < oy) {
                const dir = dx >= 0 ? 1 : -1;
                a.x -= dir * ox * weightA;
                b.x += dir * ox * weightB;
              } else {
                const dir = dy >= 0 ? 1 : -1;
                a.y -= dir * oy * weightA;
                b.y += dir * oy * weightB;
              }
            }
          }
        }
        for (const n of stageNodes) {
          n.x = Math.max(minX, Math.min(maxX, n.x));
          n.y = Math.max(minY, Math.min(maxY, n.y));
        }
        if (!moved) break;
      }

      positioned.push(...stageNodes);
      const bandHeight = contentTop + stageHeight - bandTop + 18;
      bands.push({ label: `核心人物关系网（${charNodes.length}）`, y: bandTop, height: bandHeight });
      cursorY = bandTop + bandHeight + 18;
    } else {
      const placed = placeNodesInRows(charNodes, width, contentTop, nodeW, nodeH, 24, 34, 5);
      positioned.push(...placed.items);
      const bandHeight = placed.endY - bandTop + 24;
      bands.push({ label: `核心人物关系网（${charNodes.length}）`, y: bandTop, height: bandHeight });
      cursorY = bandTop + bandHeight + 18;
    }
  }

  // Band 3: Key Items (sorted horizontally by barycenter of connected characters to minimize line crossings!)
  if (itemNodes.length > 0) {
    const posById = new Map(positioned.map((p) => [p.node.id, p]));
    const orderedItems = [...itemNodes].sort((a, b) => {
      const avgX = (id) => {
        const xs = [];
        for (const e of edges) {
          if (e.source === id && posById.has(e.target)) xs.push(posById.get(e.target).x);
          if (e.target === id && posById.has(e.source)) xs.push(posById.get(e.source).x);
        }
        return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : width / 2;
      };
      return avgX(a.id) - avgX(b.id) || b.degree - a.degree;
    });

    const bandTop = cursorY;
    const contentTop = bandTop + 34;
    const placed = placeNodesInRows(orderedItems, width, contentTop, nodeW, nodeH, 22, 22, 5);
    positioned.push(...placed.items);
    const bandHeight = placed.endY - bandTop + 20;
    bands.push({
      label: `关键物品与线索道具（${orderedItems.length}）`,
      y: bandTop,
      height: bandHeight,
    });
    cursorY = bandTop + bandHeight + 18;
  }

  const usedHeight = cursorY + 24;
  return { nodes: positioned, edges, bands, usedHeight };
}

function buildEdgePath(s, t, idx) {
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const dist = Math.hypot(dx, dy) || 1;

  // Cross-band vertical flow: smooth S-curve entering/leaving top/bottom smoothly.
  if (Math.abs(dy) > 120 && Math.abs(dy) > Math.abs(dx) * 0.55) {
    const dirY = dy > 0 ? 1 : -1;
    const sy = s.y + dirY * (s.h / 2);
    const ty = t.y - dirY * (t.h / 2);
    const c1y = sy + (ty - sy) * 0.42;
    const c2y = sy + (ty - sy) * 0.58;
    const lx = (s.x + t.x) / 2;
    const ly = (sy + ty) / 2;
    return {
      d: `M ${s.x.toFixed(1)} ${sy.toFixed(1)} C ${s.x.toFixed(1)} ${c1y.toFixed(1)}, ${t.x.toFixed(1)} ${c2y.toFixed(1)}, ${t.x.toFixed(1)} ${ty.toFixed(1)}`,
      lx,
      ly,
    };
  }

  // Same-row horizontal jump across intermediate nodes: gentle arc overhead/underneath.
  const sameRow = Math.abs(dy) < 28 && Math.abs(dx) > s.w + 40;
  const curveOffset = sameRow
    ? (idx % 2 === 0 ? -1 : 1) * Math.min(54, 24 + Math.abs(dx) * 0.08)
    : (idx % 2 === 0 ? 1 : -1) * Math.min(28, dist * 0.11);
  const mx = (s.x + t.x) / 2 - (dy / dist) * curveOffset;
  const my = (s.y + t.y) / 2 + (dx / dist) * curveOffset;
  const lx = 0.25 * s.x + 0.5 * mx + 0.25 * t.x;
  const ly = 0.25 * s.y + 0.5 * my + 0.25 * t.y;
  return {
    d: `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}`,
    lx,
    ly,
  };
}

let graphSerial = 0;
function renderInteractiveTopologySvg(container, graph, onSelectNode) {
  const width = 940;
  const { nodes, edges, bands, usedHeight } = computeBandedTopologyLayout(graph, width);
  if (nodes.length === 0) {
    container.innerHTML = `<div class="ck-empty">当前筛选条件下暂无可展示的关系节点。</div>`;
    return;
  }

  const posMap = new Map(nodes.map((p) => [p.node.id, p]));
  const isDense = edges.length > 14;

  const patternId = "ck-dots-" + ++graphSerial;
  const bandSvg = bands
    .map(
      (b) => `
      <g class="ck-band">
        <rect x="14" y="${b.y.toFixed(1)}" width="${width - 28}" height="${b.height.toFixed(1)}" rx="14" fill="#fbf9f4" fill-opacity="0.58" stroke="#173f35" stroke-opacity="0.09" />
        <text x="28" y="${(b.y + 21).toFixed(1)}" font-size="11.5" font-weight="700" fill="#52605a">${escapeHtml(b.label)}</text>
      </g>`,
    )
    .join("");

  const edgeSvg = edges
    .map((edge, idx) => {
      const s = posMap.get(edge.source);
      const t = posMap.get(edge.target);
      if (!s || !t) return "";
      const { d, lx, ly } = buildEdgePath(s, t, idx);
      const isCharToChar = s.node.kind === "character" && t.node.kind === "character";
      const stroke = edge.confidence === "inferred" ? "#8b9892" : isCharToChar ? "#1e5245" : "#9c6b3b";
      const dash = edge.confidence === "inferred" ? 'stroke-dasharray="5 4"' : "";
      const label = edge.label ? truncateText(edge.label, 8) : "";
      const labelW = Math.max(46, [...label].length * 10.5 + 14);
      return `
        <g class="ck-edge" data-source="${escapeHtml(edge.source)}" data-target="${escapeHtml(edge.target)}" data-inferred="${edge.confidence === "inferred" ? "1" : "0"}" data-char="${isCharToChar ? "1" : "0"}">
          <path class="ck-edge-path" d="${d}" fill="none" stroke="${stroke}" stroke-width="${isDense ? 1.25 : 1.6}" ${dash} />
          ${
            label
              ? `<g class="ck-edge-label">
                   <rect x="${(lx - labelW / 2).toFixed(1)}" y="${(ly - 10).toFixed(1)}" width="${labelW.toFixed(1)}" height="20" rx="10" fill="#fbf9f4" stroke="${stroke}" stroke-opacity="0.45" />
                   <text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="#21302b">${escapeHtml(label)}</text>
                 </g>`
              : ""
          }
        </g>`;
    })
    .join("");

  const nodeSvg = nodes
    .map(({ node, x, y, w, h }) => {
      const style = KIND_STYLE[node.kind];
      const borderColor = node.kind === "character" && node.color ? node.color : style.border;
      const rx = x - w / 2;
      const ry = y - h / 2;
      const label = truncateText(node.label, 9);
      const sub = truncateText(node.subLabel || node.degree + " 条关系", 12);
      return `
        <g class="ck-node" data-node-id="${escapeHtml(node.id)}" style="cursor:pointer" tabindex="0" role="button" aria-label="${escapeHtml(node.label)}">
          <rect class="ck-node-box" x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${w}" height="${h}" rx="14" fill="${style.bg}" stroke="${borderColor}" stroke-width="1.6" />
          <rect x="${(rx + 8).toFixed(1)}" y="${(ry + 7).toFixed(1)}" width="30" height="16" rx="8" fill="${borderColor}" />
          <text x="${(rx + 23).toFixed(1)}" y="${(ry + 18.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#fbf9f4">${style.label}</text>
          ${
            node.infoGapCount > 0
              ? `<rect x="${(rx + w - 46).toFixed(1)}" y="${(ry + 7).toFixed(1)}" width="38" height="16" rx="8" fill="#a0392b" />
                 <text x="${(rx + w - 27).toFixed(1)}" y="${(ry + 18.5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">秘×${Math.min(node.infoGapCount, 999)}</text>`
              : ""
          }
          <text x="${(rx + 10).toFixed(1)}" y="${(ry + 40).toFixed(1)}" font-size="13.5" font-weight="700" fill="${style.text}">${escapeHtml(label)}</text>
          <text x="${(rx + 10).toFixed(1)}" y="${(ry + 53).toFixed(1)}" font-size="9.5" fill="#5b6963">${escapeHtml(sub)}</text>
        </g>`;
    })
    .join("");

  const hintText = `${nodes.length} 个节点 · ${edges.length} 条连线`;

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${usedHeight}" class="ck-topology-svg" role="group" aria-label="小说关系图谱">
      <defs>
        <pattern id="${patternId}" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#173f35" fill-opacity="0.08" />
        </pattern>
      </defs>
      <rect class="ck-bg-hit" width="${width}" height="${usedHeight}" rx="16" fill="#f3efe6" />
      <rect class="ck-bg-hit" width="${width}" height="${usedHeight}" rx="16" fill="url(#${patternId})" />
      ${bandSvg}
      <g class="ck-edges-layer">${edgeSvg}</g>
      <g class="ck-nodes-layer">${nodeSvg}</g>
      <text class="ck-hint" x="${width / 2}" y="${usedHeight - 12}" text-anchor="middle" font-size="11.5" fill="#52605a">${escapeHtml(hintText)}</text>
    </svg>`;

  const svgRoot = container.querySelector("svg");
  const nodeEls = [...container.querySelectorAll(".ck-node")];
  const edgeEls = [...container.querySelectorAll(".ck-edge")];
  const edgesLayer = container.querySelector(".ck-edges-layer");

  let lockedId = null;

  function applyHighlight(focusId) {
    const connected = new Set();
    if (focusId) {
      connected.add(focusId);
      for (const e of edges) {
        if (e.source === focusId) connected.add(e.target);
        if (e.target === focusId) connected.add(e.source);
      }
    }

    let visibleLabelCount = 0;
    const activeEdgesToLift = [];

    for (const edgeEl of edgeEls) {
      const s = edgeEl.dataset.source || "";
      const t = edgeEl.dataset.target || "";
      const inferred = edgeEl.dataset.inferred === "1";
      const isChar = edgeEl.dataset.char === "1";
      const isActive = !focusId || s === focusId || t === focusId;
      const path = edgeEl.querySelector(".ck-edge-path");
      const labelGroup = edgeEl.querySelector(".ck-edge-label");

      if (focusId) {
        edgeEl.style.opacity = isActive ? (inferred ? "0.86" : "0.96") : "0.06";
        if (path) path.setAttribute("stroke-width", isActive ? "2.2" : "1.1");
        if (labelGroup) {
          const show = isActive && visibleLabelCount < 14;
          labelGroup.style.display = show ? "inline" : "none";
          if (show) visibleLabelCount += 1;
        }
        if (isActive) activeEdgesToLift.push(edgeEl);
      } else {
        const baseOpacity = isDense
          ? isChar
            ? inferred
              ? "0.2"
              : "0.3"
            : "0.18"
          : inferred
            ? "0.6"
            : "0.78";
        edgeEl.style.opacity = baseOpacity;
        if (path) path.setAttribute("stroke-width", isDense ? "1.25" : "1.6");
        if (labelGroup) {
          labelGroup.style.display = !isDense ? "inline" : "none";
        }
      }
    }

    // Bring highlighted edges above dimmed edges inside edges layer so labels remain crisp.
    if (edgesLayer && activeEdgesToLift.length > 0) {
      for (const el of activeEdgesToLift) {
        edgesLayer.appendChild(el);
      }
    }

    for (const nodeEl of nodeEls) {
      const id = nodeEl.dataset.nodeId || "";
      nodeEl.setAttribute("aria-pressed", String(id === lockedId));
      const rect = nodeEl.querySelector(".ck-node-box");
      if (!focusId) {
        nodeEl.style.opacity = "1";
        if (rect) rect.setAttribute("stroke-width", "1.6");
      } else if (id === focusId) {
        nodeEl.style.opacity = "1";
        if (rect) rect.setAttribute("stroke-width", "3");
      } else if (connected.has(id)) {
        nodeEl.style.opacity = "1";
        if (rect) rect.setAttribute("stroke-width", "2.1");
      } else {
        nodeEl.style.opacity = "0.24";
        if (rect) rect.setAttribute("stroke-width", "1.4");
      }
    }
  }

  applyHighlight(lockedId);

  for (const nodeEl of nodeEls) {
    const id = nodeEl.dataset.nodeId || "";
    nodeEl.addEventListener("mouseenter", () => {
      applyHighlight(id);
    });
    nodeEl.addEventListener("mouseleave", () => {
      applyHighlight(lockedId);
    });
    function select(ev) {
      ev.stopPropagation();
      lockedId = lockedId === id ? null : id;
      applyHighlight(lockedId);
      onSelectNode(lockedId);
    }
    nodeEl.addEventListener("click", select);
    nodeEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        select(ev);
      }
    });
  }

  svgRoot?.addEventListener("click", () => {
    if (lockedId) {
      lockedId = null;
      applyHighlight(null);
      onSelectNode(null);
    }
  });
}
