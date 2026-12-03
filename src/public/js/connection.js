const formInscription = document.querySelector("#signup-form");
const messageInscription = document.querySelector("#signup-message");
const boutonInscription = formInscription?.querySelector('button[type="submit"]');
const formConnexion = document.querySelector("#login-form");
const messageConnexion = document.querySelector("#login-message");
const boutonConnexion = formConnexion?.querySelector('button[type="submit"]');
const lienContinuer = document.querySelector("#login-continue");
const formMotDePasseOublie = document.querySelector("#forgot-password-form");
const messageMotDePasseOublie = document.querySelector("#forgot-password-message");
const boutonMotDePasseOublie = formMotDePasseOublie?.querySelector('button[type="submit"]');

const authPanels = Array.from(document.querySelectorAll(".auth-panels .auth-content"));
if (authPanels.length === 2) {
	let panneauActif = authPanels[1];

	function mettreEnAvant(cible) {
		authPanels.forEach((panneau) => {
			const estActif = panneau === cible;
			panneau.classList.toggle("is-focused", estActif);
			panneau.classList.toggle("is-dimmed", !estActif);
		});
	}

	mettreEnAvant(panneauActif);

	authPanels.forEach((panneau) => {
		panneau.addEventListener("mouseenter", () => {
			mettreEnAvant(panneau);
		});

		panneau.addEventListener("mouseleave", () => {
			mettreEnAvant(panneauActif);
		});

		panneau.addEventListener("focusin", () => {
			panneauActif = panneau;
			mettreEnAvant(panneau);
		});

		panneau.addEventListener("pointerdown", () => {
			panneauActif = panneau;
			mettreEnAvant(panneau);
		});
	});
}

let jetonCaptcha = "";
let widgetCaptcha;

function afficherMessage(element, texte, erreur = false) {
	element.textContent = texte;
	element.classList.toggle("form-message-error", erreur);
	element.hidden = false;
}

async function chargerCaptcha() {
	const configuration = await fetch("/api/config").then((reponse) => reponse.json());
	if (!configuration.turnstileSiteKey) {
		afficherMessage(messageInscription, "Le CAPTCHA n’est pas encore configuré sur le serveur.", true);
		return;
	}

	const script = document.createElement("script");
	script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
	script.async = true;
	script.defer = true;
	script.onload = () => {
		widgetCaptcha = window.turnstile.render("#turnstile-widget", {
			sitekey: configuration.turnstileSiteKey,
			callback: (token) => { jetonCaptcha = token; },
			"expired-callback": () => { jetonCaptcha = ""; },
			"error-callback": () => { jetonCaptcha = ""; },
		});
	};
	script.onerror = () => afficherMessage(messageInscription, "Le CAPTCHA n’a pas pu se charger. Réessaie.", true);
	document.head.append(script);
}

if (formInscription && messageInscription && boutonInscription) {
	chargerCaptcha().catch(() => afficherMessage(messageInscription, "Le CAPTCHA n’a pas pu se charger. Réessaie.", true));

	formInscription.addEventListener("submit", async (event) => {
		event.preventDefault();
		messageInscription.hidden = true;

		const donnees = new FormData(formInscription);
		const motDePasse = donnees.get("password");
		if (motDePasse !== donnees.get("password-confirm")) {
			afficherMessage(messageInscription, "Les deux mots de passe ne correspondent pas.", true);
			return;
		}
		if (!jetonCaptcha) {
			afficherMessage(messageInscription, "Termine la vérification anti-robot avant de continuer.", true);
			return;
		}

		boutonInscription.disabled = true;
		try {
			const reponse = await fetch("/api/auth/register", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					username: donnees.get("username"),
					email: donnees.get("email"),
					password: motDePasse,
					captchaToken: jetonCaptcha,
				}),
			});
			const resultat = await reponse.json();
			afficherMessage(messageInscription, resultat.message, !reponse.ok);
			if (reponse.ok) formInscription.reset();
		} catch (_error) {
			afficherMessage(messageInscription, "Le serveur ne répond pas. Réessaie dans un instant.", true);
		} finally {
			jetonCaptcha = "";
			if (widgetCaptcha) window.turnstile.reset(widgetCaptcha);
			boutonInscription.disabled = false;
		}
	});
}

if (formConnexion && messageConnexion && boutonConnexion) {
	formConnexion.addEventListener("submit", async (event) => {
		event.preventDefault();
		messageConnexion.hidden = true;

		const donnees = new FormData(formConnexion);
		boutonConnexion.disabled = true;
		let connexionReussie = false;

		try {
			const reponse = await fetch("/api/auth/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					email: donnees.get("email"),
					password: donnees.get("password"),
				}),
			});
			const resultat = await reponse.json().catch(() => null);
			if (!resultat || typeof resultat.message !== "string") {
				afficherMessage(messageConnexion, "Le serveur a renvoyé une réponse invalide. Réessaie plus tard.", true);
				return;
			}
			afficherMessage(messageConnexion, resultat.message, !reponse.ok);

			if (reponse.ok) {
				connexionReussie = true;
				boutonConnexion.textContent = "Connecté";
				if (lienContinuer) lienContinuer.hidden = false;

				const lienCompte = document.querySelector(".user-nav .nav-cta");
				if (resultat.user?.username) {
					try {
						sessionStorage.setItem("fd_session_username", resultat.user.username);
					} catch (_error) {}
					if (lienCompte) {
						lienCompte.textContent = resultat.user.username;
						lienCompte.href = "inventory.html";
						lienCompte.setAttribute("aria-label", `Profil de ${resultat.user.username}`);
					}
				}
			}
		} catch (_error) {
			afficherMessage(messageConnexion, "Le serveur ne répond pas. Réessaie dans un instant.", true);
		} finally {
			boutonConnexion.disabled = connexionReussie;
		}
	});
}

// le serveur répond de la même façon, que l'adresse soit connue ou non.
if (formMotDePasseOublie && messageMotDePasseOublie && boutonMotDePasseOublie) {
	formMotDePasseOublie.addEventListener("submit", async (event) => {
		event.preventDefault();
		messageMotDePasseOublie.hidden = true;
		boutonMotDePasseOublie.disabled = true;

		const donnees = new FormData(formMotDePasseOublie);
		try {
			const reponse = await fetch("/api/auth/forgot-password", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: donnees.get("email") }),
			});
			const resultat = await reponse.json().catch(() => null);
			if (!resultat || typeof resultat.message !== "string") {
				afficherMessage(messageMotDePasseOublie, "Le serveur a renvoyé une réponse invalide. Réessaie plus tard.", true);
				return;
			}
			afficherMessage(messageMotDePasseOublie, resultat.message, !reponse.ok);
			if (reponse.ok) formMotDePasseOublie.reset();
		} catch (_error) {
			afficherMessage(messageMotDePasseOublie, "Le serveur ne répond pas. Réessaie dans un instant.", true);
		} finally {
			boutonMotDePasseOublie.disabled = false;
		}
	});
}