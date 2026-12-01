const crypto = require("node:crypto");
const express = require("express");
const db = require("./db");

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
				"SELECT mural_pixels.x, mural_pixels.y, mural_pixels.color, users.username FROM mural_pixels LEFT JOIN users ON users.id = mural_pixels.user_id WHERE mural_pixels.mural_id = ? ORDER BY mural_pixels.y, mural_pixels.x",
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

		if (!jeton) {
			return res.status(401).json({ message: "Connecte-toi pour poser un pixel." });
		}
		if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) {
			return res.status(400).json({ message: "Les coordonnées de la case ne sont pas valides." });
		}
		if (!couleurValide(couleur)) {
			return res.status(400).json({ message: "Cette couleur n'est pas disponible." });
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

			// une case déjà occupée garde une seule ligne, mise à jour à chaque nouvelle pose.
			await connexion.execute(
				"INSERT INTO mural_pixels (mural_id, x, y, color, user_id, placed_at) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE color = VALUES(color), user_id = VALUES(user_id), placed_at = VALUES(placed_at)",
				[fresque.id, x, y, couleur, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			const pixel = { x, y, color: couleur, username: utilisateur.username };
			io.to(`mural:${req.params.slug}`).emit("pixel:placed", pixel);

			return res.json({ pixel });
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
