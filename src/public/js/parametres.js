const prefsForm = document.querySelector("#prefs-form");
const prefsMessage = document.querySelector("#prefs-message");
const logoutButton = document.querySelector("#logout-button");
const logoutMessage = document.querySelector("#logout-message");

const prefGrid = document.querySelector("#pref-grid");
const prefSound = document.querySelector("#pref-sound");
const prefAuthor = document.querySelector("#pref-author");

// charger les préférences sauvegardées dans le navigateur
const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
if (typeof savedPrefs.grid === "boolean") prefGrid.checked = savedPrefs.grid;
if (typeof savedPrefs.sound === "boolean") prefSound.checked = savedPrefs.sound;
if (typeof savedPrefs.author === "boolean") prefAuthor.checked = savedPrefs.author;

if (prefsForm && prefsMessage) {
    prefsForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const preferences = {
            grid: prefGrid.checked,
            sound: prefSound.checked,
            author: prefAuthor.checked,
        };

        localStorage.setItem("fd_preferences", JSON.stringify(preferences));
        prefsMessage.textContent = "Préférences enregistrées";
        prefsMessage.hidden = false;
    });
}

// Déconnexion
if (logoutButton && logoutMessage) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            const response = await fetch("/api/auth/logout", { method: "POST" });
            if (response.ok) {
                window.location.href = "connection.html";
                return;
            }
            logoutMessage.textContent = "Impossible de te déconnecter pour le moment";
            logoutMessage.classList.add("form-message-error");
            logoutMessage.hidden = false;
        } catch (_error) {
            logoutMessage.textContent = "Le serveur ne répond pas";
            logoutMessage.classList.add("form-message-error");
            logoutMessage.hidden = false;
        } finally {
            logoutButton.disabled = false;
        }
    });
}