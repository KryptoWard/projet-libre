const prefsForm = document.querySelector("#prefs-form");
const prefsMessage = document.querySelector("#prefs-message");
const passwordForm = document.querySelector("#password-form");
const passwordMessage = document.querySelector("#password-message");
const logoutButton = document.querySelector("#logout-button");
const logoutMessage = document.querySelector("#logout-message");
const currentUsernameEl = document.querySelector("#current-username");
const moderationEntry = document.querySelector("#moderation-entry");

const prefSound = document.querySelector("#pref-sound");
const prefThemeLight = document.querySelector("#pref-theme-light");
const prefAutoRecenter = document.querySelector("#pref-auto-recenter");

if (moderationEntry) {
	// ce lien améliore la navigation, mais l'api vérifie toujours les droits staff.
    fetch("/api/moderation/me", { credentials: "same-origin", cache: "no-store" })
        .then((response) => {
            if (response.ok) moderationEntry.hidden = false;
        })
        .catch(() => {});
}

// charger les préférences sauvegardées dans le navigateur
let savedPrefs = {};
try {
    const preferences = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
    if (preferences && typeof preferences === "object" && !Array.isArray(preferences)) {
        savedPrefs = preferences;
    }
} catch (_error) {
    // une préférence illisible ne doit pas bloquer les actions du compte.
}

const authPromise = window.fdAuthReady || fetch("/api/auth/me", { credentials: "same-origin" })
    .then((reponse) => reponse.ok ? reponse.json() : null)
    .then((resultat) => resultat?.user || null)
    .catch(() => null);

authPromise.then((user) => {
    if (user?.username && currentUsernameEl) {
        currentUsernameEl.textContent = user.username;
    }
});

if (prefSound && typeof savedPrefs.sound === "boolean") prefSound.checked = savedPrefs.sound;
if (prefAutoRecenter && typeof savedPrefs.autoRecenter === "boolean") {
    prefAutoRecenter.checked = savedPrefs.autoRecenter;
}
if (prefThemeLight) {
    prefThemeLight.checked = savedPrefs.theme === "light";
    prefThemeLight.addEventListener("change", () => {
        if (prefThemeLight.checked) {
            document.documentElement.dataset.theme = "light";
        } else {
            delete document.documentElement.dataset.theme;
        }
    });
}

if (prefsForm && prefsMessage && prefSound) {
    prefsForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const preferences = {
            ...savedPrefs,
            sound: prefSound.checked,
            theme: prefThemeLight && prefThemeLight.checked ? "light" : "dark",
            autoRecenter: Boolean(prefAutoRecenter && prefAutoRecenter.checked),
        };

        try {
            localStorage.setItem("fd_preferences", JSON.stringify(preferences));
            savedPrefs = preferences;
            prefsMessage.classList.remove("form-message-error");
            prefsMessage.textContent = "Préférences enregistrées";
        } catch (_error) {
            prefsMessage.classList.add("form-message-error");
            prefsMessage.textContent = "Le navigateur n'a pas pu enregistrer les préférences.";
        }
        prefsMessage.hidden = false;
    });
}

// le serveur vérifie la session et le mot de passe actuel avant la modification.
if (passwordForm && passwordMessage) {
    const passwordButton = passwordForm.querySelector('button[type="submit"]');
    passwordForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        passwordMessage.hidden = true;
        passwordMessage.classList.remove("form-message-error");

        const formData = new FormData(passwordForm);
        const currentPassword = formData.get("currentPassword");
        const newPassword = formData.get("newPassword");
        const confirmNewPassword = formData.get("confirmNewPassword");

        if (newPassword !== confirmNewPassword) {
            passwordMessage.textContent = "Les deux nouveaux mots de passe ne correspondent pas.";
            passwordMessage.classList.add("form-message-error");
            passwordMessage.hidden = false;
            return;
        }
        const passwordLength = new TextEncoder().encode(newPassword).length;
        if (passwordLength < 10 || passwordLength > 72) {
            passwordMessage.textContent = "Le nouveau mot de passe doit faire entre 10 et 72 octets.";
            passwordMessage.classList.add("form-message-error");
            passwordMessage.hidden = false;
            return;
        }

        if (passwordButton) passwordButton.disabled = true;
        try {
            const response = await fetch("/api/auth/change-password", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const result = await response.json().catch(() => null);
            if (!result || typeof result.message !== "string") {
                passwordMessage.textContent = "Le serveur a renvoyé une réponse invalide. Réessaie plus tard.";
                passwordMessage.classList.add("form-message-error");
            } else {
                passwordMessage.textContent = result.message;
                passwordMessage.classList.toggle("form-message-error", !response.ok);
                if (response.ok) passwordForm.reset();
            }
        } catch (_error) {
            passwordMessage.textContent = "Le serveur ne répond pas. Réessaie dans un instant.";
            passwordMessage.classList.add("form-message-error");
        } finally {
            passwordMessage.hidden = false;
            if (passwordButton) passwordButton.disabled = false;
        }
    });
}

// Déconnexion
if (logoutButton && logoutMessage) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            const response = await fetch("/api/auth/logout", {
                method: "POST",
                credentials: "same-origin",
            });
            if (response.ok) {
                try {
                    sessionStorage.removeItem("fd_session_username");
                    sessionStorage.removeItem("fd_notif_popup_shown");
                } catch (_error) {}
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
