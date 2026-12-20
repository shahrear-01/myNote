(async function () {
  const root = document.getElementById("pageContent");
  if (!root) return;

  try {
    // Load user information
    const data = await API.get("/api/auth/me");
    const u = data.user;

    const savedView = localStorage.getItem("myNotesView") || "grid";
    const savedSort = localStorage.getItem("myNotesSort") || "newest";

    // Display Settings page
    root.innerHTML = `
      <header class="page-heading">
        <h1>Settings</h1>
        <p>Manage your account and application preferences.</p>
      </header>

      <!-- Profile Information -->
      <section class="panel" style="max-width:650px">
        <h2>Profile Information</h2>
        <p class="muted">Update your personal details.</p>

        <form id="profileForm">
          <div class="field">
            <label for="profileName">Name</label>
            <input
              id="profileName"
              type="text"
              required
              value="${escapeHTML(u.name)}"
            >
          </div>

          <div class="field">
            <label for="profileEmail">Email</label>
            <input
              id="profileEmail"
              type="email"
              required
              value="${escapeHTML(u.email)}"
            >
          </div>

          <button type="submit" class="btn">
            Save Changes
          </button>

          <p id="settingsMessage" class="muted"></p>
        </form>
      </section>

      <!-- Application Preferences -->
      <section class="panel" style="max-width:650px;margin-top:20px">
        <h2>Application Preferences</h2>
        <p class="muted">Customize your notes experience.</p>

        <div class="field">
          <label for="defaultView">Default Note View</label>
          <select id="defaultView">
            <option value="grid" ${savedView === "grid" ? "selected" : ""}>
              Grid View
            </option>
            <option value="list" ${savedView === "list" ? "selected" : ""}>
              List View
            </option>
          </select>
        </div>

        <div class="field">
          <label for="defaultSort">Default Sort Order</label>
          <select id="defaultSort">
            <option value="newest" ${savedSort === "newest" ? "selected" : ""}>
              Newest First
            </option>
            <option value="oldest" ${savedSort === "oldest" ? "selected" : ""}>
              Oldest First
            </option>
            <option value="alphabetical" ${savedSort === "alphabetical" ? "selected" : ""}>
              Alphabetical
            </option>
          </select>
        </div>

        <button type="button" class="btn" id="savePreferences">
          Save Preferences
        </button>

        <p id="preferenceMessage" class="muted"></p>
      </section>

      <!-- Account -->
      <section class="panel" style="max-width:650px;margin-top:20px">
        <h2>Account</h2>
        <p class="muted">Sign out of your myNotes account.</p>

        <button type="button" class="btn btn-danger" id="logoutButton">
          Logout
        </button>
      </section>
    `;

    // Update Profile
    document.getElementById("profileForm")
      .addEventListener("submit", async function (e) {
        e.preventDefault();

        const message = document.getElementById("settingsMessage");

        try {
          const updated = await API.put("/api/auth/profile", {
            name: document.getElementById("profileName").value.trim(),
            email: document.getElementById("profileEmail").value.trim()
          });

          localStorage.setItem(
            "myNotesUser",
            JSON.stringify(updated.user)
          );

          message.textContent = "Profile updated successfully.";
          showToast("Profile updated");

        } catch (err) {
          message.textContent = err.message;
          showToast(err.message);
        }
      });

    // Save Preferences
    document.getElementById("savePreferences")
      .addEventListener("click", function () {
        const view = document.getElementById("defaultView").value;
        const sort = document.getElementById("defaultSort").value;

        localStorage.setItem("myNotesView", view);
        localStorage.setItem("myNotesSort", sort);

        document.getElementById("preferenceMessage").textContent =
          "Preferences saved successfully.";

        showToast("Preferences saved");
      });

    // Logout
    document.getElementById("logoutButton")
      .addEventListener("click", function () {
        if (confirm("Are you sure you want to logout?")) {
          localStorage.removeItem("myNotesToken");
          localStorage.removeItem("myNotesUser");

          // Redirect to the correct login page
          window.location.href = "/login.html";
        }
      });

  } catch (err) {
    root.innerHTML = `
      <div class="empty-state">
        ${escapeHTML(err.message)}
      </div>
    `;
  }
})();