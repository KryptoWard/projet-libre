const crypto = require("node:crypto");
const express = require("express");
const db = require("./db");
const {
	BASE_COLORS,
	STORE_PACKS,
	SOLIDIFY_LEVELS,
	getMaxPixelStockForLevel,
	REWARD_PIXELS_STEP,
	REWARD_COINS_AMOUNT,
} = require("../src/public/js/catalog");
const {
	synchroniserProgressionUtilisateur,
	construireEtatProgression,
	lireSessionUtilisateur,
} = require("./progression");
const { estSalonPrive, lireAccesSalon } = require("./rooms");

const COULEURS_BASE_AUTORISEES = new Set(BASE_COLORS.map((c) => c.toLowerCase()));
const FRESQUES_AVEC_ACCES_ILLIMITE = new Set(["main", "forest", "traversee-aventureuse"]);

function creerRouteurMural(io) {
	const routeur = express.Router();

	// après une pose, les autres onglets du même joueur reçoivent le stock à jour.
	function diffuserEtatReserve(utilisateurId, slug, ligne, maintenant) {
		const progression = construireEtatProgression(ligne, [], maintenant);
		io.to(`progression:${utilisateurId}`).emit("stock:updated", {
			pixelStock: progression.pixelStock,
			maxPixelStock: progression.maxPixelStock,
			nextPixelMs: progression.nextPixelMs,
			regenIntervalMs: progression.regenIntervalMs,
			pixelsPerMinute: progression.pixelsPerMinute,
			unlimitedPixels: FRESQUES_AVEC_ACCES_ILLIMITE.has(slug) && progression.unlimitedPixels,
			unlimitedPixelsUntil: progression.unlimitedPixelsUntil,
		});
	}

	// Les fresques publiques restent accessibles sans session. Le slug d’un salon seul ne donne aucun droit.
	routeur.use("/:slug", async (req, res, next) => {
		if (!estSalonPrive(req.params.slug)) return next();
		res.set("Cache-Control", "no-store");
		try {
			const utilisateur = await lireSessionUtilisateur(db, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour ouvrir ce salon." });
			const salon = await lireAccesSalon(db, req.params.slug, utilisateur.id);
			if (!salon) return res.status(404).json({ message: "Rejoins ce salon avec son code d’invitation et son mot de passe." });
			if (salon.expired) return res.status(410).json({ code: "MURAL_CLOSED", message: "Ce salon a expiré." });
			return next();
		} catch (error) {
			console.error("Vérification de l’accès au salon impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L’accès à ce salon n’a pas pu être vérifié." });
		}
	});

	function lireCookie(req, nom) {
		const cookie = req.headers.cookie
			?.split(";")
			.map((partie) => partie.trim())
			.find((partie) => partie.startsWith(`${nom}=`));
		return cookie ? cookie.slice(nom.length + 1) : "";
	}

	function couleurValide(couleur) {
		return /^#[0-9a-f]{6}$/i.test(couleur)
			|| /^special:(gold|silver|bronze|sunset|ocean|galaxy)$/.test(couleur);
	}

	function couleurDebloqueePourJoueur(couleurNormalisee, idsAchats) {
		if (COULEURS_BASE_AUTORISEES.has(couleurNormalisee)) return true;
		const setAchats = new Set(idsAchats);
		return STORE_PACKS.some((pack) =>
			setAchats.has(pack.id) && pack.colors.some((c) => c.toLowerCase() === couleurNormalisee),
		);
	}

	// l'api compare les dates à utc pour que l'heure de la machine ne change pas le calendrier.
	async function lireFresque(connexion, slug, verrouiller = false) {
		const [fresques] = await connexion.execute(
			`SELECT id, slug, name, width, height, is_open,
				opens_at_utc > UTC_TIMESTAMP(3) AS is_scheduled,
				closes_at_utc <= UTC_TIMESTAMP(3) AS is_ended,
				DATE_FORMAT(opens_at_utc, '%Y-%m-%dT%H:%i:%sZ') AS opens_at,
				DATE_FORMAT(closes_at_utc, '%Y-%m-%dT%H:%i:%sZ') AS closes_at,
				TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', UTC_TIMESTAMP(3)) DIV 1000 AS server_now
			FROM murals WHERE slug = ? LIMIT 1${verrouiller ? " FOR UPDATE" : ""}`,
			[slug],
		);
		return fresques[0];
	}

	function decrireFresque(fresque) {
		const isScheduled = Boolean(fresque.is_open && fresque.is_scheduled);
		const isEnded = Boolean(fresque.closes_at && fresque.is_ended);
		return {
			slug: fresque.slug,
			name: fresque.name,
			width: fresque.width,
			height: fresque.height,
			isOpen: Boolean(fresque.is_open) && !isScheduled && !isEnded,
			isScheduled,
			isEnded,
			opensAt: fresque.opens_at,
			closesAt: fresque.closes_at,
			serverNow: Number(fresque.server_now),
		};
	}

	function decrireBombe(bombe, serverNow) {
		if (!bombe) return null;
		return {
			id: String(bombe.id),
			x: Number(bombe.x),
			y: Number(bombe.y),
			rewardPixels: Number(bombe.reward_pixels),
			expiresAt: bombe.expires_at,
			serverNow: Number(serverNow),
		};
	}

	// le verrou sur la fresque empêche deux visites simultanées de créer deux bombes.
	routeur.get("/:slug/bomb", async (req, res) => {
		res.set("Cache-Control", "no-store");
		if (req.params.slug !== "traversee-aventureuse") {
			return res.status(404).json({ message: "Aucun largage n'est prévu sur cette fresque." });
		}

		let connexion;
		let transactionOuverte = false;
		let bombeCreee = null;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			const fresque = await lireFresque(connexion, req.params.slug, true);
			if (!fresque) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}

			const etat = decrireFresque(fresque);
			if (!etat.isOpen) {
				await connexion.commit();
				transactionOuverte = false;
				return res.json({ bomb: null, mural: etat });
			}

			// les anciennes bombes restent en historique pour garder le délai entre deux apparitions.
			const [bombesActives] = await connexion.execute(
				`SELECT id, x, y, reward_pixels,
					DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%sZ') AS expires_at
				FROM mural_pickups
				WHERE mural_id = ? AND claimed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
				ORDER BY id DESC LIMIT 1`,
				[fresque.id],
			);

			let bombe = bombesActives[0];
			if (!bombe) {
				const [dernieresBombes] = await connexion.execute(
					`SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', created_at) DIV 1000 AS created_at_ms
					FROM mural_pickups WHERE mural_id = ? ORDER BY id DESC LIMIT 1`,
					[fresque.id],
				);
				const dernierLargage = dernieresBombes[0]
					? Number(dernieresBombes[0].created_at_ms)
					: Date.parse(etat.opensAt);
				const pretAApparaitre = Number.isFinite(dernierLargage)
					&& etat.serverNow - dernierLargage >= 5 * 60 * 1000;

				if (pretAApparaitre) {
					const x = crypto.randomInt(Number(fresque.width));
					const y = crypto.randomInt(Number(fresque.height));
					const [insertion] = await connexion.execute(
						`INSERT INTO mural_pickups (mural_id, x, y, reward_pixels, created_at, expires_at)
						VALUES (?, ?, ?, 5, UTC_TIMESTAMP(3), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 SECOND))`,
						[fresque.id, x, y],
					);
					const [nouvellesBombes] = await connexion.execute(
						`SELECT id, x, y, reward_pixels,
							DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%sZ') AS expires_at
						FROM mural_pickups WHERE id = ? LIMIT 1`,
						[insertion.insertId],
					);
					bombe = nouvellesBombes[0];
					bombeCreee = decrireBombe(bombe, etat.serverNow);
				}
			}

			await connexion.commit();
			transactionOuverte = false;
			if (bombeCreee) io.to(`mural:${req.params.slug}`).emit("bomb:spawned", bombeCreee);
			return res.json({ bomb: decrireBombe(bombe, etat.serverNow), mural: etat });
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Lecture du largage impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le largage n'a pas pu être chargé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/:slug/bomb/:bombId/claim", async (req, res) => {
		res.set("Cache-Control", "no-store");
		if (req.params.slug !== "traversee-aventureuse") {
			return res.status(404).json({ message: "Aucun largage n'est prévu sur cette fresque." });
		}

		const jeton = lireCookie(req, "fnd_session");
		if (!jeton) return res.status(401).json({ message: "Connecte-toi pour récupérer les pixels." });
		if (!/^\d+$/.test(req.params.bombId)) {
			return res.status(400).json({ message: "Cette bombe n'est pas disponible." });
		}

		const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			const [sessions] = await connexion.execute(
				"SELECT users.id FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1",
				[empreinte],
			);
			const utilisateur = sessions[0];
			if (!utilisateur) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(401).json({ message: "Ta session a expiré. Reconnecte-toi." });
			}

			const fresque = await lireFresque(connexion, req.params.slug, true);
			if (!fresque) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}
			const etat = decrireFresque(fresque);
			if (!etat.isOpen) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Cette fresque n'accepte plus de récupération." });
			}

			// la ligne verrouillée garantit qu'un largage ne peut être réclamé qu'une fois.
			const [bombes] = await connexion.execute(
				`SELECT id, reward_pixels, claimed_at,
					expires_at <= UTC_TIMESTAMP(3) AS is_expired
				FROM mural_pickups
				WHERE id = ? AND mural_id = ? FOR UPDATE`,
				[req.params.bombId, fresque.id],
			);
			const bombe = bombes[0];
			if (!bombe || bombe.claimed_at || Number(bombe.is_expired)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(410).json({ message: "Cette bombe a déjà été récupérée ou a disparu." });
			}

			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const capaciteMax = getMaxPixelStockForLevel(ligne.stock_level);
			const stockActuel = Number(ligne.pixel_stock || 0);
			if (stockActuel >= capaciteMax) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Ta réserve de pixels est déjà pleine." });
			}

			const pixelsAjoutes = Math.min(Number(bombe.reward_pixels), capaciteMax - stockActuel);
			const nouveauStock = stockActuel + pixelsAjoutes;
			const nouveauTimestamp = nouveauStock >= capaciteMax
				? maintenant
				: Number(ligne.stock_updated_ms || maintenant);
			// l'ajout de pixels et la fermeture de la bombe sont enregistrés ensemble.
			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ? WHERE user_id = ?",
				[nouveauStock, nouveauTimestamp, utilisateur.id],
			);
			await connexion.execute(
				"UPDATE mural_pickups SET claimed_by = ?, claimed_at = UTC_TIMESTAMP(3) WHERE id = ?",
				[utilisateur.id, bombe.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			ligne.pixel_stock = nouveauStock;
			ligne.stock_updated_ms = nouveauTimestamp;
			io.to(`mural:${req.params.slug}`).emit("bomb:claimed", { id: String(bombe.id) });
			return res.json({
				pixelsAdded: pixelsAjoutes,
				progression: construireEtatProgression(ligne, idsAchats, maintenant),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Récupération du largage impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les pixels n'ont pas pu être récupérés." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.get("/:slug/status", async (req, res) => {
		res.set("Cache-Control", "no-store");
		try {
			const fresque = await lireFresque(db, req.params.slug);
			if (!fresque) {
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}
			return res.json({ mural: decrireFresque(fresque) });
		} catch (error) {
			console.error("Lecture de l'état de la fresque impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'état de la fresque n'a pas pu être chargé." });
		}
	});

	routeur.get("/:slug/pixels", async (req, res) => {
		res.set("Cache-Control", "no-store");

		try {
			const fresque = await lireFresque(db, req.params.slug);
			if (!fresque) {
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}

			// seules les cases déjà posées sont envoyées, car les autres sont blanches par défaut.
			const [pixels] = await db.execute(
				"SELECT mural_pixels.x, mural_pixels.y, mural_pixels.color, mural_pixels.strength, users.username FROM mural_pixels LEFT JOIN users ON users.id = mural_pixels.user_id WHERE mural_pixels.mural_id = ? ORDER BY mural_pixels.y, mural_pixels.x",
				[fresque.id],
			);

			return res.json({
				mural: decrireFresque(fresque),
				pixels,
			});
		} catch (error) {
			console.error("Lecture de la fresque impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La fresque n'a pas pu être chargée." });
		}
	});

	routeur.post("/:slug/pixels", async (req, res) => {
		res.set("Cache-Control", "no-store");
		const jeton = lireCookie(req, "fnd_session");
		const x = req.body?.x;
		const y = req.body?.y;
		const couleur = typeof req.body?.color === "string" ? req.body.color.toLowerCase() : "";
		const renfort = Number.isSafeInteger(req.body?.reinforce) ? req.body.reinforce : 0;

		if (!jeton) {
			return res.status(401).json({ message: "Connecte-toi pour poser un pixel." });
		}
		if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) {
			return res.status(400).json({ message: "Les coordonnées de la case ne sont pas valides." });
		}
		if (!couleurValide(couleur)) {
			return res.status(400).json({ message: "Cette couleur n'est pas disponible." });
		}
		if (renfort < 0) {
			return res.status(400).json({ message: "Le niveau de solidification demandé est invalide." });
		}

		const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			// le jeton brut reste dans le cookie, tandis que la base ne contient que son empreinte.
			const [sessions] = await connexion.execute(
				"SELECT users.id, users.username FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1",
				[empreinte],
			);
			const utilisateur = sessions[0];
			if (!utilisateur) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(401).json({ message: "Ta session a expiré. Reconnecte-toi." });
			}

			// la vérification des limites évite d'enregistrer une case hors de la grille.
			const fresque = await lireFresque(connexion, req.params.slug);
			if (!fresque) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}
			if (!fresque.is_open || fresque.is_ended) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ code: "MURAL_CLOSED", message: "Cette fresque est fermée aux nouvelles poses." });
			}
			if (fresque.is_scheduled) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ code: "MURAL_SCHEDULED", message: "Cette fresque n'est pas encore ouverte." });
			}
			if (x >= fresque.width || y >= fresque.height) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Cette case n'existe pas dans la fresque." });
			}

			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const [bannissements] = await connexion.execute(
				`SELECT id FROM moderation_actions
				WHERE target_user_id = ? AND action_type = 'pixel_ban'
					AND reversed_at IS NULL
					AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
				LIMIT 1`,
				[utilisateur.id],
			);
			if (bannissements[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Ton compte ne peut plus poser de pixels." });
			}

			if (!couleurDebloqueePourJoueur(couleur, idsAchats)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Débloque d'abord ce pack dans la boutique pour utiliser cette couleur." });
			}

			const niveauSolidify = Math.min(Number(ligne.solidify_level || 0), SOLIDIFY_LEVELS.length - 1);
			const maxRenfort = SOLIDIFY_LEVELS[niveauSolidify].maxReinforce;
			if (renfort > maxRenfort) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Ce niveau de solidification n'est pas encore débloqué sur ton compte." });
			}

			const [casesExistantes] = await connexion.execute(
				"SELECT color, strength, user_id, last_history_id, placed_at FROM mural_pixels WHERE mural_id = ? AND x = ? AND y = ? FOR UPDATE",
				[fresque.id, x, y],
			);
			const caseExistante = casesExistantes[0];
			const appartientAutreJoueur = Boolean(
				caseExistante
				&& caseExistante.user_id !== utilisateur.id
				&& String(caseExistante.color || "").toLowerCase() !== "#ffffff",
			);
			const coutBase = appartientAutreJoueur ? Math.max(1, Number(caseExistante.strength || 1)) : 1;
			const coutTotal = coutBase + renfort;

			const pixelsIllimites = FRESQUES_AVEC_ACCES_ILLIMITE.has(fresque.slug)
				&& Number(ligne.unlimited_pixels_active || 0) === 1;
			if (!pixelsIllimites && Number(ligne.pixel_stock) < coutTotal) {
				await connexion.rollback();
				transactionOuverte = false;
				const messageRefus = coutBase > 1
					? `Cette case est solidifiée (solidité ${coutBase}) : il te faut ${coutTotal} pixels en réserve (${ligne.pixel_stock} disponibles).`
					: `Réserve insuffisante : il te faut ${coutTotal} pixel(s) (${ligne.pixel_stock} disponible(s)).`;
				return res.status(400).json({ message: messageRefus });
			}

			const nouvelleSolidite = 1 + renfort;
			const capaciteMax = getMaxPixelStockForLevel(ligne.stock_level);
			const etaitPlein = Number(ligne.pixel_stock) >= capaciteMax;
			// l'accès temporaire ne dépense pas le stock, mais la pose garde son historique normal.
			const nouveauStock = pixelsIllimites
				? Number(ligne.pixel_stock_avant_illimite ?? ligne.pixel_stock)
				: Number(ligne.pixel_stock) - coutTotal;
			const nouveauStockMajMs = pixelsIllimites
				? Number(ligne.stock_updated_ms || maintenant)
				: etaitPlein ? maintenant : Number(ligne.stock_updated_ms || maintenant);
			const ancienTotalPoses = Number(ligne.pixels_placed_total || 0);
			const posesComptees = estSalonPrive(fresque.slug) ? 0 : 1;
			const nouveauTotalPoses = ancienTotalPoses + posesComptees;
			const paliersFranchis = Math.floor(nouveauTotalPoses / REWARD_PIXELS_STEP) - Math.floor(ancienTotalPoses / REWARD_PIXELS_STEP);
			const piecesGagnees = paliersFranchis > 0 ? paliersFranchis * REWARD_COINS_AMOUNT : 0;
			const nouveauSoldePieces = Number(ligne.coins || 0) + piecesGagnees;

			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ?, pixels_placed_total = ?, coins = ? WHERE user_id = ?",
				[nouveauStock, nouveauStockMajMs, nouveauTotalPoses, nouveauSoldePieces, utilisateur.id],
			);

			const [historique] = await connexion.execute(
				`INSERT INTO mural_pixel_history
					(actor_user_id, action_type, mural_id, x, y, previous_history_id,
					previous_color, previous_strength, previous_user_id, previous_placed_at, created_at)
				VALUES (?, 'placement', ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
				[
					utilisateur.id,
					fresque.id,
					x,
					y,
					caseExistante?.last_history_id || null,
					caseExistante?.color || "#ffffff",
					caseExistante?.strength || 1,
					caseExistante?.user_id || null,
					caseExistante?.placed_at || null,
				],
			);

			// l'historique garde la couleur précédente pour les retours arrière de modération.
			await connexion.execute(
				"INSERT INTO mural_pixels (mural_id, x, y, color, strength, version, user_id, placed_at, last_history_id) VALUES (?, ?, ?, ?, ?, 1, ?, UTC_TIMESTAMP(), ?) ON DUPLICATE KEY UPDATE color = VALUES(color), strength = VALUES(strength), version = version + 1, user_id = VALUES(user_id), placed_at = VALUES(placed_at), last_history_id = VALUES(last_history_id)",
				[fresque.id, x, y, couleur, nouvelleSolidite, utilisateur.id, historique.insertId],
			);
			await connexion.commit();
			transactionOuverte = false;

			ligne.pixel_stock = nouveauStock;
			ligne.stock_updated_ms = nouveauStockMajMs;
			ligne.pixels_placed_total = nouveauTotalPoses;
			ligne.coins = nouveauSoldePieces;

			const pixel = { x, y, color: couleur, strength: nouvelleSolidite, username: utilisateur.username };
			io.to(`mural:${req.params.slug}`).emit("pixel:placed", pixel);
			diffuserEtatReserve(utilisateur.id, fresque.slug, ligne, maintenant);

			return res.json({
				pixel,
				pixelsSpent: pixelsIllimites ? 0 : coutTotal,
				coinsEarned: piecesGagnees,
				progression: construireEtatProgression(ligne, idsAchats, maintenant),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Enregistrement du pixel impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le pixel n'a pas pu être enregistré." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/:slug/pixels/batch", async (req, res) => {
		res.set("Cache-Control", "no-store");
		const pixelsRecus = req.body?.pixels;
		const couleur = typeof req.body?.color === "string" ? req.body.color.toLowerCase() : "";
		const renfort = Number.isSafeInteger(req.body?.reinforce) ? req.body.reinforce : 0;
		if (!Array.isArray(pixelsRecus) || pixelsRecus.length < 1 || pixelsRecus.length > 300) {
			return res.status(400).json({ message: "Une sélection doit contenir entre 1 et 300 cases." });
		}
		if (!couleurValide(couleur)) {
			return res.status(400).json({ message: "Cette couleur n'est pas disponible." });
		}
		if (renfort < 0) {
			return res.status(400).json({ message: "Le niveau de solidification demandé est invalide." });
		}

		const cases = [];
		const coordonneesVues = new Set();
		for (const pixel of pixelsRecus) {
			const x = pixel?.x;
			const y = pixel?.y;
			if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) {
				return res.status(400).json({ message: "Les coordonnées de la sélection ne sont pas valides." });
			}
			const cle = `${x}:${y}`;
			if (coordonneesVues.has(cle)) {
				return res.status(400).json({ message: "La sélection contient une case en double." });
			}
			coordonneesVues.add(cle);
			cases.push({ x, y });
		}
		cases.sort((a, b) => a.y - b.y || a.x - b.x);

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour peindre une zone." });

			await connexion.beginTransaction();
			transactionOuverte = true;
			const fresque = await lireFresque(connexion, req.params.slug);
			if (!fresque) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}
			if (!fresque.is_open || fresque.is_ended || fresque.is_scheduled) {
				await connexion.rollback();
				transactionOuverte = false;
				const programmee = Boolean(fresque.is_scheduled);
				return res.status(403).json({
					code: programmee ? "MURAL_SCHEDULED" : "MURAL_CLOSED",
					message: programmee ? "Cette fresque n'est pas encore ouverte." : "Cette fresque est fermée aux nouvelles poses.",
				});
			}
			if (cases.some(({ x, y }) => x >= fresque.width || y >= fresque.height)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Une case de la sélection est hors de la fresque." });
			}

			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			if (!idsAchats.includes("tool_area_paint")) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Débloque le pinceau de zone dans la boutique pour utiliser cet outil." });
			}
			const [bannissements] = await connexion.execute(
				`SELECT id FROM moderation_actions
				WHERE target_user_id = ? AND action_type = 'pixel_ban'
					AND reversed_at IS NULL
					AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
				LIMIT 1`,
				[utilisateur.id],
			);
			if (bannissements[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Ton compte ne peut plus poser de pixels." });
			}
			if (!couleurDebloqueePourJoueur(couleur, idsAchats)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Débloque d'abord ce pack dans la boutique pour utiliser cette couleur." });
			}

			const niveauSolidify = Math.min(Number(ligne.solidify_level || 0), SOLIDIFY_LEVELS.length - 1);
			const maxReinforce = SOLIDIFY_LEVELS[niveauSolidify].maxReinforce;
			if (renfort > maxReinforce) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Ce niveau de solidification n'est pas encore débloqué sur ton compte." });
			}

			const coordonneesSql = cases.map(() => "(?, ?)").join(", ");
			const [pixelsExistants] = await connexion.execute(
				`SELECT x, y, color, strength, user_id, last_history_id, placed_at
				FROM mural_pixels
				WHERE mural_id = ? AND (x, y) IN (${coordonneesSql})
				FOR UPDATE`,
				[fresque.id, ...cases.flatMap(({ x, y }) => [x, y])],
			);
			const pixelsParCoordonnee = new Map(pixelsExistants.map((pixel) => [`${pixel.x}:${pixel.y}`, pixel]));
			let pixelsDepenses = 0;
			const poses = cases.map((coord) => {
				const avant = pixelsParCoordonnee.get(`${coord.x}:${coord.y}`) || null;
				const appartientAutreJoueur = Boolean(
					avant
					&& avant.user_id !== utilisateur.id
					&& String(avant.color || "").toLowerCase() !== "#ffffff",
				);
				const coutBase = appartientAutreJoueur ? Math.max(1, Number(avant.strength || 1)) : 1;
				pixelsDepenses += coutBase + renfort;
				return { ...coord, avant, strength: 1 + renfort };
			});
			const pixelsIllimites = FRESQUES_AVEC_ACCES_ILLIMITE.has(fresque.slug)
				&& Number(ligne.unlimited_pixels_active || 0) === 1;
			if (!pixelsIllimites && Number(ligne.pixel_stock) < pixelsDepenses) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({
					message: `Il faut ${pixelsDepenses} pixels pour peindre cette zone, mais ta réserve en contient ${ligne.pixel_stock}.`,
				});
			}

			const stockMaximal = getMaxPixelStockForLevel(ligne.stock_level);
			const etaitPlein = Number(ligne.pixel_stock) >= stockMaximal;
			const nouveauStock = pixelsIllimites
				? Number(ligne.pixel_stock_avant_illimite ?? ligne.pixel_stock)
				: Number(ligne.pixel_stock) - pixelsDepenses;
			const nouveauStockMajMs = pixelsIllimites
				? Number(ligne.stock_updated_ms || maintenant)
				: etaitPlein ? maintenant : Number(ligne.stock_updated_ms || maintenant);
			const posesComptees = estSalonPrive(fresque.slug) ? 0 : poses.length;
			const ancienTotalPoses = Number(ligne.pixels_placed_total || 0);
			const nouveauTotalPoses = ancienTotalPoses + posesComptees;
			const paliersFranchis = Math.floor(nouveauTotalPoses / REWARD_PIXELS_STEP) - Math.floor(ancienTotalPoses / REWARD_PIXELS_STEP);
			const piecesGagnees = paliersFranchis > 0 ? paliersFranchis * REWARD_COINS_AMOUNT : 0;
			const nouveauSoldePieces = Number(ligne.coins || 0) + piecesGagnees;
			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ?, pixels_placed_total = ?, coins = ? WHERE user_id = ?",
				[nouveauStock, nouveauStockMajMs, nouveauTotalPoses, nouveauSoldePieces, utilisateur.id],
			);

			const batchId = crypto.randomUUID();
			const placeholdersHistorique = poses.map(() => "(?, 'area', ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())").join(", ");
			const valeursHistorique = poses.flatMap((pose) => [
				utilisateur.id,
				batchId,
				fresque.id,
				pose.x,
				pose.y,
				pose.avant?.last_history_id || null,
				pose.avant?.color || "#ffffff",
				pose.avant?.strength || 1,
				pose.avant?.user_id || null,
				pose.avant?.placed_at || null,
			]);
			await connexion.execute(
				`INSERT INTO mural_pixel_history
					(actor_user_id, action_type, batch_id, mural_id, x, y, previous_history_id,
					previous_color, previous_strength, previous_user_id, previous_placed_at, created_at)
				VALUES ${placeholdersHistorique}`,
				valeursHistorique,
			);
			const [lignesHistorique] = await connexion.execute(
				"SELECT id, x, y FROM mural_pixel_history WHERE batch_id = ?",
				[batchId],
			);
			if (lignesHistorique.length !== poses.length) {
				throw new Error("L'historique de la zone est incomplet.");
			}
			const historiqueParCase = new Map(
				lignesHistorique.map((ligne) => [`${ligne.x}:${ligne.y}`, String(ligne.id)]),
			);
			const valeursPixels = poses.flatMap((pose) => {
				const historiqueId = historiqueParCase.get(`${pose.x}:${pose.y}`);
				if (!historiqueId) throw new Error("L'historique d'une case est introuvable.");
				return [
					fresque.id,
					pose.x,
					pose.y,
					couleur,
					pose.strength,
					utilisateur.id,
					historiqueId,
				];
			});
			const valeursPixelSql = poses.map(() => "(?, ?, ?, ?, ?, 1, ?, UTC_TIMESTAMP(), ?)").join(", ");
			await connexion.execute(
				`INSERT INTO mural_pixels (mural_id, x, y, color, strength, version, user_id, placed_at, last_history_id)
				VALUES ${valeursPixelSql}
				ON DUPLICATE KEY UPDATE color = VALUES(color), strength = VALUES(strength),
					version = version + 1, user_id = VALUES(user_id), placed_at = VALUES(placed_at),
					last_history_id = VALUES(last_history_id)`,
				valeursPixels,
			);

			await connexion.commit();
			transactionOuverte = false;
			ligne.pixel_stock = nouveauStock;
			ligne.stock_updated_ms = nouveauStockMajMs;
			ligne.pixels_placed_total = nouveauTotalPoses;
			ligne.coins = nouveauSoldePieces;

			const pixels = poses.map((pose) => ({
				x: pose.x,
				y: pose.y,
				color: couleur,
				strength: pose.strength,
				username: utilisateur.username,
			}));
			io.to(`mural:${req.params.slug}`).emit("pixels:placed", pixels);
			diffuserEtatReserve(utilisateur.id, fresque.slug, ligne, maintenant);
			return res.json({
				pixels,
				pixelsPlaced: poses.length,
				pixelsSpent: pixelsIllimites ? 0 : pixelsDepenses,
				coinsEarned: piecesGagnees,
				progression: construireEtatProgression(ligne, idsAchats, maintenant),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Peinture de zone impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La zone n'a pas pu être peinte." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = creerRouteurMural;
