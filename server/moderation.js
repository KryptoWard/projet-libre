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

const reponseSupportLimitee = rateLimit({
	windowMs: 60 * 1000,
	limit: 20,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop de réponses envoyées. Patiente quelques secondes." }),
});

const chatStaffLimite = rateLimit({
	windowMs: 60 * 1000,
	limit: 25,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop de messages envoyés. Patiente quelques secondes." }),
});

const CATEGORIES_ANNONCES = new Set(["update", "event", "community"]);
const LIENS_ANNONCES_AUTORISES = new Set([
	"",
	"index.html",
	"event.html",
	"event2.html",
	"store.html",
	"inventory.html",
	"achievement.html",
	"equipe.html",
	"ranking.html",
	"avenir.html",
	"tuto.html",
	"createroom.html",
	"joinroom.html",
	"archives.html",
	"contact.html",
]);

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

function lirePeriodeRollback(debutValeur, finValeur) {
	if (typeof debutValeur !== "string" || typeof finValeur !== "string") return null;
	const debut = new Date(debutValeur);
	const fin = new Date(finValeur);
	if (!Number.isFinite(debut.getTime()) || !Number.isFinite(fin.getTime())) return null;
	if (debut >= fin || fin.getTime() > Date.now() + 5 * 60 * 1000) return null;
	if (fin.getTime() - debut.getTime() > 7 * 24 * 60 * 60 * 1000) return null;
	const versSql = (date) => date.toISOString().slice(0, 19).replace("T", " ");
	return { debut: versSql(debut), fin: versSql(fin) };
}

async function lirePixelsARetablir(connexion, userId, periode, verrouiller = false) {
	await connexion.execute("SET SESSION cte_max_recursion_depth = 10000");
	const suffixeVerrou = verrouiller ? " FOR UPDATE" : "";
	const [pixels] = await connexion.execute(
		`WITH RECURSIVE historique_recent AS (
			SELECT mural_pixels.mural_id, mural_pixels.x, mural_pixels.y, mural_pixels.version AS version_actuelle,
				mural_pixels.color AS couleur_actuelle, mural_pixels.strength AS solidite_actuelle,
				mural_pixels.user_id AS auteur_actuel, mural_pixels.placed_at AS date_actuelle,
				historique.id, historique.actor_user_id, historique.created_at,
				historique.previous_history_id, historique.previous_color, historique.previous_strength,
				historique.previous_user_id, historique.previous_placed_at, 0 AS profondeur
			FROM mural_pixels
			JOIN mural_pixel_history AS historique ON historique.id = mural_pixels.last_history_id
			WHERE historique.actor_user_id = ?
				AND historique.created_at >= ? AND historique.created_at < ?

			UNION ALL

			SELECT courant.mural_id, courant.x, courant.y, courant.version_actuelle,
				courant.couleur_actuelle, courant.solidite_actuelle, courant.auteur_actuel, courant.date_actuelle,
				historique.id, historique.actor_user_id, historique.created_at,
				historique.previous_history_id, historique.previous_color, historique.previous_strength,
				historique.previous_user_id, historique.previous_placed_at, courant.profondeur + 1
			FROM historique_recent AS courant
			JOIN mural_pixel_history AS historique ON historique.id = courant.previous_history_id
			WHERE historique.actor_user_id = ?
				AND historique.created_at >= ? AND historique.created_at < ?
				AND courant.profondeur < 9999
		), classement AS (
			SELECT historique_recent.*,
				ROW_NUMBER() OVER (PARTITION BY mural_id, x, y ORDER BY profondeur DESC) AS rang
			FROM historique_recent
		)
		SELECT classement.mural_id, murals.slug, murals.name AS mural_name,
			classement.x, classement.y, classement.version_actuelle,
			classement.couleur_actuelle, classement.solidite_actuelle,
			classement.auteur_actuel, classement.date_actuelle,
			classement.id AS historique_actuel,
			classement.previous_history_id AS restore_history_id,
			classement.previous_color AS restore_color,
			classement.previous_strength AS restore_strength,
			classement.previous_user_id AS restore_user_id,
			classement.previous_placed_at AS restore_placed_at
		FROM classement
		JOIN murals ON murals.id = classement.mural_id
		WHERE classement.rang = 1
		ORDER BY classement.mural_id, classement.y, classement.x
		LIMIT 5001${suffixeVerrou}`,
		[userId, periode.debut, periode.fin, userId, periode.debut, periode.fin],
	);
	return pixels;
}

function creerCurseurPixel(pixel) {
	return Buffer.from(JSON.stringify([
		pixel.cursorPlacedAt,
		String(pixel.cursorMuralId),
		Number(pixel.y),
		Number(pixel.x),
	])).toString("base64url");
}

function nettoyerMessageMultiligne(valeur) {
	if (typeof valeur !== "string") return "";
	return valeur
		.replace(/\r\n?/g, "\n")
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, "")
		.trim();
}

function enregistrerSocketStaff(io) {
	if (!io) return;

	io.on("connection", (socket) => {
		socket.on("staff:join", async (repondre) => {
			const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
			let connexion;
			try {
				connexion = await db.getConnection();
				const utilisateur = await lireUtilisateurSession(connexion, socket.request);
				if (!utilisateur) {
					repondreAuClient({ ok: false });
					return;
				}
				const [membresStaff] = await connexion.execute(
					"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1",
					[utilisateur.id],
				);
				if (!membresStaff[0]) {
					repondreAuClient({ ok: false });
					return;
				}
				await socket.join("staff:chat");
				await socket.join("support:staff");
				repondreAuClient({ ok: true });
			} catch (error) {
				console.error("Abonnement au chat staff impossible :", error.code || "erreur base de données");
				repondreAuClient({ ok: false });
			} finally {
				if (connexion) connexion.release();
			}
		});
	});
}

function creerRouteurModeration(io) {
	enregistrerSocketStaff(io);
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

	routeur.get("/users/:userId/rollback-preview", actionsModerationLimitees, async (req, res) => {
		if (!identifiantValide(req.params.userId)) {
			return res.status(400).json({ message: "L'identifiant du joueur n'est pas valide." });
		}
		const periode = lirePeriodeRollback(req.query.since, req.query.until);
		if (!periode) {
			return res.status(400).json({ message: "Choisis une période valide de sept jours maximum, qui ne se termine pas dans le futur." });
		}

		let connexion;
		try {
			connexion = await db.getConnection();
			const pixels = await lirePixelsARetablir(connexion, req.params.userId, periode);
			const parFresque = new Map();
			pixels.forEach((pixel) => {
				const nombre = parFresque.get(pixel.slug) || { slug: pixel.slug, name: pixel.mural_name, count: 0 };
				nombre.count++;
				parFresque.set(pixel.slug, nombre);
			});
			return res.json({
				affectedPixels: pixels.length,
				limitExceeded: pixels.length > 5000,
				murals: Array.from(parFresque.values()),
				from: periode.debut,
				until: periode.fin,
			});
		} catch (error) {
			console.error("Aperçu du retour arrière impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'aperçu du retour arrière n'a pas pu être calculé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/users/:userId/rollback-pixels", actionsModerationLimitees, async (req, res) => {
		const idCible = req.params.userId;
		const periode = lirePeriodeRollback(req.body?.since, req.body?.until);
		const raison = lireMotif(req.body?.reason);
		if (!identifiantValide(idCible)) {
			return res.status(400).json({ message: "L'identifiant du joueur n'est pas valide." });
		}
		if (!periode) {
			return res.status(400).json({ message: "Choisis une période valide de sept jours maximum, qui ne se termine pas dans le futur." });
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

			// le verrou du compte attend la fin de ses poses avant de préparer le retour arrière.
			await synchroniserProgressionUtilisateur(connexion, cible.id);
			const candidates = await lirePixelsARetablir(connexion, cible.id, periode);
			if (candidates.length === 0) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Aucun pixel actif de cette période ne peut être restauré." });
			}
			if (candidates.length > 5000) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Cette période touche plus de 5 000 cases. Réduis la période avant de recommencer." });
			}

			const coordonneesSql = candidates.map(() => "(?, ?, ?)").join(", ");
			const valeursCoordonnees = candidates.flatMap((pixel) => [pixel.mural_id, pixel.x, pixel.y]);
			const [pixelsVerrouilles] = await connexion.execute(
				`SELECT mural_id, x, y, version, last_history_id
				FROM mural_pixels
				WHERE (mural_id, x, y) IN (${coordonneesSql})
				FOR UPDATE`,
				valeursCoordonnees,
			);
			const verrousParCase = new Map(pixelsVerrouilles.map((pixel) => [`${pixel.mural_id}:${pixel.x}:${pixel.y}`, pixel]));
			const pixels = candidates.filter((pixel) => {
				const actuel = verrousParCase.get(`${pixel.mural_id}:${pixel.x}:${pixel.y}`);
				return actuel
					&& Number(actuel.version) === Number(pixel.version_actuelle)
					&& String(actuel.last_history_id) === String(pixel.historique_actuel);
			});
			if (pixels.length === 0) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Les pixels ont changé depuis l'aperçu. Recharge le dossier et relance-le." });
			}

			const [insertion] = await connexion.execute(
				`INSERT INTO moderation_actions
					(action_type, target_user_id, target_username, moderator_user_id, moderator_username, reason)
				VALUES ('pixel_rollback', ?, ?, ?, ?, ?)`,
				[cible.id, cible.username, req.moderateur.id, req.moderateur.username, raison],
			);
			const actionId = insertion.insertId;
			for (let debut = 0; debut < pixels.length; debut += 4000) {
				const lot = pixels.slice(debut, debut + 4000);
				const placeholders = lot.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
				const valeursSnapshots = lot.flatMap((pixel) => [
					actionId,
					pixel.mural_id,
					pixel.x,
					pixel.y,
					pixel.couleur_actuelle,
					pixel.solidite_actuelle,
					pixel.auteur_actuel,
					pixel.date_actuelle,
					pixel.historique_actuel,
					Number(pixel.version_actuelle) + 1,
					pixel.restore_color,
					pixel.restore_strength,
					pixel.restore_user_id,
					pixel.restore_placed_at,
					pixel.restore_history_id,
				]);
				await connexion.execute(
					`INSERT INTO moderation_pixel_snapshots
						(action_id, mural_id, x, y, color, strength, user_id, placed_at, last_history_id,
						cleared_version, rollback_color, rollback_strength, rollback_user_id, rollback_placed_at, rollback_history_id)
					VALUES ${placeholders}`,
					valeursSnapshots,
				);
			}
			const [retour] = await connexion.execute(
				`UPDATE mural_pixels
				JOIN moderation_pixel_snapshots
					ON moderation_pixel_snapshots.mural_id = mural_pixels.mural_id
					AND moderation_pixel_snapshots.x = mural_pixels.x
					AND moderation_pixel_snapshots.y = mural_pixels.y
			SET mural_pixels.color = moderation_pixel_snapshots.rollback_color,
				mural_pixels.strength = moderation_pixel_snapshots.rollback_strength,
				mural_pixels.user_id = moderation_pixel_snapshots.rollback_user_id,
				mural_pixels.placed_at = COALESCE(moderation_pixel_snapshots.rollback_placed_at, UTC_TIMESTAMP()),
				mural_pixels.last_history_id = moderation_pixel_snapshots.rollback_history_id,
				mural_pixels.version = mural_pixels.version + 1
			WHERE moderation_pixel_snapshots.action_id = ?
				AND mural_pixels.version + 1 = moderation_pixel_snapshots.cleared_version`,
				[actionId],
			);
			const pixelsRetablis = Number(retour.affectedRows || 0);
			if (pixelsRetablis === 0) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Aucune case n'a pu être restaurée. Recharge le dossier et recommence." });
			}

			await connexion.commit();
			transactionOuverte = false;
			const slugs = [...new Set(pixels.map((pixel) => pixel.slug))];
			if (io) slugs.forEach((slug) => io.to(`mural:${slug}`).emit("mural:refresh", { slug }));
			return res.status(201).json({
				message: `${pixelsRetablis} pixel(s) restauré(s). Tu peux annuler ce retour arrière dans le journal.`,
				actionId: String(actionId),
				restoredPixels: pixelsRetablis,
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Retour arrière des pixels impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le retour arrière des pixels n'a pas pu être appliqué." });
		} finally {
			if (connexion) connexion.release();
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
					(action_id, mural_id, x, y, color, strength, user_id, placed_at, last_history_id, cleared_version)
				SELECT ?, mural_id, x, y, color, strength, user_id, placed_at, last_history_id, version + 1
				FROM mural_pixels
				WHERE user_id = ? AND color <> '#ffffff'`,
				[actionId, idCible],
			);
			const [pixelsRetires] = await connexion.execute(
				`UPDATE mural_pixels
				SET color = '#ffffff', strength = 1, user_id = NULL,
					placed_at = UTC_TIMESTAMP(), last_history_id = NULL, version = version + 1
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
							mural_pixels.user_id = COALESCE(moderation_pixel_snapshots.user_id, ?),
							mural_pixels.placed_at = moderation_pixel_snapshots.placed_at,
							mural_pixels.last_history_id = moderation_pixel_snapshots.last_history_id,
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
			} else if (action.action_type === "pixel_rollback") {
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
				const [resultat] = await connexion.execute(
					`UPDATE mural_pixels
					JOIN moderation_pixel_snapshots
						ON moderation_pixel_snapshots.mural_id = mural_pixels.mural_id
						AND moderation_pixel_snapshots.x = mural_pixels.x
						AND moderation_pixel_snapshots.y = mural_pixels.y
					SET mural_pixels.color = moderation_pixel_snapshots.color,
						mural_pixels.strength = moderation_pixel_snapshots.strength,
						mural_pixels.user_id = moderation_pixel_snapshots.user_id,
						mural_pixels.placed_at = moderation_pixel_snapshots.placed_at,
						mural_pixels.last_history_id = moderation_pixel_snapshots.last_history_id,
						mural_pixels.version = mural_pixels.version + 1
					WHERE moderation_pixel_snapshots.action_id = ?
						AND mural_pixels.version = moderation_pixel_snapshots.cleared_version`,
					[idAction],
				);
				restoredPixels = Number(resultat.affectedRows || 0);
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

	routeur.get("/threads", async (req, res) => {
		const filtre = typeof req.query.status === "string" ? req.query.status.trim() : "open";
		if (!["open", "resolved", "all"].includes(filtre)) {
			return res.status(400).json({ message: "Filtre de statut invalide." });
		}

		try {
			const conditionStatut = filtre === "all" ? "" : "WHERE st.status = ?";
			const params = filtre === "all" ? [] : [filtre];
			const [fils] = await db.execute(
				`SELECT CAST(st.id AS CHAR) AS id,
					CAST(st.user_id AS CHAR) AS userId,
					users.username,
					st.topic,
					st.coords,
					st.status,
					st.last_sender_role AS lastSenderRole,
					st.closed_by_username AS closedByUsername,
					DATE_FORMAT(st.closed_at, '%Y-%m-%dT%H:%i:%s.000Z') AS closedAt,
					DATE_FORMAT(st.updated_at, '%Y-%m-%dT%H:%i:%s.000Z') AS updatedAt,
					DATE_FORMAT(st.created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt,
					(SELECT COUNT(*) FROM support_messages WHERE thread_id = st.id) AS messageCount,
					(SELECT message FROM support_messages WHERE thread_id = st.id ORDER BY id DESC LIMIT 1) AS lastMessage
				FROM support_threads AS st
				JOIN users ON users.id = st.user_id
				${conditionStatut}
				ORDER BY st.updated_at DESC, st.id DESC
				LIMIT 50`,
				params,
			);
			const [comptes] = await db.execute(
				`SELECT
					SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openCount,
					SUM(CASE WHEN status = 'open' AND last_sender_role = 'user' THEN 1 ELSE 0 END) AS waitingCount
				FROM support_threads`,
			);

			return res.json({
				openCount: Number(comptes[0]?.openCount || 0),
				waitingCount: Number(comptes[0]?.waitingCount || 0),
				threads: fils.map((fil) => ({
					...fil,
					messageCount: Number(fil.messageCount || 0),
				})),
			});
		} catch (error) {
			console.error("Lecture des discussions support impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les discussions n'ont pas pu être chargées." });
		}
	});

	routeur.get("/threads/:threadId", async (req, res) => {
		const threadId = req.params.threadId;
		if (!identifiantValide(threadId)) {
			return res.status(400).json({ message: "L'identifiant de la discussion n'est pas valide." });
		}

		try {
			const [fils] = await db.execute(
				`SELECT CAST(st.id AS CHAR) AS id,
					CAST(st.user_id AS CHAR) AS userId,
					users.username,
					st.topic,
					st.coords,
					st.status,
					st.last_sender_role AS lastSenderRole,
					st.closed_by_username AS closedByUsername,
					DATE_FORMAT(st.closed_at, '%Y-%m-%dT%H:%i:%s.000Z') AS closedAt,
					DATE_FORMAT(st.updated_at, '%Y-%m-%dT%H:%i:%s.000Z') AS updatedAt,
					DATE_FORMAT(st.created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM support_threads AS st
				JOIN users ON users.id = st.user_id
				WHERE st.id = ?
				LIMIT 1`,
				[threadId],
			);
			if (!fils[0]) {
				return res.status(404).json({ message: "Cette discussion n'existe plus." });
			}

			const [messages] = await db.execute(
				`SELECT CAST(id AS CHAR) AS id,
					sender_username AS senderUsername,
					is_staff AS isStaff,
					message,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM support_messages
				WHERE thread_id = ?
				ORDER BY id ASC
				LIMIT 200`,
				[threadId],
			);

			return res.json({
				thread: fils[0],
				messages: messages.map((m) => ({ ...m, isStaff: Boolean(m.isStaff) })),
			});
		} catch (error) {
			console.error("Lecture d'une discussion support impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La discussion n'a pas pu être chargée." });
		}
	});

	routeur.post("/threads/:threadId/messages", reponseSupportLimitee, async (req, res) => {
		const threadId = req.params.threadId;
		if (!identifiantValide(threadId)) {
			return res.status(400).json({ message: "L'identifiant de la discussion n'est pas valide." });
		}

		const message = nettoyerMessageMultiligne(req.body?.message);
		if (message.length < 1 || message.length > 1200) {
			return res.status(400).json({ message: "La réponse doit contenir entre 1 et 1200 caractères." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			const [fils] = await connexion.execute(
				"SELECT id, user_id FROM support_threads WHERE id = ? LIMIT 1 FOR UPDATE",
				[threadId],
			);
			const fil = fils[0];
			if (!fil) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette discussion n'existe plus." });
			}

			const [insertion] = await connexion.execute(
				`INSERT INTO support_messages
					(thread_id, sender_id, sender_username, is_staff, message, created_at)
				VALUES (?, ?, ?, 1, ?, UTC_TIMESTAMP())`,
				[threadId, req.moderateur.id, req.moderateur.username, message],
			);

			await connexion.execute(
				`UPDATE support_threads
				SET status = 'open',
					closed_by = NULL,
					closed_by_username = NULL,
					closed_at = NULL,
					last_sender_role = 'staff',
					updated_at = UTC_TIMESTAMP()
				WHERE id = ?`,
				[threadId],
			);

			const [crees] = await connexion.execute(
				`SELECT CAST(id AS CHAR) AS id,
					sender_username AS senderUsername,
					is_staff AS isStaff,
					message,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM support_messages WHERE id = ? LIMIT 1`,
				[insertion.insertId],
			);

			await connexion.commit();
			transactionOuverte = false;

			io?.to(`support:thread:${threadId}`).emit("support:message", { threadId });
			io?.to(`support:user:${fil.user_id}`).emit("support:updated", { threadId });
			io?.to("support:staff").emit("support:updated", { threadId });

			const cree = crees[0];
			return res.status(201).json({
				message: cree ? { ...cree, isStaff: Boolean(cree.isStaff) } : null,
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Envoi de réponse support impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La réponse n'a pas pu être envoyée." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/threads/:threadId/status", actionsModerationLimitees, async (req, res) => {
		const threadId = req.params.threadId;
		const nouveauStatut = typeof req.body?.status === "string" ? req.body.status.trim() : "";
		if (!identifiantValide(threadId)) {
			return res.status(400).json({ message: "L'identifiant de la discussion n'est pas valide." });
		}
		if (!["open", "resolved"].includes(nouveauStatut)) {
			return res.status(400).json({ message: "Statut de discussion invalide." });
		}

		try {
			const [fils] = await db.execute(
				"SELECT id, user_id FROM support_threads WHERE id = ? LIMIT 1",
				[threadId],
			);
			const fil = fils[0];
			if (!fil) {
				return res.status(404).json({ message: "Cette discussion n'existe plus." });
			}

			if (nouveauStatut === "resolved") {
				await db.execute(
					`UPDATE support_threads
					SET status = 'resolved', closed_by = ?, closed_by_username = ?, closed_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
					WHERE id = ?`,
					[req.moderateur.id, req.moderateur.username, threadId],
				);
			} else {
				await db.execute(
					`UPDATE support_threads
					SET status = 'open', closed_by = NULL, closed_by_username = NULL, closed_at = NULL, updated_at = UTC_TIMESTAMP()
					WHERE id = ?`,
					[threadId],
				);
			}

			io?.to(`support:thread:${threadId}`).emit("support:message", { threadId });
			io?.to(`support:user:${fil.user_id}`).emit("support:updated", { threadId });
			io?.to("support:staff").emit("support:updated", { threadId });

			return res.json({
				status: nouveauStatut,
				message: nouveauStatut === "resolved" ? "Discussion clôturée." : "Discussion rouverte.",
			});
		} catch (error) {
			console.error("Mise à jour de la discussion impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le statut de la discussion n'a pas pu être mis à jour." });
		}
	});

	routeur.get("/staff-chat", async (_req, res) => {
		try {
			const [messages] = await db.execute(
				`SELECT * FROM (
					SELECT CAST(id AS CHAR) AS id,
						CAST(user_id AS CHAR) AS userId,
						username,
						message,
						DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
					FROM staff_messages
					ORDER BY id DESC
					LIMIT 80
				) AS recent
				ORDER BY CAST(recent.id AS UNSIGNED) ASC`,
			);
			return res.json({ messages });
		} catch (error) {
			console.error("Lecture du chat staff impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger le salon staff." });
		}
	});

	routeur.post("/staff-chat", chatStaffLimite, async (req, res) => {
		const message = nettoyerMessageMultiligne(req.body?.message);
		if (message.length < 1 || message.length > 800) {
			return res.status(400).json({ message: "Le message doit contenir entre 1 et 800 caractères." });
		}

		try {
			const [insertion] = await db.execute(
				"INSERT INTO staff_messages (user_id, username, message, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())",
				[req.moderateur.id, req.moderateur.username, message],
			);
			const [lignes] = await db.execute(
				`SELECT CAST(id AS CHAR) AS id,
					CAST(user_id AS CHAR) AS userId,
					username,
					message,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM staff_messages WHERE id = ? LIMIT 1`,
				[insertion.insertId],
			);
			io?.to("staff:chat").emit("staff:chat:new");
			return res.status(201).json({ message: lignes[0] || null });
		} catch (error) {
			console.error("Envoi dans le chat staff impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le message n'a pas pu être envoyé." });
		}
	});

	routeur.get("/announcements", async (_req, res) => {
		try {
			const [annonces] = await db.execute(
				`SELECT CAST(id AS CHAR) AS id,
					title,
					category,
					body,
					link_url AS linkUrl,
					link_label AS linkLabel,
					is_featured AS isFeatured,
					author_username AS authorUsername,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM site_announcements
				ORDER BY id DESC
				LIMIT 50`,
			);
			return res.json({
				announcements: annonces.map((annonce) => ({
					...annonce,
					isFeatured: Boolean(annonce.isFeatured),
				})),
			});
		} catch (error) {
			console.error("Lecture des annonces staff impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger les annonces." });
		}
	});

	routeur.post("/announcements", actionsModerationLimitees, async (req, res) => {
		const corps = req.body || {};
		const title = lireMotif(corps.title);
		const category = typeof corps.category === "string" ? corps.category.trim() : "";
		const body = nettoyerMessageMultiligne(corps.body);
		const linkUrl = typeof corps.linkUrl === "string" ? corps.linkUrl.trim() : "";
		const linkLabelBrut = lireMotif(corps.linkLabel);
		const isFeatured = Boolean(corps.isFeatured);

		if (title.length < 3 || title.length > 120) {
			return res.status(400).json({ message: "Le titre doit contenir entre 3 et 120 caractères." });
		}
		if (!CATEGORIES_ANNONCES.has(category)) {
			return res.status(400).json({ message: "Choisis une catégorie valide." });
		}
		if (body.length < 10 || body.length > 1500) {
			return res.status(400).json({ message: "Le texte de l'annonce doit contenir entre 10 et 1500 caractères." });
		}
		if (!LIENS_ANNONCES_AUTORISES.has(linkUrl)) {
			return res.status(400).json({ message: "La page liée sélectionnée n'est pas autorisée." });
		}
		if (linkUrl && linkLabelBrut && (linkLabelBrut.length < 2 || linkLabelBrut.length > 40)) {
			return res.status(400).json({ message: "Le libellé du bouton doit contenir entre 2 et 40 caractères." });
		}

		const linkLabel = linkUrl ? (linkLabelBrut || "Voir la page") : null;

		try {
			const [insertion] = await db.execute(
				`INSERT INTO site_announcements
					(title, category, body, link_url, link_label, is_featured, author_id, author_username, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
				[
					title,
					category,
					body,
					linkUrl || null,
					linkLabel,
					isFeatured ? 1 : 0,
					req.moderateur.id,
					req.moderateur.username,
				],
			);

			io?.emit("announcement:new");
			return res.status(201).json({
				id: String(insertion.insertId),
				message: "Annonce publiée sur le site.",
			});
		} catch (error) {
			console.error("Publication d'annonce impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'annonce n'a pas pu être publiée." });
		}
	});

	routeur.delete("/announcements/:announcementId", actionsModerationLimitees, async (req, res) => {
		const idAnnonce = req.params.announcementId;
		if (!identifiantValide(idAnnonce)) {
			return res.status(400).json({ message: "L'identifiant de l'annonce n'est pas valide." });
		}

		try {
			const [resultat] = await db.execute(
				"DELETE FROM site_announcements WHERE id = ?",
				[idAnnonce],
			);
			if (!resultat.affectedRows) {
				return res.status(404).json({ message: "Cette annonce n'existe plus." });
			}
			return res.json({ message: "Annonce supprimée." });
		} catch (error) {
			console.error("Suppression d'annonce impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'annonce n'a pas pu être supprimée." });
		}
	});

	return routeur;
}

module.exports = creerRouteurModeration;
