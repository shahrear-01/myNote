const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const message = document.getElementById("formMessage");
if (loginForm) loginForm.addEventListener("submit", async event => {
  event.preventDefault(); message.textContent = "";
  try {
    const result = await API.post("/api/auth/login", {
      email: document.getElementById("email").value,
      password: document.getElementById("password").value
    });
    localStorage.setItem("myNotesToken", result.token);
    localStorage.setItem("myNotesUser", JSON.stringify(result.user));
    location.href = "/pages/dashboard.html";
  } catch (error) { message.textContent = error.message; }
});
if (registerForm) registerForm.addEventListener("submit", async event => {
  event.preventDefault(); message.textContent = "";
  try {
    await API.post("/api/auth/register", {
      name: document.getElementById("name").value,
      email: document.getElementById("email").value,
      password: document.getElementById("password").value
    });
    message.className = "form-message success";
    message.textContent = "Account created. Redirecting to login...";
    setTimeout(() => location.href = "/login.html", 900);
  } catch (error) { message.textContent = error.message; }
});
