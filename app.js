(() => {
  "use strict";

  const TOOL_LABELS = {
    move: "Move Player",
    eraser: "Eraser",
    cone: "Place Cone",
    note: "Add Text Note",
    "arrow-straight": "Straight Arrow",
    "arrow-run": "Run / Curved Arrow",
    "arrow-pass": "Pass Arrow",
    "arrow-press": "Pressing Arrow",
    line: "Plain Line",
    link: "Link Teammates",
    path: "Passing Path (BFS)",
  };

  const FORMATIONS = {
    "4-4-2": [
      [85, 340],
      [185, 120],
      [185, 265],
      [185, 415],
      [185, 560],
      [315, 120],
      [315, 265],
      [315, 415],
      [315, 560],
      [445, 250],
      [445, 430],
    ],
    "4-3-3": [
      [85, 340],
      [185, 120],
      [185, 265],
      [185, 415],
      [185, 560],
      [315, 180],
      [300, 340],
      [315, 500],
      [445, 140],
      [455, 340],
      [445, 540],
    ],
    "3-5-2": [
      [85, 340],
      [185, 170],
      [185, 340],
      [185, 510],
      [310, 95],
      [310, 220],
      [290, 340],
      [310, 460],
      [310, 585],
      [445, 250],
      [445, 430],
    ],
    "4-5-1": [
      [85, 340],
      [185, 120],
      [185, 265],
      [185, 415],
      [185, 560],
      [315, 105],
      [315, 225],
      [300, 340],
      [315, 455],
      [315, 575],
      [455, 340],
    ],
    "3-4-3": [
      [85, 340],
      [185, 170],
      [185, 340],
      [185, 510],
      [315, 120],
      [315, 265],
      [315, 415],
      [315, 560],
      [445, 150],
      [455, 340],
      [445, 530],
    ],
    "5-3-2": [
      [85, 340],
      [185, 100],
      [185, 220],
      [175, 340],
      [185, 460],
      [185, 580],
      [315, 190],
      [305, 340],
      [315, 490],
      [445, 250],
      [445, 430],
    ],
  };

  const ARROW_TOOLS = [
    "arrow-straight",
    "arrow-run",
    "arrow-pass",
    "arrow-press",
    "line",
  ];

  const state = {
    theme: "dark",
    activeTool: null,
    pitchColor: "#1e5631",
    homeColor: "#e04f3d",
    awayColor: "#0ea5e9",
    gkColor: "#f59e0b",
    rosterTab: "home",
    ball: { id: "ball", x: 525, y: 340 },
    players: [],
    cones: [],
    notes: [],
    arrows: [],
    links: [],
    selectedId: null,
    highlightedLinkIds: [],
  };

  const statusText = document.getElementById("statusText");
  const toolButtons = document.querySelectorAll(".tool-btn[data-tool]");
  const btnThemeToggle = document.getElementById("btnThemeToggle");
  const pitchSvg = document.getElementById("pitchSvg");
  const pitchBg = document.getElementById("pitchBg");
  const pitchColorPicker = document.getElementById("pitchColorPicker");
  const pitchBoard = document.getElementById("pitchBoard");
  const layerMarkers = document.getElementById("layer-markers");
  const layerArrows = document.getElementById("layer-arrows");
  const layerLinks = document.getElementById("layer-links");
  const layerPreview = document.getElementById("layer-preview");
  const homeFormationSelect = document.getElementById("homeFormation");
  const awayFormationSelect = document.getElementById("awayFormation");
  const rosterList = document.getElementById("rosterList");
  const rosterTabs = document.querySelectorAll(".roster-tab");
  const selectionContent = document.getElementById("selectionContent");
  const statHome = document.getElementById("statHome");
  const statAway = document.getElementById("statAway");
  const statArrows = document.getElementById("statArrows");
  const statCones = document.getElementById("statCones");
  const btnClear = document.getElementById("btnClear");
  const btnUndo = document.getElementById("btnUndo");
  const btnRedo = document.getElementById("btnRedo");
  const btnExportSvg = document.getElementById("btnExportSvg");
  const btnExportPng = document.getElementById("btnExportPng");

  let draggingTarget = null;
  let didDragMove = false;
  let drawingArrow = null;
  let linkStartPlayer = null;

  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let isSpaceHeld = false;
  let panningStart = null;

  const history = [];
  let historyIndex = -1;

  function selectTool(toolName) {
    state.activeTool = state.activeTool === toolName ? null : toolName;
    linkStartPlayer = null;

    toolButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tool === state.activeTool);
    });

    statusText.textContent = state.activeTool
      ? `Tool: ${TOOL_LABELS[state.activeTool]}`
      : "Tool: none - pick a tool to begin";
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function getSvgPoint(e) {
    const pt = pitchSvg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(pitchSvg.getScreenCTM().inverse());
  }

  function applyFormation(team, formationName) {
    if (!formationName || !FORMATIONS[formationName]) return;

    state.players = state.players.filter((p) => p.team !== team);
    const coords = FORMATIONS[formationName];
    coords.forEach(([x, y], index) => {
      const isGk = index === 0;
      const posX = team === "home" ? x : 1050 - x;
      state.players.push({
        id: `${team}-${Date.now()}-${index}`,
        team,
        isGk,
        number: index + 1,
        name: isGk ? "Goalkeeper" : `Player ${index + 1}`,
        x: posX,
        y,
      });
    });

    renderMarkers();
    renderRoster();
    renderStats();
    saveHistory();
  }

  function buildArrowElement(arrow) {
    const { type, x1, y1, x2, y2, id } = arrow;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const attrs = {
      fill: "none",
      "stroke-width": 3,
      "stroke-linecap": "round",
      "data-id": id || "",
      "data-type": "arrow",
      style: "cursor: pointer;",
    };

    if (type === "line") {
      attrs.d = `M ${x1} ${y1} L ${x2} ${y2}`;
      attrs.stroke = "#f8fafc";
    } else if (type === "arrow-straight") {
      attrs.d = `M ${x1} ${y1} L ${x2} ${y2}`;
      attrs.stroke = "#f8fafc";
      attrs["marker-end"] = "url(#arrowhead-white)";
    } else if (type === "arrow-pass") {
      attrs.d = `M ${x1} ${y1} L ${x2} ${y2}`;
      attrs.stroke = "#f8fafc";
      attrs["stroke-dasharray"] = "8 6";
      attrs["marker-end"] = "url(#arrowhead-white)";
    } else if (type === "arrow-run") {
      const mx = (x1 + x2) / 2 + nx * Math.min(60, len * 0.25);
      const my = (y1 + y2) / 2 + ny * Math.min(60, len * 0.25);
      attrs.d = `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
      attrs.stroke = "#f59e0b";
      attrs["marker-end"] = "url(#arrowhead-amber)";
    } else if (type === "arrow-press") {
      const steps = Math.max(4, Math.floor(len / 18));
      let d = `M ${x1} ${y1}`;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const offset = (i % 2 === 0 ? 1 : -1) * 7;
        d += ` L ${x1 + dx * t + nx * offset} ${y1 + dy * t + ny * offset}`;
      }
      d += ` L ${x2} ${y2}`;
      attrs.d = d;
      attrs.stroke = "#ef4444";
      attrs["marker-end"] = "url(#arrowhead-red)";
    }

    return createSvgEl("path", attrs);
  }

  function renderArrows() {
    layerArrows.innerHTML = "";
    state.arrows.forEach((a) => layerArrows.appendChild(buildArrowElement(a)));
  }

  function renderLinks() {
    layerLinks.innerHTML = "";
    state.links.forEach((link) => {
      const from = state.players.find((p) => p.id === link.fromId);
      const to = state.players.find((p) => p.id === link.toId);
      if (!from || !to) return;

      const isHi = state.highlightedLinkIds.includes(link.id);
      layerLinks.appendChild(
        createSvgEl("line", {
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          stroke: isHi ? "#38bdf8" : "rgba(255,255,255,0.65)",
          "stroke-width": isHi ? 4.5 : 2.5,
          "stroke-dasharray": isHi ? "none" : "6 5",
          "marker-end": isHi ? "url(#arrowhead-cyan)" : "url(#arrowhead-white)",
          "data-id": link.id,
          "data-type": "link",
          style: "cursor: pointer;",
        }),
      );
    });
  }

  function findShortestPassingPath(startId, targetId) {
    const adj = {};
    state.links.forEach((l) => {
      if (!adj[l.fromId]) adj[l.fromId] = [];
      if (!adj[l.toId]) adj[l.toId] = [];
      adj[l.fromId].push({ to: l.toId, linkId: l.id });
      adj[l.toId].push({ to: l.fromId, linkId: l.id });
    });

    const queue = [[startId, []]];
    const visited = new Set([startId]);
    while (queue.length > 0) {
      const [curr, pathLinks] = queue.shift();
      if (curr === targetId) return pathLinks;
      for (const edge of adj[curr] || []) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push([edge.to, [...pathLinks, edge.linkId]]);
        }
      }
    }
    return null;
  }

  function findMarkerById(id) {
    if (id === "ball") return { type: "ball", item: state.ball };
    const p = state.players.find((x) => x.id === id);
    if (p) return { type: "player", item: p };
    const c = state.cones.find((x) => x.id === id);
    if (c) return { type: "cone", item: c };
    const n = state.notes.find((x) => x.id === id);
    if (n) return { type: "note", item: n };
    return null;
  }

  function removeMarker(id) {
    if (!id || id === "ball") return;
    state.players = state.players.filter((p) => p.id !== id);
    state.cones = state.cones.filter((c) => c.id !== id);
    state.notes = state.notes.filter((n) => n.id !== id);
    state.arrows = state.arrows.filter((a) => a.id !== id);
    state.links = state.links.filter((l) => l.id !== id);
    if (state.selectedId === id) state.selectedId = null;

    renderArrows();
    renderLinks();
    renderMarkers();
    renderRoster();
    renderStats();
    renderSelection();
    saveHistory();
  }

  function renderMarkers() {
    layerMarkers.innerHTML = "";

    state.players.forEach((p) => {
      const fill = p.isGk
        ? state.gkColor
        : p.team === "home"
          ? state.homeColor
          : state.awayColor;

      const g = createSvgEl("g", {
        transform: `translate(${p.x}, ${p.y})`,
        "data-id": p.id,
        "data-type": "player",
        style: "cursor: grab;",
      });

      g.appendChild(
        createSvgEl("circle", {
          r: 15,
          fill,
          stroke: state.selectedId === p.id ? "#f59e0b" : "#ffffff",
          "stroke-width": state.selectedId === p.id ? 3 : 2.2,
        }),
      );

      const numText = createSvgEl("text", {
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: "#ffffff",
        "font-size": "12",
        "font-weight": "700",
      });
      numText.textContent = p.number;
      g.appendChild(numText);

      const nameText = createSvgEl("text", {
        y: 26,
        "text-anchor": "middle",
        fill: "#ffffff",
        "font-size": "10.5",
        "font-weight": "600",
      });
      nameText.textContent = p.name;
      g.appendChild(nameText);

      layerMarkers.appendChild(g);
    });

    state.cones.forEach((c) => {
      const g = createSvgEl("g", {
        transform: `translate(${c.x}, ${c.y})`,
        "data-id": c.id,
        "data-type": "cone",
        style: "cursor: grab;",
      });
      g.appendChild(
        createSvgEl("polygon", {
          points: "0,-12 10,10 -10,10",
          fill: "#f97316",
          stroke: "#ffffff",
          "stroke-width": 1.5,
        }),
      );
      layerMarkers.appendChild(g);
    });

    state.notes.forEach((n) => {
      const g = createSvgEl("g", {
        transform: `translate(${n.x}, ${n.y})`,
        "data-id": n.id,
        "data-type": "note",
        style: "cursor: grab;",
      });
      const w = Math.max(70, n.text.length * 7.5 + 18);
      g.appendChild(
        createSvgEl("rect", {
          x: -w / 2,
          y: -13,
          width: w,
          height: 26,
          rx: 5,
          fill: "#1e293b",
          stroke: "#f59e0b",
          "stroke-width": 1.6,
        }),
      );
      const txt = createSvgEl("text", {
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: "#f8fafc",
        "font-size": "11.5",
        "font-weight": "600",
      });
      txt.textContent = n.text;
      g.appendChild(txt);
      layerMarkers.appendChild(g);
    });

    const ballG = createSvgEl("g", {
      transform: `translate(${state.ball.x}, ${state.ball.y})`,
      "data-id": state.ball.id,
      "data-type": "ball",
      style: "cursor: grab;",
    });
    ballG.appendChild(
      createSvgEl("circle", {
        r: 10,
        fill: "#ffffff",
        stroke: "#111827",
        "stroke-width": 2,
      }),
    );
    ballG.appendChild(
      createSvgEl("polygon", {
        points: "0,-5 4.8,-1.5 3,4 -3,4 -4.8,-1.5",
        fill: "#111827",
      }),
    );
    layerMarkers.appendChild(ballG);
  }

  function renderRoster() {
    const teamPlayers = state.players.filter((p) => p.team === state.rosterTab);
    if (teamPlayers.length === 0) {
      rosterList.innerHTML = `<p class="empty-hint">No players yet. Pick a formation above.</p>`;
      return;
    }

    rosterList.innerHTML = "";
    teamPlayers.forEach((p) => {
      const row = document.createElement("div");
      row.className = "roster-row";

      const numInput = document.createElement("input");
      numInput.className = "num-input";
      numInput.value = p.number;
      numInput.maxLength = 3;
      numInput.addEventListener("input", (e) => {
        p.number = e.target.value;
        renderMarkers();
      });

      const nameInput = document.createElement("input");
      nameInput.value = p.name;
      nameInput.placeholder = "Player name";
      nameInput.addEventListener("input", (e) => {
        p.name = e.target.value;
        renderMarkers();
      });

      row.appendChild(numInput);
      row.appendChild(nameInput);
      rosterList.appendChild(row);
    });
  }

  function renderSelection() {
    const found = findMarkerById(state.selectedId);
    if (!found) {
      selectionContent.innerHTML = `<p class="empty-hint">Nothing selected. Click a marker on the pitch.</p>`;
      return;
    }
    selectionContent.innerHTML = "";
    const { type, item } = found;

    if (type === "player") {
      const numIn = document.createElement("input");
      numIn.value = item.number;
      numIn.style.cssText =
        "width:100%;margin-bottom:6px;padding:5px;background:var(--bg-panel);color:var(--text-main);border:1px solid var(--border-color);border-radius:4px;";
      numIn.addEventListener("input", (e) => {
        item.number = e.target.value;
        renderMarkers();
        renderRoster();
      });

      const nameIn = document.createElement("input");
      nameIn.value = item.name;
      nameIn.style.cssText =
        "width:100%;margin-bottom:8px;padding:5px;background:var(--bg-panel);color:var(--text-main);border:1px solid var(--border-color);border-radius:4px;";
      nameIn.addEventListener("input", (e) => {
        item.name = e.target.value;
        renderMarkers();
        renderRoster();
      });

      selectionContent.appendChild(numIn);
      selectionContent.appendChild(nameIn);
    } else if (type === "note") {
      const textIn = document.createElement("input");
      textIn.value = item.text;
      textIn.style.cssText =
        "width:100%;margin-bottom:8px;padding:5px;background:var(--bg-panel);color:var(--text-main);border:1px solid var(--border-color);border-radius:4px;";
      textIn.addEventListener("input", (e) => {
        item.text = e.target.value;
        renderMarkers();
      });
      selectionContent.appendChild(textIn);
    } else {
      const label = document.createElement("p");
      label.className = "empty-hint";
      label.style.marginBottom = "8px";
      label.textContent = type === "ball" ? "Match Ball" : "Training Cone";
      selectionContent.appendChild(label);
    }

    if (type !== "ball") {
      const delBtn = document.createElement("button");
      delBtn.textContent = "Remove marker";
      delBtn.style.cssText =
        "width:100%;padding:6px;background:#dc2626;color:#fff;border:none;border-radius:5px;cursor:pointer;font-weight:600;";
      delBtn.addEventListener("click", () => removeMarker(item.id));
      selectionContent.appendChild(delBtn);
    }
  }

  function renderStats() {
    statHome.textContent = state.players.filter(
      (p) => p.team === "home",
    ).length;
    statAway.textContent = state.players.filter(
      (p) => p.team === "away",
    ).length;
    statArrows.textContent = state.arrows.length;
    statCones.textContent = state.cones.length;
  }

  function renderAll() {
    pitchBg.setAttribute("fill", state.pitchColor);
    pitchColorPicker.value = state.pitchColor;
    renderLinks();
    renderArrows();
    renderMarkers();
    renderRoster();
    renderSelection();
    renderStats();
  }

  function updateHistoryButtons() {
    btnUndo.disabled = historyIndex <= 0;
    btnRedo.disabled = historyIndex >= history.length - 1;
  }

  function saveHistory() {
    const snapshot = JSON.stringify({
      pitchColor: state.pitchColor,
      homeColor: state.homeColor,
      awayColor: state.awayColor,
      gkColor: state.gkColor,
      ball: state.ball,
      players: state.players,
      cones: state.cones,
      notes: state.notes,
      arrows: state.arrows,
      links: state.links,
      homeFormation: homeFormationSelect.value,
      awayFormation: awayFormationSelect.value,
    });

    history.splice(historyIndex + 1);
    history.push(snapshot);
    if (history.length > 60) history.shift();
    historyIndex = history.length - 1;
    updateHistoryButtons();
  }

  function restoreHistory(index) {
    if (index < 0 || index >= history.length) return;
    historyIndex = index;
    const snap = JSON.parse(history[index]);
    Object.assign(state, {
      pitchColor: snap.pitchColor,
      homeColor: snap.homeColor,
      awayColor: snap.awayColor,
      gkColor: snap.gkColor,
      ball: snap.ball,
      players: snap.players,
      cones: snap.cones,
      notes: snap.notes,
      arrows: snap.arrows,
      links: snap.links,
      selectedId: null,
      highlightedLinkIds: [],
    });
    homeFormationSelect.value = snap.homeFormation || "";
    awayFormationSelect.value = snap.awayFormation || "";
    updateHistoryButtons();
    renderAll();
  }

  function applyTransform() {
    pitchBoard.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  function setZoom(newZoom) {
    zoom = Math.max(0.6, Math.min(2.5, newZoom));
    applyTransform();
  }

  function buildExportSvgString() {
    const clone = pitchSvg.cloneNode(true);
    clone.setAttribute("width", "1050");
    clone.setAttribute("height", "680");
    return new XMLSerializer().serializeToString(clone);
  }

  function triggerDownload(url, filename) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  function bindColorSwatches(containerId, stateKey) {
    const container = document.getElementById(containerId);
    container.querySelectorAll(".swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        container
          .querySelectorAll(".swatch")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state[stateKey] = btn.dataset.color;
        if (stateKey === "pitchColor") {
          pitchBg.setAttribute("fill", state.pitchColor);
          pitchColorPicker.value = state.pitchColor;
        } else {
          renderMarkers();
        }
        saveHistory();
      });
    });
  }

  toolButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectTool(btn.dataset.tool));
  });

  btnThemeToggle.addEventListener("click", toggleTheme);

  homeFormationSelect.addEventListener("change", (e) =>
    applyFormation("home", e.target.value),
  );
  awayFormationSelect.addEventListener("change", (e) =>
    applyFormation("away", e.target.value),
  );

  bindColorSwatches("pitchSwatches", "pitchColor");
  bindColorSwatches("homeSwatches", "homeColor");
  bindColorSwatches("awaySwatches", "awayColor");
  bindColorSwatches("gkSwatches", "gkColor");

  pitchColorPicker.addEventListener("input", (e) => {
    document
      .querySelectorAll("#pitchSwatches .swatch")
      .forEach((b) => b.classList.remove("active"));
    state.pitchColor = e.target.value;
    pitchBg.setAttribute("fill", state.pitchColor);
  });

  pitchColorPicker.addEventListener("change", () => saveHistory());

  rosterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      rosterTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      state.rosterTab = tab.dataset.team;
      renderRoster();
    });
  });

  btnUndo.addEventListener("click", () => restoreHistory(historyIndex - 1));
  btnRedo.addEventListener("click", () => restoreHistory(historyIndex + 1));

  btnClear.addEventListener("click", () => {
    state.players = [];
    state.cones = [];
    state.notes = [];
    state.arrows = [];
    state.links = [];
    state.highlightedLinkIds = [];
    state.selectedId = null;
    state.ball = { id: "ball", x: 525, y: 340 };
    homeFormationSelect.value = "";
    awayFormationSelect.value = "";
    renderAll();
    saveHistory();
  });

  document
    .getElementById("btnZoomIn")
    .addEventListener("click", () => setZoom(zoom + 0.15));
  document
    .getElementById("btnZoomOut")
    .addEventListener("click", () => setZoom(zoom - 0.15));
  document
    .getElementById("btnToolZoomIn")
    .addEventListener("click", () => setZoom(zoom + 0.15));
  document
    .getElementById("btnToolZoomOut")
    .addEventListener("click", () => setZoom(zoom - 0.15));
  document.getElementById("btnZoomReset").addEventListener("click", () => {
    zoom = 1;
    panX = 0;
    panY = 0;
    applyTransform();
  });

  btnExportSvg.addEventListener("click", () => {
    const blob = new Blob([buildExportSvgString()], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, "matchboard-tactic.svg");
    URL.revokeObjectURL(url);
  });

  btnExportPng.addEventListener("click", () => {
    const blob = new Blob([buildExportSvgString()], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2100;
      canvas.height = 1360;
      canvas.getContext("2d").drawImage(img, 0, 0, 2100, 1360);
      triggerDownload(canvas.toDataURL("image/png"), "matchboard-tactic.png");
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

  pitchSvg.addEventListener("pointerdown", (e) => {
    if (isSpaceHeld) {
      panningStart = { x: e.clientX - panX, y: e.clientY - panY };
      return;
    }

    const pt = getSvgPoint(e);
    const markerEl = e.target.closest("[data-id]");

    if (state.activeTool === "move") {
      if (!markerEl) {
        state.selectedId = null;
        renderMarkers();
        renderSelection();
        return;
      }
      const found = findMarkerById(markerEl.dataset.id);
      if (found) {
        state.selectedId = found.item.id;
        draggingTarget = found.item;
        renderMarkers();
        renderSelection();
      }
    } else if (state.activeTool === "cone") {
      state.cones.push({ id: `cone-${Date.now()}`, x: pt.x, y: pt.y });
      renderMarkers();
      renderStats();
      saveHistory();
    } else if (state.activeTool === "note") {
      const text = prompt("Enter tactical note:", "Press here");
      if (text && text.trim()) {
        state.notes.push({
          id: `note-${Date.now()}`,
          x: pt.x,
          y: pt.y,
          text: text.trim(),
        });
        renderMarkers();
        saveHistory();
      }
    } else if (state.activeTool === "eraser" && markerEl) {
      if (markerEl.dataset.type === "player") {
        statusText.textContent = "Players & Goalkeeper cannot be erased!";
        return;
      }
      removeMarker(markerEl.dataset.id);
    } else if (ARROW_TOOLS.includes(state.activeTool)) {
      drawingArrow = {
        type: state.activeTool,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      };
    } else if (
      (state.activeTool === "link" || state.activeTool === "path") &&
      markerEl &&
      markerEl.dataset.type === "player"
    ) {
      const clickedPlayer = state.players.find(
        (p) => p.id === markerEl.dataset.id,
      );
      if (!linkStartPlayer) {
        linkStartPlayer = clickedPlayer;
        statusText.textContent = `Selected #${clickedPlayer.number} - click target player`;
      } else {
        if (state.activeTool === "link") {
          if (
            linkStartPlayer.id !== clickedPlayer.id &&
            linkStartPlayer.team === clickedPlayer.team
          ) {
            state.links.push({
              id: `link-${Date.now()}`,
              fromId: linkStartPlayer.id,
              toId: clickedPlayer.id,
            });
            state.highlightedLinkIds = [];
            renderLinks();
            saveHistory();
          } else {
            statusText.textContent =
              "Link requires 2 different players on the same team!";
          }
        } else {
          const path = findShortestPassingPath(
            linkStartPlayer.id,
            clickedPlayer.id,
          );
          if (path && path.length > 0) {
            state.highlightedLinkIds = path;
            renderLinks();
            statusText.textContent = `Shortest path: ${path.length} passes (BFS)`;
          } else {
            state.highlightedLinkIds = [];
            renderLinks();
            statusText.textContent =
              "No passing path found between those players";
          }
        }
        linkStartPlayer = null;
      }
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (panningStart) {
      panX = e.clientX - panningStart.x;
      panY = e.clientY - panningStart.y;
      applyTransform();
      return;
    }

    if (draggingTarget) {
      const pt = getSvgPoint(e);
      draggingTarget.x = Math.max(20, Math.min(1030, pt.x));
      draggingTarget.y = Math.max(20, Math.min(660, pt.y));
      didDragMove = true;
      renderMarkers();
      renderLinks();
    } else if (drawingArrow) {
      const pt = getSvgPoint(e);
      drawingArrow.x2 = pt.x;
      drawingArrow.y2 = pt.y;
      layerPreview.innerHTML = "";
      layerPreview.appendChild(buildArrowElement(drawingArrow));
    }
  });

  window.addEventListener("pointerup", () => {
    panningStart = null;
    draggingTarget = null;
    if (didDragMove) {
      didDragMove = false;
      saveHistory();
    }
    if (drawingArrow) {
      const dist = Math.hypot(
        drawingArrow.x2 - drawingArrow.x1,
        drawingArrow.y2 - drawingArrow.y1,
      );
      if (dist >= 15) {
        drawingArrow.id = `arrow-${Date.now()}`;
        state.arrows.push(drawingArrow);
        renderArrows();
        renderStats();
        saveHistory();
      }
      layerPreview.innerHTML = "";
      drawingArrow = null;
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && document.activeElement.tagName !== "INPUT") {
      e.preventDefault();
      isSpaceHeld = true;
      pitchSvg.style.cursor = "grab";
    }
    if (
      (e.key === "Delete" || e.key === "Backspace") &&
      document.activeElement.tagName !== "INPUT"
    ) {
      if (state.selectedId) removeMarker(state.selectedId);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) restoreHistory(historyIndex + 1);
      else restoreHistory(historyIndex - 1);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      restoreHistory(historyIndex + 1);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      isSpaceHeld = false;
      panningStart = null;
      pitchSvg.style.cursor = "";
    }
  });

  renderAll();
  saveHistory();
})();
