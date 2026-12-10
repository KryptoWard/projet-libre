const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const verifierTurnstile = require("./turnstile");
const { envoyerLienConfirmation, envoyerLienReinitialisation } = require("./mail");
const { contientMotInterditIdentifiant } = require("./chat-filter");
const {
	autoriserPreparationComptes,
	definirCookieModeEssai,
} = require("./usability-test-mode");

const router = express.Router();
const dureeSessionSecondes = 7 * 24 * 60 * 60;
const cookieSession = "fnd_session";
const empreinteFactice = bcrypt.hashSync("FightAndDrawCompteInexistant", 12);
const inscriptionLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 5,
	standardHeaders: "draft-7",
	legacyHeaders: false,
});
const creationCompteTestLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 3,
	standardHeaders: "draft-7",
	legacyHeaders: false,
});
const reinitialisationComptesTestLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 3,
	standardHeaders: "draft-7",
	legacyHeaders: false,
});
const connexionLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 10,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d’essais. Réessaie dans quelques minutes." }),
});
// ces limites empêchent les demandes répétées de surcharger le service.
const demandeReinitialisationLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 5,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop de demandes. Réessaie dans quelques minutes." }),
});
const reinitialisationLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 10,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d’essais. Réessaie dans quelques minutes." }),
});
const changementMotDePasseLimite = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 5,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d’essais. Réessaie dans quelques minutes." }),
});

function lireCookie(req, nom) {
	const cookie = req.headers.cookie
		?.split(";")
		.map((partie) => partie.trim())
		.find((partie) => partie.startsWith(`${nom}=`));
	return cookie ? cookie.slice(nom.length + 1) : "";
}

function definirCookieSession(res, jeton, maxAge = dureeSessionSecondes) {
	const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
	res.set(
		"Set-Cookie",
		`${cookieSession}=${jeton}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
	);
}

function reponseInscription(res) {
	return res.json({
		message: "Si cette adresse peut être utilisée, un lien de confirmation vient d’être envoyé.",
	});
}

router.post("/usability-test-accounts", creationCompteTestLimitee, async (req, res) => {
	res.set("Cache-Control", "no-store");
	if (!autoriserPreparationComptes(req)) {
		return res.status(404).json({ message: "La préparation des comptes de test n’est pas autorisée depuis cet accès." });
	}

	const comptes = ["P1", "P2", "P3", "P4", "P5", "PROF"];
	const alphabetMotDePasse = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
	const identifiants = comptes.map((code) => {
		let motDePasse = "";
		for (let index = 0; index < 16; index++) {
			motDePasse += alphabetMotDePasse[crypto.randomInt(alphabetMotDePasse.length)];
		}
		return {
			code,
			username: `Test-${code}`,
			email: `${code.toLowerCase()}@usability-test.invalid`,
			password: motDePasse,
		};
	});
	const maintenantMs = Date.now();
	let connexion;
	let transactionOuverte = false;

	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		transactionOuverte = true;

		const [comptesExistants] = await connexion.execute(
			"SELECT username FROM users WHERE username IN (?, ?, ?, ?, ?, ?) OR email IN (?, ?, ?, ?, ?, ?) FOR UPDATE",
			[
				...identifiants.map((compte) => compte.username),
				...identifiants.map((compte) => compte.email),
			],
		);
		if (comptesExistants.length) {
			await connexion.rollback();
			transactionOuverte = false;
			definirCookieModeEssai(res, req);
			return res.status(409).json({
				message: "Les comptes de test existent déjà. Les mots de passe n’étant affichés qu’une fois, ne relance pas la création; demande à l’équipe de réinitialiser les comptes avant l’essai.",
			});
		}

		for (const compte of identifiants) {
			const empreinteMotDePasse = await bcrypt.hash(compte.password, 12);
			const [nouveauCompte] = await connexion.execute(
				"INSERT INTO users (username, email, password_hash, email_verified_at) VALUES (?, ?, ?, UTC_TIMESTAMP())",
				[compte.username, compte.email, empreinteMotDePasse],
			);
			await connexion.execute(
				"INSERT INTO user_progression (user_id, coins, pixel_stock, stock_updated_ms) VALUES (?, 1000, 50, ?)",
				[nouveauCompte.insertId, maintenantMs],
			);
		}

		await connexion.commit();
		transactionOuverte = false;
	} catch (error) {
		if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
		console.error("Création du compte de test impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "Le compte de test n’a pas pu être créé." });
	} finally {
		if (connexion) connexion.release();
	}

	definirCookieModeEssai(res, req);
	return res.status(201).json({
		message: "Les six comptes de test sont prêts. Les mots de passe ne seront affichés qu’une fois.",
		credentials: identifiants,
	});
});

router.post("/usability-test-accounts/reset-passwords", reinitialisationComptesTestLimitee, async (req, res) => {
	res.set("Cache-Control", "no-store");
	if (!autoriserPreparationComptes(req)) {
		return res.status(404).json({ message: "La réinitialisation des comptes de test n’est pas autorisée depuis cet accès." });
	}

	const codes = ["P1", "P2", "P3", "P4", "P5", "PROF"];
	const alphabetMotDePasse = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
	const identifiants = codes.map((code) => {
		let motDePasse = "";
		for (let index = 0; index < 16; index++) {
			motDePasse += alphabetMotDePasse[crypto.randomInt(alphabetMotDePasse.length)];
		}
		return {
			code,
			username: `Test-${code}`,
			email: `${code.toLowerCase()}@usability-test.invalid`,
			password: motDePasse,
		};
	});

	let connexion;
	let transactionOuverte = false;
	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		transactionOuverte = true;

		const [comptesExistants] = await connexion.execute(
			"SELECT id, username, email FROM users WHERE username IN (?, ?, ?, ?, ?, ?) OR email IN (?, ?, ?, ?, ?, ?) FOR UPDATE",
			[...identifiants.map((compte) => compte.username), ...identifiants.map((compte) => compte.email)],
		);
		const comptesParNom = new Map(comptesExistants.map((compte) => [compte.username, compte]));
		const tousLesComptesSontExactementPresents = comptesExistants.length === identifiants.length
			&& identifiants.every((compte) => {
				const existant = comptesParNom.get(compte.username);
				return existant && String(existant.email).toLowerCase() === compte.email;
			});
		if (!tousLesComptesSontExactementPresents) {
			await connexion.rollback();
			transactionOuverte = false;
			return res.status(409).json({
				message: "Les six comptes attendus ne sont pas tous présents. Aucun mot de passe n’a été modifié.",
			});
		}

		for (const compte of identifiants) {
			const utilisateur = comptesParNom.get(compte.username);
			const empreinteMotDePasse = await bcrypt.hash(compte.password, 12);
			await connexion.execute("UPDATE users SET password_hash = ? WHERE id = ?", [empreinteMotDePasse, utilisateur.id]);
			await connexion.execute("DELETE FROM user_sessions WHERE user_id = ?", [utilisateur.id]);
			await connexion.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", [utilisateur.id]);
		}

		await connexion.commit();
		transactionOuverte = false;
	} catch (error) {
		if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
		console.error("Réinitialisation des comptes de test impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "Les mots de passe des comptes de test n’ont pas pu être réinitialisés." });
	} finally {
		if (connexion) connexion.release();
	}

	definirCookieModeEssai(res, req);
	return res.json({
		message: "Les six mots de passe ont été renouvelés. Télécharge et conserve ces identifiants : ils ne seront pas réaffichés.",
		credentials: identifiants,
	});
});

router.post("/register", inscriptionLimitee, async (req, res) => {
	const { username, email, password, captchaToken } = req.body || {};
	const pseudo = typeof username === "string" ? username.trim() : "";
	const adresse = typeof email === "string" ? email.trim().toLowerCase() : "";
	const motDePasse = typeof password === "string" ? password : "";

	if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(pseudo)) {
		return res.status(400).json({ message: "Le pseudo doit faire de 3 à 24 caractères." });
	}
	if (contientMotInterditIdentifiant(pseudo)) {
		return res.status(400).json({ message: "Ce pseudo n’est pas autorisé. Choisis-en un autre." });
	}
	if (adresse.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) {
		return res.status(400).json({ message: "Cette adresse e-mail n’est pas valide." });
	}
	if (Buffer.byteLength(motDePasse, "utf8") < 10 || Buffer.byteLength(motDePasse, "utf8") > 72) {
		return res.status(400).json({ message: "Le mot de passe doit faire entre 10 et 72 octets." });
	}
	if (!(await verifierTurnstile(captchaToken, req.ip))) {
		return res.status(400).json({ message: "La vérification anti-robot a échoué. Réessaie." });
	}

	let connexion;
	let utilisateurId;
	let jeton;

	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		const [existants] = await connexion.execute(
			"SELECT id, username, email, email_verified_at FROM users WHERE email = ? OR username = ? FOR UPDATE",
			[adresse, pseudo],
		);

		const compteEmail = existants.find((compte) => compte.email === adresse);
		const comptePseudo = existants.find((compte) => compte.username === pseudo);
		if (compteEmail && compteEmail.email_verified_at) {
			await connexion.rollback();
			return reponseInscription(res);
		}
		if (comptePseudo && comptePseudo.id !== compteEmail?.id) {
			await connexion.rollback();
			return res.status(409).json({ message: "Ce pseudo est déjà utilisé." });
		}

		if (compteEmail) {
			utilisateurId = compteEmail.id;
			await connexion.execute("DELETE FROM email_verification_tokens WHERE user_id = ?", [utilisateurId]);
		} else {
			const hash = await bcrypt.hash(motDePasse, 12);
			const [resultat] = await connexion.execute(
				"INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)",
				[pseudo, adresse, hash],
			);
			utilisateurId = resultat.insertId;
		}

		jeton = crypto.randomBytes(32).toString("base64url");
		const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
		await connexion.execute(
			"INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 24 HOUR))",
			[utilisateurId, empreinte],
		);
		await connexion.commit();
	} catch (error) {
		if (connexion) await connexion.rollback();
		console.error("Inscription impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "L’inscription n’a pas pu être terminée. Réessaie plus tard." });
	} finally {
		if (connexion) connexion.release();
	}

	try {
		await envoyerLienConfirmation(adresse, jeton);
		return reponseInscription(res);
	} catch (error) {
		console.error("Envoi du mail de confirmation impossible");
		return res.status(502).json({ message: "Le mail n’a pas pu être envoyé. Tu peux réessayer avec la même adresse." });
	}
});

router.post("/login", connexionLimitee, async (req, res) => {
	const adresse = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
	const motDePasse = typeof req.body?.password === "string" ? req.body.password : "";
	if (adresse.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse) || !motDePasse || Buffer.byteLength(motDePasse, "utf8") > 72) {
		return res.status(400).json({ message: "Adresse e-mail ou mot de passe invalide." });
	}

	res.set("Cache-Control", "no-store");
	try {
		const [utilisateurs] = await db.execute(
			"SELECT id, username, email, password_hash, email_verified_at FROM users WHERE email = ? LIMIT 1",
			[adresse],
		);
		const utilisateur = utilisateurs[0];
		const motDePasseValide = await bcrypt.compare(motDePasse, utilisateur?.password_hash || empreinteFactice);
		if (!utilisateur || !motDePasseValide) {
			return res.status(401).json({ message: "Adresse e-mail ou mot de passe incorrect." });
		}
		if (!utilisateur.email_verified_at) {
			return res.status(403).json({ message: "Confirme ton adresse e-mail avant de te connecter." });
		}

		const jeton = crypto.randomBytes(32).toString("base64url");
		const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
		await db.execute(
			"INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY))",
			[utilisateur.id, empreinte],
		);
		definirCookieSession(res, jeton);
		return res.json({ message: "Connexion réussie.", user: { username: utilisateur.username } });
	} catch (error) {
		console.error("Connexion impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "La connexion n’a pas pu être terminée. Réessaie plus tard." });
	}
});

// la même réponse évite de révéler si l’adresse correspond à un compte actif.
router.post("/forgot-password", demandeReinitialisationLimitee, async (req, res) => {
	const adresse = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
	const message = "Si un compte validé correspond à cette adresse, un lien de réinitialisation vient d’être envoyé.";
	res.set("Cache-Control", "no-store");
	if (adresse.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) {
		return res.status(202).json({ message });
	}

	let connexion;
	let jeton;
	let transactionOuverte = false;
	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		transactionOuverte = true;
		const [utilisateurs] = await connexion.execute(
			"SELECT id FROM users WHERE email = ? AND email_verified_at IS NOT NULL FOR UPDATE",
			[adresse],
		);
		const utilisateur = utilisateurs[0];
		if (utilisateur) {
			await connexion.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", [utilisateur.id]);
			jeton = crypto.randomBytes(32).toString("base64url");
			// seul le hash reste en base, le jeton complet part dans le mail.
			const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
			await connexion.execute(
				"INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))",
				[utilisateur.id, empreinte],
			);
		}
		await connexion.commit();
		transactionOuverte = false;
		if (utilisateur && jeton) {
			// l'envoi du mail ne retarde pas la réponse affichée dans le formulaire.
			setImmediate(() => {
				envoyerLienReinitialisation(adresse, jeton).catch(() => {
					console.error("Envoi du mail de réinitialisation impossible");
				});
			});
		}
		return res.status(202).json({ message });
	} catch (error) {
		if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
		console.error("Demande de réinitialisation impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "La demande n’a pas pu être traitée. Réessaie plus tard." });
	} finally {
		if (connexion) connexion.release();
	}
});

// le mot de passe change seulement avec un jeton valide et encore utilisable.
router.post("/reset-password", reinitialisationLimitee, async (req, res) => {
	res.set("Cache-Control", "no-store");
	const jeton = typeof req.body?.token === "string" ? req.body.token : "";
	const motDePasse = typeof req.body?.password === "string" ? req.body.password : "";
	const longueurMotDePasse = Buffer.byteLength(motDePasse, "utf8");
	if (!jeton || jeton.length > 100) {
		return res.status(400).json({ message: "Ce lien de réinitialisation n’est pas valide ou a expiré." });
	}
	if (longueurMotDePasse < 10 || longueurMotDePasse > 72) {
		return res.status(400).json({ message: "Le mot de passe doit faire entre 10 et 72 octets." });
	}

	const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
	let connexion;
	let transactionOuverte = false;
	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		transactionOuverte = true;
		const [jetons] = await connexion.execute(
			"SELECT id, user_id, used_at FROM password_reset_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE",
			[empreinte],
		);
		const reinitialisation = jetons[0];
		if (!reinitialisation || reinitialisation.used_at) {
			await connexion.rollback();
			transactionOuverte = false;
			return res.status(400).json({ message: "Ce lien de réinitialisation n’est pas valide ou a expiré." });
		}

		const hash = await bcrypt.hash(motDePasse, 12);
		await connexion.execute("UPDATE users SET password_hash = ? WHERE id = ?", [hash, reinitialisation.user_id]);
		// toutes les sessions existantes doivent se reconnecter avec le nouveau mot de passe.
		await connexion.execute("DELETE FROM user_sessions WHERE user_id = ?", [reinitialisation.user_id]);
		await connexion.execute("UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?", [reinitialisation.id]);
		await connexion.execute(
			"DELETE FROM password_reset_tokens WHERE user_id = ? AND id <> ?",
			[reinitialisation.user_id, reinitialisation.id],
		);
		await connexion.commit();
		transactionOuverte = false;
		return res.json({ message: "Ton mot de passe a été modifié. Tu peux te connecter." });
	} catch (error) {
		if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
		console.error("Réinitialisation du mot de passe impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "Le mot de passe n’a pas pu être modifié. Réessaie plus tard." });
	} finally {
		if (connexion) connexion.release();
	}
});

// le mot de passe actuel vérifie la demande sans envoyer de lien par e-mail.
router.post("/change-password", changementMotDePasseLimite, async (req, res) => {
	res.set("Cache-Control", "no-store");
	const motDePasseActuel = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
	const nouveauMotDePasse = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
	const longueurNouveauMotDePasse = Buffer.byteLength(nouveauMotDePasse, "utf8");

	if (!motDePasseActuel || Buffer.byteLength(motDePasseActuel, "utf8") > 72) {
		return res.status(400).json({ message: "Le mot de passe actuel n’est pas valide." });
	}
	if (longueurNouveauMotDePasse < 10 || longueurNouveauMotDePasse > 72) {
		return res.status(400).json({ message: "Le nouveau mot de passe doit faire entre 10 et 72 octets." });
	}

	const jetonSession = lireCookie(req, cookieSession);
	if (!jetonSession) {
		return res.status(401).json({ message: "Connecte-toi pour modifier ton mot de passe." });
	}

	const empreinteSession = crypto.createHash("sha256").update(jetonSession).digest("hex");
	let connexion;
	let transactionOuverte = false;
	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		transactionOuverte = true;
		const [comptes] = await connexion.execute(
			"SELECT users.id, users.password_hash FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1 FOR UPDATE",
			[empreinteSession],
		);
		const compte = comptes[0];
		if (!compte) {
			await connexion.rollback();
			transactionOuverte = false;
			definirCookieSession(res, "", 0);
			return res.status(401).json({ message: "Ta session a expiré. Reconnecte-toi." });
		}

		const motDePasseActuelValide = await bcrypt.compare(motDePasseActuel, compte.password_hash);
		if (!motDePasseActuelValide) {
			await connexion.rollback();
			transactionOuverte = false;
			return res.status(401).json({ message: "Le mot de passe actuel est incorrect." });
		}
		if (motDePasseActuel === nouveauMotDePasse) {
			await connexion.rollback();
			transactionOuverte = false;
			return res.status(400).json({ message: "Choisis un nouveau mot de passe différent de l’actuel." });
		}

		const nouveauHash = await bcrypt.hash(nouveauMotDePasse, 12);
		await connexion.execute("UPDATE users SET password_hash = ? WHERE id = ?", [nouveauHash, compte.id]);
		// les autres appareils devront se reconnecter avec le nouveau mot de passe.
		await connexion.execute(
			"DELETE FROM user_sessions WHERE user_id = ? AND token_hash <> ?",
			[compte.id, empreinteSession],
		);
		// une ancienne demande de réinitialisation ne doit plus remplacer ce mot de passe.
		await connexion.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", [compte.id]);
		await connexion.commit();
		transactionOuverte = false;
		return res.json({ message: "Mot de passe modifié. Les autres sessions ont été déconnectées." });
	} catch (error) {
		if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
		console.error("Modification du mot de passe impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "Le mot de passe n’a pas pu être modifié. Réessaie plus tard." });
	} finally {
		if (connexion) connexion.release();
	}
});

router.get("/me", async (req, res) => {
	res.set("Cache-Control", "no-store");
	const jeton = lireCookie(req, cookieSession);
	if (!jeton) return res.status(401).json({ message: "Aucune session active." });

	const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
	try {
		const [utilisateurs] = await db.execute(
			"SELECT users.id, users.username, users.email FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1",
			[empreinte],
		);
		if (!utilisateurs[0]) {
			definirCookieSession(res, "", 0);
			return res.status(401).json({ message: "Aucune session active." });
		}
		return res.json({ user: utilisateurs[0] });
	} catch (error) {
		console.error("Lecture de session impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "La session ne peut pas être vérifiée." });
	}
});

router.post("/logout", async (req, res) => {
	res.set("Cache-Control", "no-store");
	const jeton = lireCookie(req, cookieSession);
	try {
		if (jeton) {
			const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
			await db.execute("DELETE FROM user_sessions WHERE token_hash = ?", [empreinte]);
		}
		definirCookieSession(res, "", 0);
		return res.json({ message: "Déconnexion réussie." });
	} catch (error) {
		console.error("Déconnexion impossible :", error.code || "erreur base de données");
		definirCookieSession(res, "", 0);
		return res.status(500).json({ message: "La déconnexion n’a pas pu être terminée." });
	}
});

router.post("/verify-email", async (req, res) => {
	const jeton = typeof req.body?.token === "string" ? req.body.token : "";
	if (!jeton || jeton.length > 100) {
		return res.status(400).json({ message: "Ce lien de confirmation n’est pas valide ou a expiré." });
	}

	const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
	let connexion;
	try {
		connexion = await db.getConnection();
		await connexion.beginTransaction();
		const [jetons] = await connexion.execute(
			"SELECT id, user_id, used_at FROM email_verification_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE",
			[empreinte],
		);
		const verification = jetons[0];
		if (!verification || verification.used_at) {
			await connexion.rollback();
			return res.status(400).json({ message: "Ce lien de confirmation n’est pas valide ou a expiré." });
		}

		await connexion.execute("UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE id = ?", [verification.user_id]);
		await connexion.execute("UPDATE email_verification_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?", [verification.id]);
		await connexion.commit();
		return res.json({ message: "Adresse confirmée. Ton compte est activé." });
	} catch (error) {
		if (connexion) await connexion.rollback();
		console.error("Confirmation du mail impossible :", error.code || "erreur base de données");
		return res.status(500).json({ message: "La confirmation n’a pas pu être terminée. Réessaie." });
	} finally {
		if (connexion) connexion.release();
	}
});

module.exports = router;
