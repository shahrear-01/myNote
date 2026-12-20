const pageName = location.pathname.split("/").pop();
const protectedPage = location.pathname.startsWith("/pages/");
if (protectedPage && !API.token()) location.replace("/login.html");

const navItems = [
  ["dashboard.html","▦","Dashboard"],["notes.html","▤","All notes"],
  ["pinned.html","☆","Pinned"],["archive.html","▱","Archive"],
  ["categories.html","▣","Categories"],["settings.html","⚙","Settings"]
];
const activePage = pageName || "dashboard.html";
const shell = document.getElementById("appShell");
if (shell) {
  const user = JSON.parse(localStorage.getItem("myNotesUser") || "{}");
  shell.innerHTML = `
    <div class="app-layout">
      <aside class="sidebar">
        <a class="brand" href="/pages/dashboard.html">myNotes<span>.</span></a>
        <div class="side-label">Workspace</div>
        <nav class="side-nav">${navItems.map(([href,icon,label]) =>
          `<a class="${activePage===href?"active":""}" href="/pages/${href}"><span class="ico">${icon}</span>${label}</a>`).join("")}</nav>
        <div class="sidebar-bottom"><div class="user-mini">${escapeHTML(user.name || "My account")}<small>${escapeHTML(user.email || "")}</small></div><button class="logout-btn" id="logoutBtn">Log out ↗</button></div>
      </aside>
      <main class="main-content" id="pageContent"></main>
    </div>`;
  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("myNotesToken"); localStorage.removeItem("myNotesUser"); location.href="/login.html";
  });
}
