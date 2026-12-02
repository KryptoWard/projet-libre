const crypto = require("node:crypto");
const express = require("express");
const db = require("./db");
const {
	BASE_COLORS,
	MAX_PIXEL_STOCK,
	STORE_PACKS,
	SOLIDIFY_LEVELS,
	REWARD_PIXELS_STEP,
	REWARD_COINS_AMOUNT,
} = require("../src/public/js/catalog");
const {
	synchroniserProgressionUtilisateur,
	construireEtatProgression,
} = require("./progression");

const COULEURS_BASE_AUTORISEES = new Set(BASE_COLORS.map((c) => c.toLowerCase()));

function creerRouteurMural(io) {
	const routeur = express.Router();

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

	routeur.get("/:slug/pixels", async (req, res) => {
		res.set("Cache-Control", "no-store");

		try {
			const [fresques] = await db.execute(
				"SELECT id, slug, width, height FROM murals WHERE slug = ? LIMIT 1",
				[req.params.slug],
			);
			const fresque = fresques[0];
			if (!fresque) {
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}

			// seules les cases déjà posées sont envoyées, car les autres sont blanches par défaut.
			const [pixels] = await db.execute(
				"SELECT mural_pixels.x, mural_pixels.y, mural_pixels.color, mural_pixels.strength, users.username FROM mural_pixels LEFT JOIN users ON users.id = mural_pixels.user_id WHERE mural_pixels.mural_id = ? ORDER BY mural_pixels.y, mural_pixels.x",
				[fresque.id],
			);

			return res.json({
				mural: { slug: fresque.slug, width: fresque.width, height: fresque.height },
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
			const [fresques] = await connexion.execute(
				"SELECT id, width, height, is_open FROM murals WHERE slug = ? LIMIT 1",
				[req.params.slug],
			);
			const fresque = fresques[0];
			if (!fresque) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette fresque n'existe pas." });
			}
			if (!fresque.is_open) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Cette fresque est fermée aux nouvelles poses." });
			}
			if (x >= fresque.width || y >= fresque.height) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Cette case n'existe pas dans la fresque." });
			}

			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);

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
				"SELECT color, strength, user_id FROM mural_pixels WHERE mural_id = ? AND x = ? AND y = ? FOR UPDATE",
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

			if (Number(ligne.pixel_stock) < coutTotal) {
				await connexion.rollback();
				transactionOuverte = false;
				const messageRefus = coutBase > 1
					? `Cette case est solidifiée (solidité ${coutBase}) : il te faut ${coutTotal} pixels en réserve (${ligne.pixel_stock} disponibles).`
					: `Réserve insuffisante : il te faut ${coutTotal} pixel(s) (${ligne.pixel_stock} disponible(s)).`;
				return res.status(400).json({ message: messageRefus });
			}

			const nouvelleSolidite = 1 + renfort;
			const etaitPlein = Number(ligne.pixel_stock) >= MAX_PIXEL_STOCK;
			const nouveauStock = Number(ligne.pixel_stock) - coutTotal;
			const nouveauStockMajMs = etaitPlein ? maintenant : Number(ligne.stock_updated_ms || maintenant);
			const ancienTotalPoses = Number(ligne.pixels_placed_total || 0);
			const nouveauTotalPoses = ancienTotalPoses + 1;
			const paliersFranchis = Math.floor(nouveauTotalPoses / REWARD_PIXELS_STEP) - Math.floor(ancienTotalPoses / REWARD_PIXELS_STEP);
			const piecesGagnees = paliersFranchis > 0 ? paliersFranchis * REWARD_COINS_AMOUNT : 0;
			const nouveauSoldePieces = Number(ligne.coins || 0) + piecesGagnees;

			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ?, pixels_placed_total = ?, coins = ? WHERE user_id = ?",
				[nouveauStock, nouveauStockMajMs, nouveauTotalPoses, nouveauSoldePieces, utilisateur.id],
			);

			// une case déjà occupée garde une seule ligne, mise à jour à chaque nouvelle pose.
			await connexion.execute(
				"INSERT INTO mural_pixels (mural_id, x, y, color, strength, user_id, placed_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE color = VALUES(color), strength = VALUES(strength), user_id = VALUES(user_id), placed_at = VALUES(placed_at)",
				[fresque.id, x, y, couleur, nouvelleSolidite, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			ligne.pixel_stock = nouveauStock;
			ligne.stock_updated_ms = nouveauStockMajMs;
			ligne.pixels_placed_total = nouveauTotalPoses;
			ligne.coins = nouveauSoldePieces;

			const pixel = { x, y, color: couleur, strength: nouvelleSolidite, username: utilisateur.username };
			io.to(`mural:${req.params.slug}`).emit("pixel:placed", pixel);

			return res.json({
				pixel,
				pixelsSpent: coutTotal,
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

	return routeur;
}

module.exports = creerRouteurMural;
