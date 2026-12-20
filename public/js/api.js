const API = {
  token: () => localStorage.getItem("myNotesToken"),
  async request(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (this.token()) headers.Authorization = `Bearer ${this.token()}`;
    const response = await fetch(path, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) {
        localStorage.removeItem("myNotesToken");
        localStorage.removeItem("myNotesUser");
      }
      throw new Error(data.error || "Something went wrong.");
    }
    return data;
  },
  get: path => API.request(path),
  post: (path, body) => API.request(path, { method: "POST", body: JSON.stringify(body) }),
  put: (path, body) => API.request(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: path => API.request(path, { method: "PATCH" }),
  delete: path => API.request(path, { method: "DELETE" })
};
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
}
function showToast(message) {
  let toast = document.querySelector(".toast");
  if (!toast) { toast = document.createElement("div"); toast.className = "toast"; document.body.appendChild(toast); }
  toast.textContent = message;
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.remove(), 2600);
}
