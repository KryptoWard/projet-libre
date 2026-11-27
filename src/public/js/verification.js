const formulaire = document.querySelector("#verification-form");
const message = document.querySelector("#verification-message");
const bouton = formulaire?.querySelector('button[type="submit"]');
const titre = document.querySelector("#verification-title");
const etape = document.querySelector("#verification-step");
const lienConnexion = document.querySelector("#verification-login");
const jeton = new URLSearchParams(window.location.hash.slice(1)).get("token");

// Le clic du bouton confirme l’adresse ; ouvrir le mail ne consomme pas le lien.
if (jeton) window.history.replaceState(null, "", window.location.pathname);

if (formulaire && message && bouton) {
	if (!jeton) {
		document.body.classList.add("verification-error");
		etape.textContent = "Lien incomplet";
		titre.textContent = "Confirmation impossible";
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
				if (reponse.ok) {
					document.body.classList.add("verification-complete");
					etape.textContent = "Compte activé";
					titre.textContent = "Bienvenue dans Fight & Draw";
					formulaire.hidden = true;
					lienConnexion.hidden = false;
				} else {
					document.body.classList.add("verification-error");
					etape.textContent = "Lien invalide ou expiré";
					titre.textContent = "Confirmation impossible";
					formulaire.hidden = true;
				}
			} catch (_error) {
				document.body.classList.add("verification-error");
				etape.textContent = "Connexion impossible";
				titre.textContent = "Réessaie dans un instant";
				message.textContent = "Le serveur ne répond pas. Réessaie dans un instant.";
			} finally {
				bouton.disabled = false;
			}
		});
	}
}
