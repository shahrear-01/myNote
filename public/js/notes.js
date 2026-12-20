(async function () {
  const content = document.getElementById("pageContent");

  if (!content || ["categories.html", "settings.html"].includes(pageName)) return;

  const mode = pageName.replace(".html", "");
  let notes = [];
  let categories = [];
  let view = localStorage.getItem("myNotesView") || "grid";
  let editingId = null;
  let pendingDeleteId = null;

  const titleMap = {
    dashboard: "Dashboard",
    notes: "All notes",
    pinned: "Pinned notes",
    archive: "Archived notes"
  };

  try {
    const [noteData, catData] = await Promise.all([
      API.get("/api/notes"),
      API.get("/api/categories")
    ]);

    notes = noteData.notes;
    categories = catData.categories;
  } catch (error) {
    content.innerHTML = `<div class="empty-state">${escapeHTML(error.message)}</div>`;
    return;
  }

  content.innerHTML = `
    <header class="topbar">
      <div>
        <h1>${titleMap[mode] || "Notes"}</h1>
        <p>Your ideas, all in one place.</p>
      </div>

      <div class="top-actions">
        <input class="search" id="searchBox" placeholder="Search notes...">
        ${mode === "dashboard" || mode === "notes" ? '<button class="btn" id="newNote">＋ New note</button>' : ""}
      </div>
    </header>

    ${mode === "dashboard" ? `
      <section class="welcome">
        <h2>Welcome back${JSON.parse(localStorage.getItem("myNotesUser") || "{}").name
          ? ", " + escapeHTML(JSON.parse(localStorage.getItem("myNotesUser") || "{}").name.split(" ")[0])
          : ""}.</h2>
        <p>A clear mind starts with an organized space.</p>
      </section>

      <section class="stats">
        <div class="stat">
          <strong id="totalStat">0</strong>
          <span>Active notes</span>
        </div>
        <div class="stat">
          <strong id="pinnedStat">0</strong>
          <span>Pinned notes</span>
        </div>
        <div class="stat">
          <strong id="archiveStat">0</strong>
          <span>Archived notes</span>
        </div>
      </section>
    ` : ""}

    <div class="toolbar">
      <h2>${mode === "pinned" ? "Your pinned notes" : mode === "archive" ? "Your archive" : "Your notes"}</h2>

      <div class="toolbar-controls">
        <select id="sortSelect">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="az">A–Z</option>
        </select>

        <button class="view-btn ${view === "grid" ? "active" : ""}" data-view="grid">Grid</button>
        <button class="view-btn ${view === "list" ? "active" : ""}" data-view="list">List</button>
      </div>
    </div>

    ${mode === "dashboard" ? `
      <div class="filter-row" id="filters">
        <button class="filter-chip active" data-category="all">All</button>
        ${categories.map(c => `
          <button class="filter-chip" data-category="${c.id}">
            ${escapeHTML(c.name)}
          </button>
        `).join("")}
      </div>
    ` : ""}

    <section class="notes-grid ${view === "list" ? "list-view" : ""}" id="notesGrid"></section>

    <div class="empty-state" id="emptyState" hidden>
      <h3>Nothing here yet</h3>
      <p>Your notes will appear here when you create them.</p>
      ${mode === "dashboard" || mode === "notes" ? '<button class="btn" id="emptyNew">Create a note</button>' : ""}
    </div>

    <!-- Create / Edit Note Modal -->
    <div class="modal-backdrop" id="noteModal">
      <div class="modal">
        <div class="modal-head">
          <h2 id="modalTitle">New note</h2>
          <button class="x-btn" data-close>×</button>
        </div>

        <form id="noteForm">
          <div class="field">
            <label for="noteTitle">Title</label>
            <input id="noteTitle" maxlength="180" required placeholder="Give your note a title">
          </div>

          <div class="field">
            <label for="noteCategory">Category</label>
            <select id="noteCategory" required>
              ${categories.map(c => `
                <option value="${c.id}">${escapeHTML(c.name)}</option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label for="noteContent">Content</label>
            <textarea id="noteContent" placeholder="Write something..."></textarea>
          </div>

          <div class="modal-actions">
            <button type="button" class="secondary-btn" data-close>Cancel</button>
            <button class="btn" type="submit">Save note</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Preview Note Modal -->
    <div class="modal-backdrop" id="previewModal">
      <div class="modal">
        <div class="modal-head">
          <h2 id="previewTitle"></h2>
          <button class="x-btn" data-close>×</button>
        </div>

        <div class="preview-info">
          <span class="tag" id="previewCategory"></span>
          <span id="previewDate"></span>
        </div>

        <div class="preview-content" id="previewContent"></div>
      </div>
    </div>

    <!-- Custom Delete Confirmation Modal -->
    <div class="modal-backdrop" id="deleteModal">
      <div class="modal delete-modal">
        <div class="delete-icon">!</div>

        <h2>Delete this note?</h2>

        <p>
          Are you sure you want to permanently delete this note?
          This action cannot be undone.
        </p>

        <div class="modal-actions">
          <button type="button" class="secondary-btn" id="cancelDelete">
            Cancel
          </button>

          <button type="button" class="delete-confirm-btn" id="confirmDelete">
            Delete Note
          </button>
        </div>
      </div>
    </div>
  `;

  // Main elements
  const grid = document.getElementById("notesGrid");
  const noteModal = document.getElementById("noteModal");
  const previewModal = document.getElementById("previewModal");
  const deleteModal = document.getElementById("deleteModal");

  const dateText = value => value ? new Date(value).toLocaleString() : "";

  // Filter and sort notes
  function visibleNotes() {
    let list = notes.filter(n =>
      mode === "archive"
        ? n.archived
        : mode === "pinned"
          ? n.pinned && !n.archived
          : !n.archived
    );

    const query = document.getElementById("searchBox").value.toLowerCase().trim();

    if (query) {
      list = list.filter(n =>
        (n.title + " " + n.content + " " + n.category).toLowerCase().includes(query)
      );
    }

    const selected = document.querySelector("#filters .active")?.dataset.category;

    if (selected && selected !== "all") {
      list = list.filter(n => String(n.categoryId) === selected);
    }

    const sort = document.getElementById("sortSelect").value;

    list.sort((a, b) =>
      sort === "az"
        ? a.title.localeCompare(b.title)
        : sort === "oldest"
          ? new Date(a.createdAt) - new Date(b.createdAt)
          : new Date(b.updatedAt) - new Date(a.updatedAt)
    );

    return list;
  }

  // Display notes
  function render() {
    const list = visibleNotes();

    grid.classList.toggle("list-view", view === "list");

    grid.innerHTML = list.map(n => `
      <article class="note-card">
        <div class="note-card-head">
          <span class="tag">${escapeHTML(n.category || "Others")}</span>
          ${n.pinned ? '<span class="pin-mark">◆</span>' : ""}
        </div>

        <h3>${escapeHTML(n.title)}</h3>
        <p>${escapeHTML(n.content)}</p>

        <div class="note-meta">
          Updated ${escapeHTML(dateText(n.updatedAt))}
        </div>

        <div class="note-actions">
          <button data-action="view" data-id="${n.id}">View</button>

          ${!n.archived ? `
            <button data-action="edit" data-id="${n.id}">Edit</button>
            <button data-action="pin" data-id="${n.id}">
              ${n.pinned ? "Unpin" : "Pin"}
            </button>
            <button data-action="archive" data-id="${n.id}">Archive</button>
          ` : `
            <button data-action="restore" data-id="${n.id}">Restore</button>
          `}

          <button class="danger" data-action="delete" data-id="${n.id}">
            Delete
          </button>
        </div>
      </article>
    `).join("");

    document.getElementById("emptyState").hidden = list.length > 0;

    const active = notes.filter(n => !n.archived);

    if (document.getElementById("totalStat")) {
      document.getElementById("totalStat").textContent = active.length;
    }

    if (document.getElementById("pinnedStat")) {
      document.getElementById("pinnedStat").textContent =
        active.filter(n => n.pinned).length;
    }

    if (document.getElementById("archiveStat")) {
      document.getElementById("archiveStat").textContent =
        notes.filter(n => n.archived).length;
    }
  }

  // Refresh notes
  async function refresh() {
    const data = await API.get("/api/notes");
    notes = data.notes;
    render();
  }

  // Open create / edit modal
  function openEdit(note) {
    editingId = note?.id || null;

    document.getElementById("modalTitle").textContent =
      note ? "Edit note" : "New note";

    document.getElementById("noteTitle").value = note?.title || "";
    document.getElementById("noteContent").value = note?.content || "";

    document.getElementById("noteCategory").value =
      note?.categoryId || categories[0]?.id || "";

    noteModal.classList.add("open");
  }

  // New note buttons
  document.getElementById("newNote")?.addEventListener("click", () => openEdit(null));
  document.getElementById("emptyNew")?.addEventListener("click", () => openEdit(null));

  // Close regular modals
  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      noteModal.classList.remove("open");
      previewModal.classList.remove("open");
    });
  });

  [noteModal, previewModal].forEach(modal => {
    modal.addEventListener("click", e => {
      if (e.target === modal) {
        modal.classList.remove("open");
      }
    });
  });

  // Create or update note
  document.getElementById("noteForm").addEventListener("submit", async e => {
    e.preventDefault();

    const body = {
      title: document.getElementById("noteTitle").value.trim(),
      content: document.getElementById("noteContent").value,
      categoryId: Number(document.getElementById("noteCategory").value)
    };

    try {
      if (editingId) {
        await API.put(`/api/notes/${editingId}`, body);
      } else {
        await API.post("/api/notes", body);
      }

      noteModal.classList.remove("open");
      await refresh();

      showToast(editingId ? "Note updated" : "Note created");
    } catch (error) {
      showToast(error.message);
    }
  });

  // Cancel delete
  document.getElementById("cancelDelete").addEventListener("click", () => {
    deleteModal.classList.remove("open");
    pendingDeleteId = null;
  });

  // Close delete modal when clicking outside
  deleteModal.addEventListener("click", e => {
    if (e.target === deleteModal) {
      deleteModal.classList.remove("open");
      pendingDeleteId = null;
    }
  });

  // Confirm note deletion
  document.getElementById("confirmDelete").addEventListener("click", async () => {
    if (pendingDeleteId === null) return;

    const id = pendingDeleteId;
    const button = document.getElementById("confirmDelete");

    button.disabled = true;
    button.textContent = "Deleting...";

    try {
      await API.delete(`/api/notes/${id}`);

      deleteModal.classList.remove("open");
      pendingDeleteId = null;

      await refresh();

      showToast("Note deleted successfully");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Delete Note";
    }
  });

  // Note card actions
  grid.addEventListener("click", async e => {
    const button = e.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;
    const note = notes.find(n => String(n.id) === id);

    try {
      if (action === "view") {
        document.getElementById("previewTitle").textContent = note.title;
        document.getElementById("previewCategory").textContent = note.category || "Others";
        document.getElementById("previewDate").textContent =
          "Updated " + dateText(note.updatedAt);
        document.getElementById("previewContent").textContent = note.content;

        previewModal.classList.add("open");
        return;
      }

      if (action === "edit") {
        openEdit(note);
        return;
      }

      if (action === "delete") {
        pendingDeleteId = id;
        deleteModal.classList.add("open");
        return;
      }

      if (action === "pin") {
        await API.patch(`/api/notes/${id}/pin`);
      }

      if (action === "archive") {
        await API.patch(`/api/notes/${id}/archive`);
      }

      if (action === "restore") {
        await API.patch(`/api/notes/${id}/restore`);
      }

      await refresh();
      showToast("Note updated");

    } catch (error) {
      showToast(error.message);
    }
  });

  // Search notes
  document.getElementById("searchBox").addEventListener("input", render);

  // Sort notes
  document.getElementById("sortSelect").addEventListener("change", render);

  // Grid / List view
  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      view = button.dataset.view;
      localStorage.setItem("myNotesView", view);

      document.querySelectorAll("[data-view]").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      render();
    });
  });

  // Category filters
  document.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-category]").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      render();
    });
  });

  // Initial display
  render();

})();