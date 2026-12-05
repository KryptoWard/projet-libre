const crypto = require("node:crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");

const actionsModerationLimitees = rateLimit({
	windowMs: 60 * 1000,
	limit: 10,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d'actions de modération. Réessaie dans un instant." }),
});

function lireCookie(req, nom) {
	const cookie = req.headers.cookie
		?.split(";")
		.map((partie) => partie.trim())
		.find((partie) => partie.startsWith(`${nom}=`));
	return cookie ? cookie.slice(nom.length + 1) : "";
}

async function lireUtilisateurSession(connexion, req) {
	const jeton = lireCookie(req, "fnd_session");
	if (!jeton) return null;

	const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
	const [utilisateurs] = await connexion.execute(
		"SELECT users.id, users.username FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1",
		[empreinte],
	);
	return utilisateurs[0] || null;
}

function identifiantValide(valeur) {
	return typeof valeur === "string" && /^[1-9]\d{0,19}$/.test(valeur);
}

function lireMotif(valeur) {
	if (typeof valeur !== "string") return "";
	return valeur.replace(/[\r\n\t]+/g, " ").trim();
}

function lireCurseurPixel(valeur) {
	if (typeof valeur !== "string" || valeur.length > 160) return null;
	try {
		const [placedAt, muralId, y, x] = JSON.parse(Buffer.from(valeur, "base64url").toString("utf8"));
		if (typeof placedAt !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(placedAt)) return null;
		if (typeof muralId !== "string" || !/^[1-9]\d{0,19}$/.test(muralId)) return null;
		if (!Number.isInteger(y) || y < 0 || y > 65535) return null;
		if (!Number.isInteger(x) || x < 0 || x > 65535) return null;
		return { placedAt, muralId, y, x };
	} catch (_error) {
		return null;
	}
}

function creerCurseurPixel(pixel) {
	return Buffer.from(JSON.stringify([
		pixel.cursorPlacedAt,
		String(pixel.cursorMuralId),
		Number(pixel.y),
		Number(pixel.x),
	])).toString("base64url");
}

function creerRouteurModeration(io) {
	const routeur = express.Router();

	// chaque requête vérifie la session et la liste staff côté serveur.
	// l'appartenance à un clan ou un bouton caché dans la page ne donne aucun droit.
	routeur.use(async (req, res, next) => {
		res.set("Cache-Control", "no-store");
		let connexion;
		let utilisateur;

		try {
			connexion = await db.getConnection();
			utilisateur = await lireUtilisateurSession(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour ouvrir la modération." });
			}

			const [membresStaff] = await connexion.execute(
				"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1",
				[utilisateur.id],
			);
			if (!membresStaff[0]) {
				return res.status(403).json({ message: "Cette page est réservée au staff." });
			}
		} catch (error) {
			console.error("Vérification des droits de modération impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les droits de modération n'ont pas pu être vérifiés." });
		} finally {
			if (connexion) connexion.release();
		}

		req.moderateur = utilisateur;
		return next();
	});

	routeur.get("/me", (req, res) => {
		return res.json({ user: req.moderateur, isStaff: true });
	});

	routeur.get("/users", async (req, res) => {
		const recherche = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 24) : "";
		if (recherche.length < 2) {
			return res.status(400).json({ message: "Saisis au moins deux caractères du pseudo." });
		}

		try {
			const rechercheEchappee = recherche.replace(/[%_]/g, (caractere) => `!${caractere}`);
			const [utilisateurs] = await db.execute(
				`SELECT users.id, users.username, COALESCE(user_progression.profile_clan, '') AS clan,
					(SELECT COUNT(*) FROM mural_pixels
						WHERE mural_pixels.user_id = users.id AND mural_pixels.color <> '#ffffff') AS currentPixels,
					EXISTS(
						SELECT 1 FROM moderation_actions
						WHERE moderation_actions.target_user_id = users.id
							AND moderation_actions.action_type = 'pixel_ban'
							AND moderation_actions.reversed_at IS NULL
							AND (moderation_actions.expires_at IS NULL OR moderation_actions.expires_at > UTC_TIMESTAMP())
					) AS isBanned
				FROM users
				LEFT JOIN user_progression ON user_progression.user_id = users.id
				WHERE users.username LIKE ? ESCAPE '!'
				ORDER BY users.username
				LIMIT 20`,
				[`${rechercheEchappee}%`],
			);

			return res.json({
				users: utilisateurs.map((utilisateur) => ({
					...utilisateur,
					currentPixels: Number(utilisateur.currentPixels || 0),
					isBanned: Boolean(utilisateur.isBanned),
				})),
			});
		} catch (error) {
			console.error("Recherche de joueur impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La recherche de joueur a échoué." });
		}
	});

	routeur.get("/users/:userId", async (req, res) => {
		if (!identifiantValide(req.params.userId)) {
			return res.status(400).json({ message: "L'identifiant du joueur n'est pas valide." });
		}
		const curseur = req.query.before === undefined ? null : lireCurseurPixel(req.query.before);
		if (req.query.before !== undefined && !curseur) {
			return res.status(400).json({ message: "Le repère de chargement des pixels est invalide." });
		}

		let connexion;
		try {
			connexion = await db.getConnection();
			const [utilisateurs] = await connexion.execute(
				`SELECT users.id, users.username, COALESCE(user_progression.profile_clan, '') AS clan
				FROM users
				LEFT JOIN user_progression ON user_progression.user_id = users.id
				WHERE users.id = ? LIMIT 1`,
				[req.params.userId],
			);
			if (!utilisateurs[0]) return res.status(404).json({ message: "Ce joueur n'existe plus." });

			const [comptesPixels] = await connexion.execute(
				"SELECT COUNT(*) AS nombre FROM mural_pixels WHERE user_id = ? AND color <> '#ffffff'",
				[req.params.userId],
			);
			const [bannissements] = await connexion.execute(
				`SELECT CAST(id AS CHAR) AS id, reason,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM moderation_actions
				WHERE target_user_id = ? AND action_type = 'pixel_ban'
					AND reversed_at IS NULL
					AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
				ORDER BY id DESC LIMIT 1`,
				[req.params.userId],
			);
			const conditionCurseur = curseur
				? `AND (mural_pixels.placed_at < ?
					OR (mural_pixels.placed_at = ? AND mural_pixels.mural_id < ?)
					OR (mural_pixels.placed_at = ? AND mural_pixels.mural_id = ? AND mural_pixels.y < ?)
					OR (mural_pixels.placed_at = ? AND mural_pixels.mural_id = ?
						AND mural_pixels.y = ? AND mural_pixels.x < ?))`
				: "";
			const parametresCurseur = curseur
				? [
					curseur.placedAt,
					curseur.placedAt, curseur.muralId,
					curseur.placedAt, curseur.muralId, curseur.y,
					curseur.placedAt, curseur.muralId, curseur.y, curseur.x,
				]
				: [];
			const [pixelsTrouves] = await connexion.execute(
				`SELECT murals.slug, murals.name AS muralName, mural_pixels.x, mural_pixels.y,
					mural_pixels.color, mural_pixels.strength,
					DATE_FORMAT(mural_pixels.placed_at, '%Y-%m-%dT%H:%i:%s.000Z') AS placedAt,
					DATE_FORMAT(mural_pixels.placed_at, '%Y-%m-%d %H:%i:%s') AS cursorPlacedAt,
					CAST(mural_pixels.mural_id AS CHAR) AS cursorMuralId
				FROM mural_pixels
				JOIN murals ON murals.id = mural_pixels.mural_id
				WHERE mural_pixels.user_id = ? AND mural_pixels.color <> '#ffffff'
				${conditionCurseur}
				ORDER BY mural_pixels.placed_at DESC, mural_pixels.mural_id DESC,
					mural_pixels.y DESC, mural_pixels.x DESC
				LIMIT 101`,
				[req.params.userId, ...parametresCurseur],
			);
			const hasMore = pixelsTrouves.length > 100;
			const pixels = pixelsTrouves.slice(0, 100);
			const nextCursor = hasMore ? creerCurseurPixel(pixels[pixels.length - 1]) : null;

			return res.json({
				user: utilisateurs[0],
				currentPixels: Number(comptesPixels[0]?.nombre || 0),
				pixels: pixels.map(({ cursorPlacedAt: _date, cursorMuralId: _mural, ...pixel }) => ({
					...pixel,
					strength: Number(pixel.strength),
				})),
				hasMore,
				nextCursor,
				activeBan: bannissements[0] || null,
			});
		} catch (error) {
			console.error("Lecture du dossier de joueur impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le dossier du joueur n'a pas pu être chargé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.get("/actions", async (_req, res) => {
		try {
			const [actions] = await db.execute(
				`SELECT CAST(actions.id AS CHAR) AS id, actions.action_type AS type,
					actions.target_username AS targetUsername,
					actions.moderator_username AS moderatorUsername,
					actions.reason,
					DATE_FORMAT(actions.created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt,
					DATE_FORMAT(actions.reversed_at, '%Y-%m-%dT%H:%i:%s.000Z') AS reversedAt,
					actions.reversed_by_username AS reversedByUsername,
					(SELECT COUNT(*) FROM moderation_pixel_snapshots WHERE action_id = actions.id) AS pixelCount,
					CASE WHEN actions.action_type = 'pixel_ban' AND actions.reversed_at IS NULL
						AND (actions.expires_at IS NULL OR actions.expires_at > UTC_TIMESTAMP())
						THEN 1 ELSE 0 END AS isActiveBan
				FROM moderation_actions AS actions
				ORDER BY actions.id DESC
				LIMIT 50`,
			);

			return res.json({
				actions: actions.map((action) => ({
					...action,
					pixelCount: Number(action.pixelCount || 0),
					isActiveBan: Boolean(action.isActiveBan),
				})),
			});
		} catch (error) {
			console.error("Lecture du journal de modération impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le journal de modération n'a pas pu être chargé." });
		}
	});

	async function verrouillerCibleModerable(connexion, idCible, req, res) {
		// le verrou du compte évite deux décisions simultanées sur le même joueur.
		const [utilisateurs] = await connexion.execute(
			"SELECT id, username FROM users WHERE id = ? LIMIT 1 FOR UPDATE",
			[idCible],
		);
		const cible = utilisateurs[0];
		if (!cible) {
			res.status(404).json({ message: "Ce joueur n'existe plus." });
			return null;
		}
		if (String(cible.id) === String(req.moderateur.id)) {
			res.status(400).json({ message: "Tu ne peux pas appliquer cette action à ton propre compte." });
			return null;
		}

		const [staff] = await connexion.execute(
			"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1 FOR UPDATE",
			[idCible],
		);
		if (staff[0]) {
			res.status(403).json({ message: "Les comptes staff ne peuvent pas être modérés depuis cette page." });
			return null;
		}

		await connexion.execute(
			"SELECT user_id FROM user_progression WHERE user_id = ? LIMIT 1 FOR UPDATE",
			[idCible],
		);
		// la pose d'un pixel verrouille aussi cette ligne, ce qui rend le bannissement
		// effectif avant toute nouvelle pose et stabilise le retrait des pixels.
		return cible;
	}

	routeur.post("/users/:userId/ban", actionsModerationLimitees, async (req, res) => {
		const idCible = req.params.userId;
		const raison = lireMotif(req.body?.reason);
		if (!identifiantValide(idCible)) {
			return res.status(400).json({ message: "L'identifiant du joueur n'est pas valide." });
		}
		if (raison.length < 3 || raison.length > 300) {
			return res.status(400).json({ message: "Indique un motif de 3 à 300 caractères." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;
			const cible = await verrouillerCibleModerable(connexion, idCible, req, res);
			if (!cible) {
				await connexion.rollback();
				transactionOuverte = false;
				return;
			}

			const [bannissements] = await connexion.execute(
				`SELECT id FROM moderation_actions
				WHERE target_user_id = ? AND action_type = 'pixel_ban'
					AND reversed_at IS NULL
					AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
				LIMIT 1 FOR UPDATE`,
				[idCible],
			);
			if (bannissements[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Ce joueur est déjà banni de la pose de pixels." });
			}

			const [insertion] = await connexion.execute(
				`INSERT INTO moderation_actions
					(action_type, target_user_id, target_username, moderator_user_id, moderator_username, reason)
				VALUES ('pixel_ban', ?, ?, ?, ?, ?)`,
				[idCible, cible.username, req.moderateur.id, req.moderateur.username, raison],
			);
			await connexion.commit();
			transactionOuverte = false;
			return res.status(201).json({
				message: `${cible.username} ne peut plus poser de pixels.`,
				actionId: String(insertion.insertId),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Bannissement de pose impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le joueur n'a pas pu être banni de la pose." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/users/:userId/clear-pixels", actionsModerationLimitees, async (req, res) => {
		const idCible = req.params.userId;
		const raison = lireMotif(req.body?.reason);
		if (!identifiantValide(idCible)) {
			return res.status(400).json({ message: "L'identifiant du joueur n'est pas valide." });
		}
		if (raison.length < 3 || raison.length > 300) {
			return res.status(400).json({ message: "Indique un motif de 3 à 300 caractères." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;
			const cible = await verrouillerCibleModerable(connexion, idCible, req, res);
			if (!cible) {
				await connexion.rollback();
				transactionOuverte = false;
				return;
			}

			// le verrou de progression bloque ses poses pendant l'opération.
			// la base copie et retire les cases sans les charger une par une dans node.
			const [fresques] = await connexion.execute(
				`SELECT DISTINCT mural_pixels.mural_id, murals.slug
				FROM mural_pixels
				JOIN murals ON murals.id = mural_pixels.mural_id
				WHERE mural_pixels.user_id = ? AND mural_pixels.color <> '#ffffff'`,
				[idCible],
			);
			if (fresques.length === 0) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Ce joueur n'a aucun pixel actif à retirer." });
			}

			const [insertion] = await connexion.execute(
				`INSERT INTO moderation_actions
					(action_type, target_user_id, target_username, moderator_user_id, moderator_username, reason)
				VALUES ('pixel_clear', ?, ?, ?, ?, ?)`,
				[idCible, cible.username, req.moderateur.id, req.moderateur.username, raison],
			);
			const actionId = insertion.insertId;

			// chaque case est sauvegardée avec sa prochaine version pour pouvoir vérifier
			// qu'elle n'a pas été modifiée avant une éventuelle restauration.
			await connexion.execute(
				`INSERT INTO moderation_pixel_snapshots
					(action_id, mural_id, x, y, color, strength, placed_at, cleared_version)
				SELECT ?, mural_id, x, y, color, strength, placed_at, version + 1
				FROM mural_pixels
				WHERE user_id = ? AND color <> '#ffffff'`,
				[actionId, idCible],
			);
			const [pixelsRetires] = await connexion.execute(
				`UPDATE mural_pixels
				SET color = '#ffffff', strength = 1, user_id = NULL,
					placed_at = UTC_TIMESTAMP(), version = version + 1
				WHERE user_id = ? AND color <> '#ffffff'`,
				[idCible],
			);
			const nombrePixelsRetires = Number(pixelsRetires.affectedRows || 0);
			await connexion.commit();
			transactionOuverte = false;

			if (io) {
				for (const { slug } of fresques) {
					io.to(`mural:${slug}`).emit("mural:refresh", { slug });
				}
			}

			return res.status(201).json({
				message: `${nombrePixelsRetires} pixel(s) retiré(s) de la fresque. Tu peux annuler cette action dans le journal.`,
				actionId: String(actionId),
				removedPixels: nombrePixelsRetires,
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Retrait des pixels impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les pixels du joueur n'ont pas pu être retirés." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/actions/:actionId/reverse", actionsModerationLimitees, async (req, res) => {
		const idAction = req.params.actionId;
		if (!identifiantValide(idAction)) {
			return res.status(400).json({ message: "L'identifiant de l'action n'est pas valide." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;
			const [actions] = await connexion.execute(
				"SELECT id, action_type, target_user_id, reversed_at FROM moderation_actions WHERE id = ? LIMIT 1 FOR UPDATE",
				[idAction],
			);
			const action = actions[0];
			if (!action) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette action n'existe plus." });
			}
			if (action.reversed_at) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Cette action a déjà été annulée." });
			}

			let restoredPixels = 0;
			let skippedPixels = 0;
			let slugs = [];
			if (action.action_type === "pixel_clear") {
				const [comptesSnapshots] = await connexion.execute(
					"SELECT COUNT(*) AS nombre FROM moderation_pixel_snapshots WHERE action_id = ?",
					[idAction],
				);
				const nombreSnapshots = Number(comptesSnapshots[0]?.nombre || 0);
				const [fresques] = await connexion.execute(
					`SELECT DISTINCT murals.slug
					FROM moderation_pixel_snapshots
					JOIN murals ON murals.id = moderation_pixel_snapshots.mural_id
					WHERE moderation_pixel_snapshots.action_id = ?`,
					[idAction],
				);
				slugs = fresques.map((fresque) => fresque.slug);

				if (action.target_user_id && nombreSnapshots > 0) {
					// seules les cases encore vides et restées à la version du retrait sont
					// restaurées, afin de ne pas écraser une pose faite entre-temps.
					const [resultat] = await connexion.execute(
						`UPDATE mural_pixels
						JOIN moderation_pixel_snapshots
							ON moderation_pixel_snapshots.mural_id = mural_pixels.mural_id
							AND moderation_pixel_snapshots.x = mural_pixels.x
							AND moderation_pixel_snapshots.y = mural_pixels.y
						SET mural_pixels.color = moderation_pixel_snapshots.color,
							mural_pixels.strength = moderation_pixel_snapshots.strength,
							mural_pixels.user_id = ?,
							mural_pixels.placed_at = moderation_pixel_snapshots.placed_at,
							mural_pixels.version = mural_pixels.version + 1
						WHERE moderation_pixel_snapshots.action_id = ?
							AND mural_pixels.version = moderation_pixel_snapshots.cleared_version
							AND mural_pixels.user_id IS NULL
							AND mural_pixels.color = '#ffffff'`,
						[action.target_user_id, idAction],
					);
					restoredPixels = Number(resultat.affectedRows || 0);
				}
				skippedPixels = Math.max(0, nombreSnapshots - restoredPixels);
			} else if (action.action_type !== "pixel_ban") {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Ce type d'action ne peut pas être annulé ici." });
			}

			await connexion.execute(
				`UPDATE moderation_actions
				SET reversed_at = UTC_TIMESTAMP(), reversed_by = ?, reversed_by_username = ?
				WHERE id = ? AND reversed_at IS NULL`,
				[req.moderateur.id, req.moderateur.username, idAction],
			);
			await connexion.commit();
			transactionOuverte = false;

			if (io) {
				for (const slug of slugs) io.to(`mural:${slug}`).emit("mural:refresh", { slug });
			}

			if (action.action_type === "pixel_ban") {
				return res.json({ message: "Le bannissement de pose a été levé." });
			}
			return res.json({
				message: `${restoredPixels} pixel(s) restauré(s). ${skippedPixels} pixel(s) non restauré(s), car la case a changé depuis le retrait.`,
				restoredPixels,
				skippedPixels,
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Annulation d'une action impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'action n'a pas pu être annulée." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = creerRouteurModeration;
