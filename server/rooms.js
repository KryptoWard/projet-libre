const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const { contientMotInterditIdentifiant } = require("./chat-filter");
const { lireSessionUtilisateur } = require("./progression");

const LIMITE_JOURS = 90;
const TAILLE_FRESQUE = 100;
const motifCodeCreation = /^[0-9A-F]{24}$/;
const motifCodeInvitation = /^[0-9A-F]{16}$/;
const actionsLimitees = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 15,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d’essais. Réessaie dans quelques minutes." }),
});

const colonnesSalon = `murals.slug, murals.name,
	DATE_FORMAT(murals.closes_at_utc, '%Y-%m-%dT%H:%i:%sZ') AS closesAt,
	murals.closes_at_utc <= UTC_TIMESTAMP(3) AS expired`;

function estSalonPrive(slug) {
	return slug.startsWith("prive-");
}

function normaliserCode(valeur) {
	return typeof valeur === "string" ? valeur.replace(/[\s-]/g, "").toUpperCase() : "";
}

function motDePasseValide(valeur) {
	if (typeof valeur !== "string" || !valeur.trim()) return false;
	const taille = Buffer.byteLength(valeur, "utf8");
	return taille >= 8 && taille <= 72;
}

async function lireAccesSalon(connexion, slug, userId) {
	const [salons] = await connexion.execute(
		`SELECT ${colonnesSalon}
		FROM private_room_members
		JOIN murals ON murals.id = private_room_members.mural_id
		WHERE murals.slug = ? AND private_room_members.user_id = ?`,
		[slug, userId],
	);
	return salons[0] || null;
}

function creerRouteurSalons() {
	const routeur = express.Router();

	routeur.use(async (req, res, next) => {
		res.set("Cache-Control", "no-store");
		try {
			req.utilisateurSalon = await lireSessionUtilisateur(db, req);
			if (!req.utilisateurSalon) {
				return res.status(401).json({ message: "Connecte-toi pour accéder aux salons privés." });
			}
			return next();
		} catch (error) {
			console.error("Vérification de la session du salon impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Ta session ne peut pas être vérifiée." });
		}
	});

	routeur.get("/", async (req, res) => {
		const userId = req.utilisateurSalon.id;
		try {
			const [codes] = await db.execute(
				"SELECT code FROM private_room_creation_codes WHERE user_id = ? AND used_at IS NULL ORDER BY code",
				[userId],
			);
			const [rooms] = await db.execute(
				`SELECT ${colonnesSalon},
					CASE WHEN private_rooms.owner_id = ? THEN private_rooms.invite_code ELSE NULL END AS inviteCode
				FROM private_room_members
				JOIN private_rooms USING (mural_id)
				JOIN murals ON murals.id = private_room_members.mural_id
				WHERE private_room_members.user_id = ? AND murals.closes_at_utc > UTC_TIMESTAMP(3)
				ORDER BY murals.created_at DESC, murals.id DESC`,
				[userId, userId],
			);
			return res.json({ creationCodes: codes.map(({ code }) => code), rooms });
		} catch (error) {
			console.error("Lecture des salons impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Tes salons n’ont pas pu être chargés." });
		}
	});

	routeur.post("/", actionsLimitees, async (req, res) => {
		const { durationDays, password } = req.body || {};
		const nom = typeof req.body?.name === "string" ? req.body.name.trim() : "";
		const code = normaliserCode(req.body?.creationCode);
		if (!motifCodeCreation.test(code)) {
			return res.status(400).json({ message: "Saisis un code de création valide." });
		}
		if (!nom || nom.length > 80 || /[\u0000-\u001f\u007f]/u.test(nom) || contientMotInterditIdentifiant(nom)) {
			return res.status(400).json({ message: "Choisis un nom de salon de 1 à 80 caractères autorisés." });
		}
		if (!motDePasseValide(password)) {
			return res.status(400).json({ message: "Choisis un mot de passe de 8 à 72 octets." });
		}
		if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > LIMITE_JOURS) {
			return res.status(400).json({ message: `Choisis une durée de 1 à ${LIMITE_JOURS} jours.` });
		}

		const userId = req.utilisateurSalon.id;
		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;
			const [codes] = await connexion.execute(
				`SELECT private_room_creation_codes.used_at, ${colonnesSalon}, private_rooms.invite_code AS inviteCode
				FROM private_room_creation_codes
				LEFT JOIN private_rooms USING (mural_id)
				LEFT JOIN murals ON murals.id = private_room_creation_codes.mural_id
				WHERE private_room_creation_codes.code = ? AND private_room_creation_codes.user_id = ?
				FOR UPDATE`,
				[code, userId],
			);
			const droit = codes[0];
			if (!droit || droit.used_at) {
				await connexion.rollback();
				transactionOuverte = false;
				if (droit?.slug && !droit.expired) {
					const { slug, name, closesAt, inviteCode } = droit;
					return res.json({ room: { slug, name, closesAt, inviteCode }, alreadyCreated: true });
				}
				return res.status(400).json({ message: "Ce code de création est invalide ou a déjà été utilisé." });
			}

			const slug = `prive-${crypto.randomBytes(16).toString("hex")}`;
			const inviteCode = crypto.randomBytes(8).toString("hex").toUpperCase();
			const passwordHash = await bcrypt.hash(password, 12);
			const [insertion] = await connexion.execute(
				`INSERT INTO murals (slug, name, width, height, created_at, closes_at_utc)
				VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), TIMESTAMPADD(DAY, ?, UTC_TIMESTAMP()))`,
				[slug, nom, TAILLE_FRESQUE, TAILLE_FRESQUE, durationDays],
			);
			await connexion.execute(
				"INSERT INTO private_rooms (mural_id, owner_id, invite_code, password_hash) VALUES (?, ?, ?, ?)",
				[insertion.insertId, userId, inviteCode, passwordHash],
			);
			await connexion.execute(
				"INSERT INTO private_room_members (mural_id, user_id) VALUES (?, ?)",
				[insertion.insertId, userId],
			);
			await connexion.execute(
				"UPDATE private_room_creation_codes SET used_at = UTC_TIMESTAMP(), mural_id = ? WHERE code = ?",
				[insertion.insertId, code],
			);
			const { name, closesAt } = await lireAccesSalon(connexion, slug, userId);
			await connexion.commit();
			transactionOuverte = false;
			return res.status(201).json({ room: { slug, name, closesAt, inviteCode } });
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Création du salon impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le salon n’a pas pu être créé. Réessaie dans un instant." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/join", actionsLimitees, async (req, res) => {
		const code = normaliserCode(req.body?.inviteCode);
		const password = req.body?.password;
		if (!motifCodeInvitation.test(code) || !motDePasseValide(password)) {
			return res.status(400).json({ message: "Vérifie le code d’invitation et le mot de passe." });
		}

		try {
			const [salons] = await db.execute(
				`SELECT private_rooms.mural_id, private_rooms.password_hash, ${colonnesSalon}
				FROM private_rooms JOIN murals ON murals.id = private_rooms.mural_id
				WHERE private_rooms.invite_code = ?`,
				[code],
			);
			const salon = salons[0];
			if (!salon || !await bcrypt.compare(password, salon.password_hash)) {
				return res.status(403).json({ message: "Le code d’invitation ou le mot de passe est incorrect." });
			}
			if (salon.expired) return res.status(410).json({ message: "Ce salon a expiré." });

			const userId = req.utilisateurSalon.id;
			await db.execute(
				`INSERT INTO private_room_members (mural_id, user_id)
				SELECT id, ? FROM murals WHERE id = ? AND closes_at_utc > UTC_TIMESTAMP(3)
				ON DUPLICATE KEY UPDATE user_id = private_room_members.user_id`,
				[userId, salon.mural_id],
			);
			const acces = await lireAccesSalon(db, salon.slug, userId);
			if (!acces || acces.expired) return res.status(410).json({ message: "Ce salon a expiré." });
			return res.json({ room: { slug: acces.slug, name: acces.name, closesAt: acces.closesAt } });
		} catch (error) {
			console.error("Inscription au salon impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de rejoindre le salon pour le moment." });
		}
	});

	return routeur;
}

module.exports = { creerRouteurSalons, estSalonPrive, lireAccesSalon };
