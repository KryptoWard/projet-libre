const crypto = require("node:crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const {
	MAX_PIXEL_STOCK,
	REWARD_PIXELS_STEP,
	REWARD_COINS_AMOUNT,
	REGEN_LEVELS,
	SOLIDIFY_LEVELS,
	STORE_PACKS,
	EMBLEM_COLORS,
	TAG_COLORS,
	NAME_COLORS,
	CUSTOM_CURSORS,
	PURCHASABLE_QUOTES,
} = require("../src/public/js/catalog");

const VALID_GRADES = new Set(["staff", "clan_leader", "clan_member", "builder", "collector", "member"]);

const TOUS_LES_ARTICLES = new Map();
[
	...STORE_PACKS,
	...EMBLEM_COLORS,
	...TAG_COLORS,
	...NAME_COLORS,
	...CUSTOM_CURSORS,
	...PURCHASABLE_QUOTES,
].forEach((article) => {
	TOUS_LES_ARTICLES.set(article.id, article);
});

const actionProgressionLimitee = rateLimit({
	windowMs: 60 * 1000,
	limit: 40,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d'actions rapides. Patiente quelques secondes." }),
});

function lireCookie(req, nom) {
	const cookie = req.headers.cookie
		?.split(";")
		.map((partie) => partie.trim())
		.find((partie) => partie.startsWith(`${nom}=`));
	return cookie ? cookie.slice(nom.length + 1) : "";
}

async function lireSessionUtilisateur(connexion, req) {
	const jeton = lireCookie(req, "fnd_session");
	if (!jeton) return null;
	const empreinte = crypto.createHash("sha256").update(jeton).digest("hex");
	const [sessions] = await connexion.execute(
		"SELECT users.id, users.username FROM user_sessions JOIN users ON users.id = user_sessions.user_id WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > UTC_TIMESTAMP() LIMIT 1",
		[empreinte],
	);
	return sessions[0] || null;
}

function construireEtatProgression(ligne, idsAchats, maintenant = Date.now(), statsFresque = null) {
	const niveauRegen = Math.min(Number(ligne.regen_level || 0), REGEN_LEVELS.length - 1);
	const niveauSolidify = Math.min(Number(ligne.solidify_level || 0), SOLIDIFY_LEVELS.length - 1);
	const palierRegen = REGEN_LEVELS[niveauRegen];
	const palierSolidify = SOLIDIFY_LEVELS[niveauSolidify];

	const stockActuel = Math.min(MAX_PIXEL_STOCK, Number(ligne.pixel_stock || 0));
	const ecouleDepuisMaj = Math.max(0, maintenant - Number(ligne.stock_updated_ms));
	const prochainPixelMs = stockActuel >= MAX_PIXEL_STOCK
		? 0
		: Math.max(250, palierRegen.intervalMs - (ecouleDepuisMaj % palierRegen.intervalMs));
	const totalPoses = Number(ligne.pixels_placed_total || 0);
	const progressionPalier = totalPoses % REWARD_PIXELS_STEP;
	const tagPersonnel = ligne.profile_tag || "JOUE";
	const tagClan = ligne.clan_tag || "";
	const utiliseTagClan = Number(ligne.use_clan_tag || 0) === 1 && Boolean(tagClan);

	return {
		coins: Number(ligne.coins || 0),
		pixelStock: stockActuel,
		maxPixelStock: MAX_PIXEL_STOCK,
		nextPixelMs: prochainPixelMs,
		regenLevel: niveauRegen,
		regenMaxLevel: REGEN_LEVELS.length - 1,
		regenIntervalMs: palierRegen.intervalMs,
		pixelsPerMinute: palierRegen.pixelsPerMinute,
		solidifyLevel: niveauSolidify,
		solidifyMaxLevel: SOLIDIFY_LEVELS.length - 1,
		maxReinforce: palierSolidify.maxReinforce,
		pixelsPlacedTotal: totalPoses,
		rewardProgress: progressionPalier,
		rewardStep: REWARD_PIXELS_STEP,
		rewardCoins: REWARD_COINS_AMOUNT,
		purchases: idsAchats,
		profile: {
			tag: utiliseTagClan ? tagClan : tagPersonnel,
			customTag: tagPersonnel,
			clanTag: tagClan,
			useClanTag: utiliseTagClan,
			clan: ligne.profile_clan || "",
			grade: ligne.equipped_grade || "member",
			emblemColor: ligne.equipped_emblem_color || "",
			tagColor: ligne.equipped_tag_color || "",
			nameColor: ligne.equipped_name_color || "",
			quote: ligne.equipped_quote || "",
			cursor: ligne.equipped_cursor || "",
		},
		muralStats: statsFresque,
	};
}

async function synchroniserProgressionUtilisateur(connexion, userId) {
	const maintenant = Date.now();
	await connexion.execute(
		"INSERT IGNORE INTO user_progression (user_id, stock_updated_ms) VALUES (?, ?)",
		[userId, maintenant],
	);

	const [lignes] = await connexion.execute(
		`SELECT user_progression.*, COALESCE(clans.tag, '') AS clan_tag
		FROM user_progression
		LEFT JOIN clans ON clans.name = user_progression.profile_clan
		WHERE user_progression.user_id = ? FOR UPDATE`,
		[userId],
	);
	const ligne = lignes[0];
	const niveauRegen = Math.min(Number(ligne.regen_level || 0), REGEN_LEVELS.length - 1);
	const intervalleMs = REGEN_LEVELS[niveauRegen].intervalMs;
	const stockMajMs = Number(ligne.stock_updated_ms || maintenant);
	const stockActuel = Number(ligne.pixel_stock || 0);
	const ecouleMs = Math.max(0, maintenant - stockMajMs);
	const pixelsGagnes = Math.floor(ecouleMs / intervalleMs);

	if (stockActuel >= MAX_PIXEL_STOCK) {
		if (stockActuel > MAX_PIXEL_STOCK || stockMajMs !== maintenant) {
			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ? WHERE user_id = ?",
				[MAX_PIXEL_STOCK, maintenant, userId],
			);
			ligne.pixel_stock = MAX_PIXEL_STOCK;
			ligne.stock_updated_ms = maintenant;
		}
	} else if (pixelsGagnes > 0) {
		const nouveauStock = Math.min(MAX_PIXEL_STOCK, stockActuel + pixelsGagnes);
		const nouveauTimestamp = nouveauStock >= MAX_PIXEL_STOCK
			? maintenant
			: stockMajMs + pixelsGagnes * intervalleMs;
		await connexion.execute(
			"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ? WHERE user_id = ?",
			[nouveauStock, nouveauTimestamp, userId],
		);
		ligne.pixel_stock = nouveauStock;
		ligne.stock_updated_ms = nouveauTimestamp;
	}

	const [achats] = await connexion.execute(
		"SELECT item_id FROM user_purchases WHERE user_id = ?",
		[userId],
	);
	const idsAchats = achats.map((a) => a.item_id);

	return { ligne, idsAchats, maintenant };
}

async function lireStatsFresquePrincipale(connexion, userId) {
	const [lignes] = await connexion.execute(
		"SELECT COUNT(*) AS total_colored, COALESCE(SUM(CASE WHEN mural_pixels.user_id = ? THEN 1 ELSE 0 END), 0) AS owned_colored FROM mural_pixels JOIN murals ON murals.id = mural_pixels.mural_id WHERE murals.slug = 'main' AND LOWER(mural_pixels.color) <> '#ffffff'",
		[userId],
	);
	return {
		ownedPixels: Number(lignes[0]?.owned_colored || 0),
		totalColoredPixels: Number(lignes[0]?.total_colored || 0),
	};
}

function nettoyerTag(valeur) {
	const propre = String(valeur || "")
		.toUpperCase()
		.replace(/[^A-Z0-9_-]/g, "")
		.slice(0, 4);
	return propre.length >= 2 ? propre : "JOUE";
}

function creerRouteurProgression() {
	const routeur = express.Router();

	routeur.get("/me", async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Aucune session active." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const statsFresque = await lireStatsFresquePrincipale(connexion, utilisateur.id);
			await connexion.commit();
			transactionOuverte = false;

			return res.json({
				user: utilisateur,
				progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Lecture de la progression impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger tes données joueur." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/buy", actionProgressionLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const type = typeof req.body?.type === "string" ? req.body.type : "";
		const itemId = typeof req.body?.itemId === "string" ? req.body.itemId : "";

		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour effectuer un achat." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne, idsAchats } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const maintenant = Date.now();
			let messageConfirmation = "Achat effectué.";

			if (type === "upgrade_regen") {
				const prochainNiveau = Number(ligne.regen_level || 0) + 1;
				const palier = REGEN_LEVELS[prochainNiveau];
				if (!palier) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Ta cadence de régénération est déjà au niveau maximum." });
				}
				if (Number(ligne.coins) < palier.price) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Tu n'as pas assez de pièces pour cette amélioration." });
				}

				const nouveauSolde = Number(ligne.coins) - palier.price;
				await connexion.execute(
					"UPDATE user_progression SET coins = ?, regen_level = ?, stock_updated_ms = ? WHERE user_id = ?",
					[nouveauSolde, prochainNiveau, maintenant, utilisateur.id],
				);
				ligne.coins = nouveauSolde;
				ligne.regen_level = prochainNiveau;
				ligne.stock_updated_ms = maintenant;
				messageConfirmation = `Régénération améliorée au niveau ${prochainNiveau} (${palier.pixelsPerMinute} pixels/min).`;
			} else if (type === "upgrade_solidify") {
				const prochainNiveau = Number(ligne.solidify_level || 0) + 1;
				const palier = SOLIDIFY_LEVELS[prochainNiveau];
				if (!palier) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Ton option de solidification est déjà au niveau maximum." });
				}
				if (Number(ligne.coins) < palier.price) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Tu n'as pas assez de pièces pour cette amélioration." });
				}

				const nouveauSolde = Number(ligne.coins) - palier.price;
				await connexion.execute(
					"UPDATE user_progression SET coins = ?, solidify_level = ? WHERE user_id = ?",
					[nouveauSolde, prochainNiveau, utilisateur.id],
				);
				ligne.coins = nouveauSolde;
				ligne.solidify_level = prochainNiveau;
				messageConfirmation = prochainNiveau === 1
					? "Option de solidification débloquée (renfort +1 disponible)."
					: `Solidification améliorée au niveau ${prochainNiveau} (renfort jusqu'à +${palier.maxReinforce}).`;
			} else if (type === "item") {
				const article = TOUS_LES_ARTICLES.get(itemId);
				if (!article) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(404).json({ message: "Cet article n'existe pas dans la boutique." });
				}
				if (idsAchats.includes(article.id)) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(409).json({ message: "Tu possèdes déjà cet élément." });
				}
				if (!Number.isInteger(article.price) || article.price < 0) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(403).json({ message: "Cet article n'est pas encore en vente." });
				}
				if (Number(ligne.coins) < article.price) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Tu n'as pas assez de pièces pour cet achat." });
				}

				const nouveauSolde = Number(ligne.coins) - article.price;
				await connexion.execute(
					"UPDATE user_progression SET coins = ? WHERE user_id = ?",
					[nouveauSolde, utilisateur.id],
				);
				await connexion.execute(
					"INSERT INTO user_purchases (user_id, item_id) VALUES (?, ?)",
					[utilisateur.id, article.id],
				);
				ligne.coins = nouveauSolde;
				idsAchats.push(article.id);
				messageConfirmation = `« ${article.name} » débloqué. Équipe-le depuis ton inventaire ou utilise-le sur la fresque.`;
			} else {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Type d'achat invalide." });
			}

			const statsFresque = await lireStatsFresquePrincipale(connexion, utilisateur.id);
			await connexion.commit();
			transactionOuverte = false;

			return res.json({
				message: messageConfirmation,
				progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Achat boutique impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "L'achat n'a pas pu être enregistré." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.put("/profile", actionProgressionLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour modifier ton profil." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne, idsAchats, maintenant } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const statsFresque = await lireStatsFresquePrincipale(connexion, utilisateur.id);

			const tagPropre = nettoyerTag(req.body?.tag);
			const clanActuel = String(ligne.profile_clan || "");

			const setAchats = new Set(idsAchats);
			const packsPossedes = STORE_PACKS.filter((p) => setAchats.has(p.id));

			let gradeChoisi = typeof req.body?.grade === "string" && VALID_GRADES.has(req.body.grade)
				? req.body.grade
				: ligne.equipped_grade || "member";

			if (gradeChoisi === "staff" && ligne.equipped_grade !== "staff") {
				gradeChoisi = "member";
			}
			if (gradeChoisi === "clan_leader" && (!clanActuel || ligne.equipped_grade !== "clan_leader")) {
				gradeChoisi = "member";
			}
			if (gradeChoisi === "clan_member" && !clanActuel) {
				gradeChoisi = "member";
			}
			if (gradeChoisi === "builder" && statsFresque.ownedPixels < 5) {
				gradeChoisi = "member";
			}
			if (gradeChoisi === "collector" && packsPossedes.length < 1) {
				gradeChoisi = "member";
			}

			const validerCosmetique = (idRecu, listeCatalogue) => {
				if (!idRecu) return "";
				const existe = listeCatalogue.some((item) => item.id === idRecu);
				return existe && setAchats.has(idRecu) ? idRecu : "";
			};

			const emblemColor = validerCosmetique(req.body?.emblemColor, EMBLEM_COLORS);
			const tagColor = validerCosmetique(req.body?.tagColor, TAG_COLORS);
			const nameColor = validerCosmetique(req.body?.nameColor, NAME_COLORS);
			const quote = validerCosmetique(req.body?.quote, PURCHASABLE_QUOTES);
			const cursor = validerCosmetique(req.body?.cursor, CUSTOM_CURSORS);

			await connexion.execute(
				"UPDATE user_progression SET profile_tag = ?, equipped_grade = ?, equipped_emblem_color = ?, equipped_tag_color = ?, equipped_name_color = ?, equipped_quote = ?, equipped_cursor = ? WHERE user_id = ?",
				[tagPropre, gradeChoisi, emblemColor, tagColor, nameColor, quote, cursor, utilisateur.id],
			);

			ligne.profile_tag = tagPropre;
			ligne.equipped_grade = gradeChoisi;
			ligne.equipped_emblem_color = emblemColor;
			ligne.equipped_tag_color = tagColor;
			ligne.equipped_name_color = nameColor;
			ligne.equipped_quote = quote;
			ligne.equipped_cursor = cursor;

			await connexion.commit();
			transactionOuverte = false;

			return res.json({
				message: "Profil enregistré sur le serveur.",
				progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Mise à jour du profil impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le profil n'a pas pu être enregistré." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.get("/ranking", async (_req, res) => {
		res.set("Cache-Control", "no-store");
		try {
			const [rows] = await db.execute(`
				SELECT 
					u.username,
					p.pixels_placed_total AS pixels,
					CASE
						WHEN p.use_clan_tag = 1 AND COALESCE(c.tag, '') <> '' THEN c.tag
						ELSE p.profile_tag
					END AS tag,
					p.profile_clan AS clan,
					p.equipped_grade AS grade,
					p.equipped_name_color AS nameColor,
					p.equipped_tag_color AS tagColor
				FROM user_progression p
				INNER JOIN users u ON u.id = p.user_id
				LEFT JOIN clans c ON c.name = p.profile_clan
				WHERE p.pixels_placed_total > 0
				ORDER BY p.pixels_placed_total DESC, u.username ASC
				LIMIT 100
			`);
			return res.json({ ranking: rows });
		} catch (error) {
			console.error("Erreur classement :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger le classement." });
		}
	});

	return routeur;
}

module.exports = {
	creerRouteurProgression,
	synchroniserProgressionUtilisateur,
	construireEtatProgression,
};
