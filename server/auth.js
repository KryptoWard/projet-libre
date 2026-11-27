const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const verifierTurnstile = require("./turnstile");
const { envoyerLienConfirmation } = require("./mail");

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
const connexionLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 10,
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

router.post("/register", inscriptionLimitee, async (req, res) => {
	const { username, email, password, captchaToken } = req.body || {};
	const pseudo = typeof username === "string" ? username.trim() : "";
	const adresse = typeof email === "string" ? email.trim().toLowerCase() : "";
	const motDePasse = typeof password === "string" ? password : "";

	if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(pseudo)) {
		return res.status(400).json({ message: "Le pseudo doit faire de 3 à 24 caractères." });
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
