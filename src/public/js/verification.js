const formulaire = document.querySelector("#verification-form");
const message = document.querySelector("#verification-message");
const bouton = formulaire?.querySelector('button[type="submit"]');
const jeton = new URLSearchParams(window.location.hash.slice(1)).get("token");

// Le clic du bouton confirme l’adresse ; ouvrir le mail ne consomme pas le lien.
if (jeton) window.history.replaceState(null, "", window.location.pathname);

if (formulaire && message && bouton) {
	if (!jeton) {
		message.textContent = "Le lien de confirmation est incomplet.";
		formulaire.hidden = true;
	} else {
		formulaire.addEventListener("submit", async (event) => {
			event.preventDefault();
			bouton.disabled = true;
			try {
				const reponse = await fetch("/api/auth/verify-email", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ token: jeton }),
				});
				const resultat = await reponse.json();
				message.textContent = resultat.message;
				if (reponse.ok) formulaire.hidden = true;
			} catch (_error) {
				message.textContent = "Le serveur ne répond pas. Réessaie dans un instant.";
			} finally {
				bouton.disabled = false;
			}
		});
	}
}
