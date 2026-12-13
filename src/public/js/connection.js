const formInscription = document.querySelector("#signup-form");
const messageInscription = document.querySelector("#signup-message");
const banniereSuccesInscription = document.querySelector("#signup-success-banner");
const detailSuccesInscription = document.querySelector("#signup-success-detail");
const boutonInscription = formInscription?.querySelector('button[type="submit"]');
const formConnexion = document.querySelector("#login-form");
const messageConnexion = document.querySelector("#login-message");
const boutonConnexion = formConnexion?.querySelector('button[type="submit"]');
const lienContinuer = document.querySelector("#login-continue");
const formMotDePasseOublie = document.querySelector("#forgot-password-form");
const messageMotDePasseOublie = document.querySelector("#forgot-password-message");
const boutonMotDePasseOublie = formMotDePasseOublie?.querySelector('button[type="submit"]');

function destinationApresConnexion() {
	const parametres = new URLSearchParams(window.location.search);
	const codeParticipant = parametres.get("participantId") || "";
	if (parametres.get("usabilityTest") === "1" && /^[A-Za-z0-9_-]{1,12}$/.test(codeParticipant)) {
		return `accueil.html?usabilityTest=1&participantId=${encodeURIComponent(codeParticipant.toUpperCase())}`;
	}
	return "accueil.html";
}

const authPanels = Array.from(document.querySelectorAll(".auth-panels .auth-content"));
if (authPanels.length === 2) {
	let panneauActif = document.querySelector("#login-panel") || authPanels[0];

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
	const champPseudo = formInscription.querySelector("#signup-username");
	const champEmail = formInscription.querySelector("#signup-email");
	const champMotDePasse = formInscription.querySelector("#signup-password");
	const champConfirmation = formInscription.querySelector("#signup-password-confirm");
	const aidePseudo = document.querySelector("#signup-username-hint");
	const aideEmail = document.querySelector("#signup-email-hint");
	const aideMotDePasse = document.querySelector("#signup-password-hint");
	const aideConfirmation = document.querySelector("#signup-password-confirm-hint");

	const REGEX_PSEUDO = /^[\p{L}\p{N}_-]{3,24}$/u;
	const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

	function definirEtatAide(element, valeur, estValide) {
		if (!element) return;
		if (!valeur) {
			element.classList.remove("is-valid", "is-invalid");
			return;
		}
		element.classList.toggle("is-valid", estValide);
		element.classList.toggle("is-invalid", !estValide);
	}

	function verifierPseudo(valeur) {
		const propre = String(valeur || "").trim();
		return REGEX_PSEUDO.test(propre);
	}

	function verifierEmail(valeur) {
		const propre = String(valeur || "").trim().toLowerCase();
		return propre.length <= 254 && REGEX_EMAIL.test(propre);
	}

	function verifierMotDePasse(valeur) {
		const octets = new TextEncoder().encode(String(valeur || "")).length;
		return octets >= 10 && octets <= 72;
	}

	function mettreAJourAidesInscription() {
		const pseudo = champPseudo?.value || "";
		const email = champEmail?.value || "";
		const mdp = champMotDePasse?.value || "";
		const confirm = champConfirmation?.value || "";

		definirEtatAide(aidePseudo, pseudo.trim(), verifierPseudo(pseudo));
		definirEtatAide(aideEmail, email.trim(), verifierEmail(email));
		definirEtatAide(aideMotDePasse, mdp, verifierMotDePasse(mdp));
		definirEtatAide(aideConfirmation, confirm, Boolean(mdp) && confirm === mdp);
	}

	champPseudo?.addEventListener("input", mettreAJourAidesInscription);
	champEmail?.addEventListener("input", mettreAJourAidesInscription);
	champMotDePasse?.addEventListener("input", mettreAJourAidesInscription);
	champConfirmation?.addEventListener("input", mettreAJourAidesInscription);

	chargerCaptcha().catch(() => afficherMessage(messageInscription, "Le CAPTCHA n’a pas pu se charger. Réessaie.", true));

	formInscription.addEventListener("submit", async (event) => {
		event.preventDefault();
		messageInscription.hidden = true;
		if (banniereSuccesInscription) banniereSuccesInscription.hidden = true;

		const donnees = new FormData(formInscription);
		const pseudo = String(donnees.get("username") || "").trim();
		const email = String(donnees.get("email") || "").trim().toLowerCase();
		const motDePasse = String(donnees.get("password") || "");
		const confirmation = String(donnees.get("password-confirm") || "");

		mettreAJourAidesInscription();

		if (!verifierPseudo(pseudo)) {
			afficherMessage(messageInscription, "Le pseudo doit faire de 3 à 24 caractères (lettres, chiffres, - et _ uniquement, sans espace).", true);
			champPseudo?.focus();
			return;
		}
		if (!verifierEmail(email)) {
			afficherMessage(messageInscription, "Indique une adresse e-mail valide (ex. nom@exemple.com, 254 caractères max).", true);
			champEmail?.focus();
			return;
		}
		if (!verifierMotDePasse(motDePasse)) {
			afficherMessage(messageInscription, "Le mot de passe doit faire entre 10 et 72 octets UTF-8.", true);
			champMotDePasse?.focus();
			return;
		}
		if (motDePasse !== confirmation) {
			afficherMessage(messageInscription, "Les deux mots de passe ne correspondent pas.", true);
			champConfirmation?.focus();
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
					username: pseudo,
					email,
					password: motDePasse,
					captchaToken: jetonCaptcha,
				}),
			});
			const resultat = await reponse.json();
			if (reponse.ok) {
				formInscription.reset();
				mettreAJourAidesInscription();
				if (banniereSuccesInscription) {
					if (detailSuccesInscription) {
						detailSuccesInscription.textContent = resultat.message || "Un lien de confirmation vient d’être envoyé à ton adresse e-mail.";
					}
					banniereSuccesInscription.hidden = false;
					banniereSuccesInscription.scrollIntoView({ behavior: "smooth", block: "center" });
				} else {
					afficherMessage(messageInscription, `${resultat.message} Pense aussi à vérifier tes spams !`, false);
				}
			} else {
				afficherMessage(messageInscription, resultat.message, true);
			}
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
				try {
					if (resultat.user?.username) {
						sessionStorage.setItem("fd_session_username", resultat.user.username);
					}
					sessionStorage.removeItem("fd_notif_popup_shown");
				} catch (_error) {}
				if (resultat.user?.username && lienCompte) {
					lienCompte.textContent = resultat.user.username;
					lienCompte.href = "inventory.html";
					lienCompte.setAttribute("aria-label", `Profil de ${resultat.user.username}`);
				}
				window.location.href = destinationApresConnexion();
				return;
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
