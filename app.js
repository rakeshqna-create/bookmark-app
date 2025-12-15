(() => {
  const STORAGE_KEY = "bookmark_manager.v1";

  const state = {
    items: [],
    filters: { q: "", folderPath: [], tag: "", sortBy: "dateDesc" },
    selected: new Set(),
    dragEnabled: false,
    drag: { startId: null, overId: null }
  };

  const el = {
    search: document.getElementById("search"),
    exportBtn: document.getElementById("exportBtn"),
    exportHtmlBtn: document.getElementById("exportHtmlBtn"),
    toggleDragBtn: document.getElementById("toggleDragBtn"),
    importInput: document.getElementById("importInput"),
    form: document.getElementById("bookmarkForm"),
    id: document.getElementById("id"),
    title: document.getElementById("title"),
    url: document.getElementById("url"),
    folderPath: document.getElementById("folderPath"),
    tags: document.getElementById("tags"),
    notes: document.getElementById("notes"),
    dateAdded: document.getElementById("dateAdded"),
    favorite: document.getElementById("favorite"),
    resetBtn: document.getElementById("resetBtn"),
    deleteSelectedBtn: document.getElementById("deleteSelectedBtn"),
    selectAll: document.getElementById("selectAll"),
    tagBar: document.getElementById("tagBar"),
    tableBody: document.getElementById("tableBody"),
    folderTree: document.getElementById("folderTree")
  };

  // --- Initialization ---
  load();
  ensureOrderInitialized();
  renderAll();
  bindEvents();

  // --- Event bindings ---
  function bindEvents() {
    el.search.addEventListener("input", (e) => {
      state.filters.q = e.target.value.trim().toLowerCase();
      renderList();
    });

    el.exportBtn.addEventListener("click", exportJSON);
    el.exportHtmlBtn.addEventListener("click", exportHTML);
    el.toggleDragBtn.addEventListener("click", toggleDragMode);
    el.importInput.addEventListener("change", importJSON);

    el.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const item = collectForm();
      if (!isValidUrl(item.url)) {
        alert("Please enter a valid URL starting with http(s).");
        return;
      }
      if (item.id) {
        const idx = state.items.findIndex((x) => x.id === item.id);
        if (idx >= 0) {
          item.order = state.items[idx].order ?? idx;
          state.items[idx] = item;
        }
      } else {
        item.id = uid();
        item.dateAdded = item.dateAdded || new Date().toISOString().slice(0, 10);
        item.order = nextOrder();
        state.items.push(item);
      }
      save();
      resetForm();
      renderAll();
    });

    el.resetBtn.addEventListener("click", () => resetForm());

    el.deleteSelectedBtn.addEventListener("click", () => {
      if (!state.selected.size) return;
      if (!confirm(`Delete ${state.selected.size} bookmark(s)?`)) return;
      state.items = state.items.filter((x) => !state.selected.has(x.id));
      state.selected.clear();
      save();
      renderAll();
    });

    el.selectAll.addEventListener("change", (e) => {
      if (e.target.checked) {
        visibleItems().forEach((x) => state.selected.add(x.id));
      } else {
        state.selected.clear();
      }
      renderList();
      updateBulkState();
    });
  }

  // --- Helpers ---
  function toggleDragMode() {
    state.dragEnabled = !state.dragEnabled;
    el.toggleDragBtn.textContent = state.dragEnabled ? "Done reordering" : "Reorder";
    renderList();
  }

  function collectForm() {
    return {
      id: el.id.value || "",
      title: el.title.value.trim(),
      url: el.url.value.trim(),
      folderPath: parseFolderPath(el.folderPath.value),
      tags: el.tags.value.split(",").map((t) => t.trim()).filter(Boolean),
      notes: el.notes.value.trim(),
      dateAdded: el.dateAdded.value || "",
      favorite: el.favorite.checked,
      order: undefined
    };
  }

  function parseFolderPath(input) {
    return input.split("/").map(s => s.trim()).filter(Boolean);
  }

  function resetForm() {
    el.form.reset();
    el.id.value = "";
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state.items = raw ? JSON.parse(raw) : sampleData();
    } catch {
      state.items = sampleData();
    }
  }

  function ensureOrderInitialized() {
    state.items.forEach((x, i) => {
      if (typeof x.order !== "number") x.order = i;
    });
    save();
  }

  function nextOrder() {
    return state.items.length ? Math.max(...state.items.map((x) => x.order ?? 0)) + 1 : 0;
  }

  function sampleData() {
    const today = new Date().toISOString().slice(0, 10);
    return [
      { id: uid(), title: "Gmail", url: "https://mail.google.com", folderPath: ["Work"], tags: ["email","google"], notes: "Work email", dateAdded: today, favorite: false, order: 0 },
      { id: uid(), title: "Docs", url: "https://docs.google.com", folderPath: ["Work"], tags: ["documents","google"], notes: "Shared docs", dateAdded: today, favorite: false, order: 1 },
      { id: uid(), title: "YouTube", url: "https://www.youtube.com", folderPath: ["Personal"], tags: ["video","entertainment"], notes: "Watch later", dateAdded: today, favorite: true, order: 2 },
      { id: uid(), title: "Hacker News", url: "https://news.ycombinator.com", folderPath: ["Reading"], tags: ["tech","news"], notes: "Daily tech news", dateAdded: today, favorite: false, order: 3 }
    ];
  }

  function uid() {
    return crypto.randomUUID?.() || String(Math.random()).slice(2);
  }

  // --- Rendering ---
  function renderAll() {
    renderTagBar();
    renderFolderTree();
    renderList();
    updateBulkState();
  }

  function renderTagBar() {
    const tagCounts = {};
    state.items.flatMap((x) => x.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; });
    const tags = Object.keys(tagCounts).sort();
    el.tagBar.innerHTML = tags.map(t => `<span class="tag ${state.filters.tag === t ? "active" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)} (${tagCounts[t]})</span>`).join("");
    Array.from(el.tagBar.querySelectorAll(".tag")).forEach(tagEl => {
      tagEl.addEventListener("click", () => {
        const t = tagEl.dataset.tag;
        state.filters.tag = state.filters.tag === t ? "" : t;
        renderList();
      });
    });
  }

  function buildFolderTree(items) {
    const root = {};
    items.forEach(item => {
      let node = root;
      (item.folderPath || []).forEach(level => {
        if (!node[level]) node[level] = {};
        node = node[level];
      });
      if (!node._items) node._items = [];
      node._items.push(item);
    });
    return root;
  }

  function renderFolderTree() {
    const tree = buildFolderTree(state.items);
    el.folderTree.innerHTML = renderNode(tree, []);
    // Bind toggles
    el.folderTree.querySelectorAll(".toggle").forEach(toggle => {
      toggle.addEventListener("click", () => {
        const li = toggle.parentElement;
        li.classList.toggle("collapsed");
        toggle.textContent = li.classList.contains("collapsed") ? "▶" : "▼";
      });
    });
    el.folderTree.querySelectorAll("li[data-path]").forEach(li => {
      li.addEventListener("click", (e) => {
        if (e.target.classList.contains("toggle")) return;
        state.filters.folderPath = li.dataset.path.split("/");
        renderList();
      });
    });
  }

  function renderNode(node, path) {
    let html = "";
    Object.keys(node).filter(k => k !== "_items").sort().forEach(folder => {
      const subPath = [...path, folder];
      const hasChildren = Object.keys(node[folder]).length > 0;
      html += `<li data-path="${subPath.join("/")}" class="folder">
        ${hasChildren ? '<span class="toggle">▶</span>' : ''}
        ${escapeHtml(folder)}
        <ul>${renderNode(node[folder], subPath)}</ul>
      </li>`;
    });
    return html;
  }

  function renderList() {
    const items = visibleItems();
    const favs = items.filter(x =>