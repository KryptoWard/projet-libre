const form = document.querySelector("#reset-password-form");
const message = document.querySelector("#reset-password-message");
const bouton = form?.querySelector('button[type="submit"]');
const titre = document.querySelector("#reset-password-title");
const etape = document.querySelector("#reset-password-step");
const lienConnexion = document.querySelector("#reset-password-login");
const jeton = new URLSearchParams(window.location.hash.slice(1)).get("token");

// le jeton reste dans le fragment du lien et n'est pas renvoyé dans les requêtes de page.
if (jeton) window.history.replaceState(null, "", window.location.pathname + window.location.search);

if (form && message && bouton) {
	if (!jeton) {
		document.body.classList.add("verification-error");
		etape.textContent = "Lien incomplet";
		titre.textContent = "Réinitialisation impossible";
		message.textContent = "Le lien de réinitialisation est incomplet.";
		form.hidden = true;
		lienConnexion.hidden = false;
	} else {
		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			const donnees = new FormData(form);
			const motDePasse = donnees.get("password");
			const confirmation = donnees.get("password-confirm");

			// ces vérifications donnent un retour immédiat avant l'envoi au serveur.
			if (motDePasse !== confirmation) {
				message.textContent = "Les deux mots de passe ne correspondent pas.";
				return;
			}
			const longueur = new TextEncoder().encode(motDePasse).length;
			if (longueur < 10 || longueur > 72) {
				message.textContent = "Le mot de passe doit faire entre 10 et 72 octets.";
				return;
			}

			bouton.disabled = true;
			try {
				const reponse = await fetch("/api/auth/reset-password", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ token: jeton, password: motDePasse }),
				});
				const resultat = await reponse.json().catch(() => null);
				if (!resultat || typeof resultat.message !== "string") {
					message.textContent = "Le serveur a renvoyé une réponse invalide. Réessaie plus tard.";
					return;
				}
				message.textContent = resultat.message;
				if (reponse.ok) {
					document.body.classList.add("verification-complete");
					etape.textContent = "Mot de passe modifié";
					titre.textContent = "Tu peux te reconnecter";
					form.hidden = true;
					lienConnexion.hidden = false;
				} else if (reponse.status === 400) {
					// une réponse 400 indique ici que le jeton est invalide ou expiré.
					document.body.classList.add("verification-error");
					etape.textContent = "Lien invalide ou expiré";
					titre.textContent = "Réinitialisation impossible";
					form.hidden = true;
					lienConnexion.hidden = false;
				}
			} catch (_error) {
				message.textContent = "Le serveur ne répond pas. Réessaie dans un instant.";
			} finally {
				bouton.disabled = false;
			}
		});
	}
}
