const crypto = require("node:crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const { contientMotInterditIdentifiant } = require("./chat-filter");
const {
	MAX_PIXEL_STOCK,
	REWARD_PIXELS_STEP,
	REWARD_COINS_AMOUNT,
	REGEN_LEVELS,
	SOLIDIFY_LEVELS,
	STOCK_LEVELS,
	getMaxPixelStockForLevel,
	STORE_PACKS,
	AREA_PAINT_TOOL,
	EMBLEM_COLORS,
	TAG_COLORS,
	NAME_COLORS,
	CUSTOM_CURSORS,
	CLICK_SOUNDS,
	PURCHASABLE_QUOTES,
	ACHIEVEMENT_TITLES,
	getAllAchievementTiers,
} = require("../src/public/js/catalog");

const TITRES_TROPHEES_MAP = new Map(ACHIEVEMENT_TITLES.map((t) => [t.id, t]));
const PALIERS_TROPHEES_MAP = new Map(getAllAchievementTiers().map((entry) => [entry.tier.id, entry]));
const PRIX_CODE_SALON = 100;

const VALID_GRADES = new Set([
	"staff",
	"clan_leader",
	"clan_member",
	"builder",
	"collector",
	"member",
	...ACHIEVEMENT_TITLES.map((t) => t.id),
]);

const TOUS_LES_ARTICLES = new Map();
[
	...STORE_PACKS,
	AREA_PAINT_TOOL,
	...EMBLEM_COLORS,
	...TAG_COLORS,
	...NAME_COLORS,
	...CUSTOM_CURSORS,
	...CLICK_SOUNDS,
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

const COFFRE_IDS = new Set(Array.from({ length: 20 }, (_, index) => `pirate-${String(index + 1).padStart(2, "0")}`));

async function lirePeriodeCoffres(connexion) {
	// le calendrier suit les dates enregistrées pour la traversée aventureuse.
	const [lignes] = await connexion.execute(
		`SELECT is_open,
			opens_at_utc > UTC_TIMESTAMP(3) AS is_scheduled,
			closes_at_utc <= UTC_TIMESTAMP(3) AS is_ended,
			DATE_FORMAT(opens_at_utc, '%Y-%m-%dT%H:%i:%sZ') AS opens_at,
			DATE_FORMAT(closes_at_utc, '%Y-%m-%dT%H:%i:%sZ') AS closes_at,
			TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', UTC_TIMESTAMP(3)) DIV 1000 AS server_now
		FROM murals WHERE slug = 'traversee-aventureuse' LIMIT 1`,
	);
	const fresque = lignes[0];
	if (!fresque) return null;

	const isScheduled = Boolean(Number(fresque.is_scheduled || 0));
	const isEnded = Boolean(Number(fresque.is_ended || 0));
	return {
		isOpen: Boolean(Number(fresque.is_open)) && !isScheduled && !isEnded,
		isScheduled,
		isEnded,
		opensAt: fresque.opens_at,
		closesAt: fresque.closes_at,
		serverNow: Number(fresque.server_now),
	};
}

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

function extraireTitresDebloques(idsTrophees) {
	const titres = [];
	const vus = new Set();
	idsTrophees.forEach((idPalier) => {
		const entree = PALIERS_TROPHEES_MAP.get(idPalier);
		const titleId = entree?.tier?.titleId;
		if (titleId && TITRES_TROPHEES_MAP.has(titleId) && !vus.has(titleId)) {
			vus.add(titleId);
			titres.push(titleId);
		}
	});
	return titres;
}

function extraireTropheesPrets(stats, idsReclames) {
	if (!stats) return [];
	const setReclames = new Set(idsReclames || []);
	const prets = [];
	PALIERS_TROPHEES_MAP.forEach(({ achievement, tier }) => {
		if (setReclames.has(tier.id)) return;
		const valeur = Number(stats[achievement.metric] || 0);
		if (valeur >= tier.target) {
			const titre = tier.titleId ? TITRES_TROPHEES_MAP.get(tier.titleId) : null;
			prets.push({
				id: tier.id,
				name: achievement.name,
				rankLabel: tier.rankLabel,
				coins: Number(tier.coins || 0),
				titleLabel: titre ? titre.label : null,
			});
		}
	});
	return prets;
}

function construireEtatProgression(ligne, idsAchats, maintenant = Date.now(), statsFresque = null, idsTrophees = []) {
	const niveauRegen = Math.min(Number(ligne.regen_level || 0), REGEN_LEVELS.length - 1);
	const niveauSolidify = Math.min(Number(ligne.solidify_level || 0), SOLIDIFY_LEVELS.length - 1);
	const niveauStock = Math.min(Number(ligne.stock_level || 0), STOCK_LEVELS.length - 1);
	const palierRegen = REGEN_LEVELS[niveauRegen];
	const palierSolidify = SOLIDIFY_LEVELS[niveauSolidify];
	const capaciteMax = STOCK_LEVELS[niveauStock].maxStock;
	const pixelsIllimites = Number(ligne.unlimited_pixels_active || 0) === 1;
	const stockActuel = pixelsIllimites
		? capaciteMax
		: Math.min(capaciteMax, Number(ligne.pixel_stock || 0));
	const ecouleDepuisMaj = Math.max(0, maintenant - Number(ligne.stock_updated_ms));
	const prochainPixelMs = pixelsIllimites || stockActuel >= capaciteMax
		? 0
		: Math.max(250, palierRegen.intervalMs - (ecouleDepuisMaj % palierRegen.intervalMs));
	const totalPoses = Number(ligne.pixels_placed_total || 0);
	const progressionPalier = totalPoses % REWARD_PIXELS_STEP;
	const tagPersonnel = ligne.profile_tag || "JOUE";
	const tagClan = ligne.clan_tag || "";
	const utiliseTagClan = Number(ligne.use_clan_tag || 0) === 1 && Boolean(tagClan);
	const listeTrophees = Array.isArray(idsTrophees) ? idsTrophees : [];

	return {
		coins: Number(ligne.coins || 0),
		roomCodePrice: PRIX_CODE_SALON,
		pixelStock: stockActuel,
		maxPixelStock: capaciteMax,
		unlimitedPixels: pixelsIllimites,
		unlimitedPixelsUntil: ligne.unlimited_pixels_until_utc || null,
		stockLevel: niveauStock,
		stockMaxLevel: STOCK_LEVELS.length - 1,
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
		claimedAchievements: listeTrophees,
		unlockedTitles: extraireTitresDebloques(listeTrophees),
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
			sound: ligne.equipped_sound || "",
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
			, DATE_FORMAT(user_progression.unlimited_pixels_until, '%Y-%m-%dT%H:%i:%sZ') AS unlimited_pixels_until_utc
			, (user_progression.unlimited_pixels_until > UTC_TIMESTAMP()) AS unlimited_pixels_active
		FROM user_progression
		LEFT JOIN clans ON clans.name = user_progression.profile_clan
		WHERE user_progression.user_id = ? FOR UPDATE`,
		[userId],
	);
	const ligne = lignes[0];
	const niveauRegen = Math.min(Number(ligne.regen_level || 0), REGEN_LEVELS.length - 1);
	const intervalleMs = REGEN_LEVELS[niveauRegen].intervalMs;
	const capaciteMax = getMaxPixelStockForLevel(ligne.stock_level);
	const stockMajMs = Number(ligne.stock_updated_ms || maintenant);
	const stockActuel = Number(ligne.pixel_stock || 0);
	const ecouleMs = Math.max(0, maintenant - stockMajMs);
	const pixelsGagnes = Math.floor(ecouleMs / intervalleMs);
	const pixelsIllimites = Number(ligne.unlimited_pixels_active || 0) === 1;

	if (pixelsIllimites) {
		ligne.pixel_stock_avant_illimite = stockActuel;
		ligne.pixel_stock = capaciteMax;
	} else if (stockActuel >= capaciteMax) {
		if (stockActuel > capaciteMax || stockMajMs !== maintenant) {
			await connexion.execute(
				"UPDATE user_progression SET pixel_stock = ?, stock_updated_ms = ? WHERE user_id = ?",
				[capaciteMax, maintenant, userId],
			);
			ligne.pixel_stock = capaciteMax;
			ligne.stock_updated_ms = maintenant;
		}
	} else if (pixelsGagnes > 0) {
		const nouveauStock = Math.min(capaciteMax, stockActuel + pixelsGagnes);
		const nouveauTimestamp = nouveauStock >= capaciteMax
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

async function lireTropheesReclames(connexion, userId) {
	try {
		const [lignes] = await connexion.execute(
			"SELECT achievement_id FROM user_achievements WHERE user_id = ?",
			[userId],
		);
		return { ids: lignes.map((l) => l.achievement_id), tableDisponible: true };
	} catch (error) {
		if (error && (error.code === "ER_NO_SUCH_TABLE" || error.errno === 1146)) {
			return { ids: [], tableDisponible: false };
		}
		throw error;
	}
}

async function lireStatsTrophees(connexion, userId, ligne, idsAchats, statsFresque) {
	const setAchats = new Set(idsAchats);
	const packsCount = STORE_PACKS.filter((p) => setAchats.has(p.id)).length;

	const [pixelDetails] = await connexion.execute(
		`SELECT
			COALESCE(SUM(CASE WHEN mural_pixels.strength > 1 THEN 1 ELSE 0 END), 0) AS solidified_owned,
			COALESCE(SUM(CASE WHEN murals.slug <> 'main' THEN 1 ELSE 0 END), 0) AS event_pixels_owned
		FROM mural_pixels
		JOIN murals ON murals.id = mural_pixels.mural_id
		WHERE mural_pixels.user_id = ? AND LOWER(mural_pixels.color) <> '#ffffff'
			AND murals.slug NOT LIKE 'prive-%'`,
		[userId],
	);

	let bombsClaimed = 0;
	try {
		const [bombRows] = await connexion.execute(
			"SELECT COUNT(*) AS total FROM mural_pickups WHERE claimed_by = ?",
			[userId],
		);
		bombsClaimed = Number(bombRows[0]?.total || 0);
	} catch (_error) {}

	let clanMessagesCount = 0;
	try {
		const [msgRows] = await connexion.execute(
			"SELECT COUNT(*) AS total FROM clan_messages WHERE user_id = ?",
			[userId],
		);
		clanMessagesCount = Number(msgRows[0]?.total || 0);
	} catch (_error) {}

	const hasClan = ligne.profile_clan ? 1 : 0;
	const isClanLeader = ligne.profile_clan && ligne.equipped_grade === "clan_leader" ? 1 : 0;

	let arcadeDiscovered = 0;
	try {
		const [rows] = await connexion.execute("SELECT user_id FROM arcade_discoveries WHERE user_id = ?", [userId]);
		arcadeDiscovered = rows.length;
	} catch (error) {
		if (error.code !== "ER_NO_SUCH_TABLE") throw error;
	}

	return {
		arcadeDiscovered,
		pixelsPlacedTotal: Number(ligne.pixels_placed_total || 0),
		ownedMainPixels: Number(statsFresque?.ownedPixels || 0),
		purchasesCount: idsAchats.length,
		packsCount,
		stockLevel: Number(ligne.stock_level || 0),
		upgradesTotal: Number(ligne.regen_level || 0) + Number(ligne.solidify_level || 0) + Number(ligne.stock_level || 0),
		solidifiedOwned: Number(pixelDetails[0]?.solidified_owned || 0),
		eventPixelsOwned: Number(pixelDetails[0]?.event_pixels_owned || 0),
		bombsClaimed,
		clanMessagesCount,
		hasClan,
		isClanLeader,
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
		for (let tentative = 0; tentative < 3; tentative++) {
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
				const { ids: idsTrophees } = await lireTropheesReclames(connexion, utilisateur.id);
				await connexion.commit();
				transactionOuverte = false;

				return res.json({
					user: utilisateur,
					progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque, idsTrophees),
				});
			} catch (error) {
				if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
				if (error?.code === "ER_LOCK_DEADLOCK" && tentative < 2) {
					// une transaction concurrente peut bloquer cette lecture ; on la relance bri?vement.
					await new Promise((resolve) => setTimeout(resolve, 40 * (tentative + 1)));
					continue;
				}
				console.error("Lecture de la progression impossible :", error.code || "erreur base de donn?es");
				return res.status(500).json({ message: "Impossible de charger tes donn?es joueur." });
			} finally {
				if (connexion) connexion.release();
			}
		}

		return res.status(500).json({ message: "Impossible de charger tes donn?es joueur." });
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
			} else if (type === "upgrade_stock") {
				const niveauActuel = Number(ligne.stock_level || 0);
				const prochainNiveau = niveauActuel + 1;
				const palier = STOCK_LEVELS[prochainNiveau];
				if (!palier) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Ta capacité de réserve est déjà au niveau maximum." });
				}
				if (Number(ligne.coins) < palier.price) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Tu n'as pas assez de pièces pour agrandir ta réserve." });
				}

				const nouveauSolde = Number(ligne.coins) - palier.price;
				const etaitPlein = Number(ligne.pixel_stock || 0) >= getMaxPixelStockForLevel(niveauActuel);
				const nouveauTimestamp = etaitPlein ? maintenant : Number(ligne.stock_updated_ms || maintenant);
				await connexion.execute(
					"UPDATE user_progression SET coins = ?, stock_level = ?, stock_updated_ms = ? WHERE user_id = ?",
					[nouveauSolde, prochainNiveau, nouveauTimestamp, utilisateur.id],
				);
				ligne.coins = nouveauSolde;
				ligne.stock_level = prochainNiveau;
				ligne.stock_updated_ms = nouveauTimestamp;
				messageConfirmation = `Réserve agrandie au niveau ${prochainNiveau} (${palier.maxStock} pixels max).`;
			} else if (type === "room_code") {
				const purchaseId = req.body?.purchaseId;
				if (typeof purchaseId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(purchaseId)) {
					await connexion.rollback();
					transactionOuverte = false;
					return res.status(400).json({ message: "Cette demande d’achat est invalide." });
				}
				// La progression est déjà verrouillée pour ce compte. Une relance du même achat garde le même débit.
				const [achats] = await connexion.execute(
					"SELECT code FROM private_room_creation_codes WHERE user_id = ? AND purchase_id = ?",
					[utilisateur.id, purchaseId],
				);
				if (!achats[0]) {
				if (Number(ligne.coins) < PRIX_CODE_SALON) {
						await connexion.rollback();
						transactionOuverte = false;
						return res.status(400).json({ message: "Tu n’as pas assez de pièces pour ce code." });
					}
					const nouveauSolde = Number(ligne.coins) - PRIX_CODE_SALON;
					const code = crypto.randomBytes(12).toString("hex").toUpperCase();
					await connexion.execute("UPDATE user_progression SET coins = ? WHERE user_id = ?", [nouveauSolde, utilisateur.id]);
					await connexion.execute(
						"INSERT INTO private_room_creation_codes (code, user_id, purchase_id) VALUES (?, ?, ?)",
						[code, utilisateur.id, purchaseId],
					);
					ligne.coins = nouveauSolde;
				}
				messageConfirmation = "Code acheté. Retrouve-le sur la page Créer un salon.";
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
			const { ids: idsTrophees } = await lireTropheesReclames(connexion, utilisateur.id);
			await connexion.commit();
			transactionOuverte = false;

			return res.json({
				message: messageConfirmation,
				progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque, idsTrophees),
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
		const tagPropre = nettoyerTag(req.body?.tag);
		if (contientMotInterditIdentifiant(tagPropre)) {
			return res.status(400).json({ message: "Ce tag n'est pas autorisé. Choisis-en un autre." });
		}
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
			const { ids: idsTrophees } = await lireTropheesReclames(connexion, utilisateur.id);
			const titresDebloques = new Set(extraireTitresDebloques(idsTrophees));
			// seul le registre staff du site autorise l'affichage de ce grade.
			const [staffActif] = await connexion.execute(
				"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1",
				[utilisateur.id],
			);
			const estStaff = Boolean(staffActif[0]);

			const clanActuel = String(ligne.profile_clan || "");

			const setAchats = new Set(idsAchats);
			const packsPossedes = STORE_PACKS.filter((p) => setAchats.has(p.id));

			let gradeChoisi = typeof req.body?.grade === "string" && VALID_GRADES.has(req.body.grade)
				? req.body.grade
				: ligne.equipped_grade || "member";

			if (gradeChoisi === "staff" && !estStaff) {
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
			if (TITRES_TROPHEES_MAP.has(gradeChoisi) && !titresDebloques.has(gradeChoisi)) {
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
			const sound = validerCosmetique(req.body?.sound, CLICK_SOUNDS);

			let sonEnregistre = sound;
			try {
				await connexion.execute(
					"UPDATE user_progression SET profile_tag = ?, equipped_grade = ?, equipped_emblem_color = ?, equipped_tag_color = ?, equipped_name_color = ?, equipped_quote = ?, equipped_cursor = ?, equipped_sound = ? WHERE user_id = ?",
					[tagPropre, gradeChoisi, emblemColor, tagColor, nameColor, quote, cursor, sound, utilisateur.id],
				);
			} catch (error) {
				if (error.code !== "ER_BAD_FIELD_ERROR") throw error;
				console.error("Colonne equipped_sound absente : applique database/migrations/20261210_add_equipped_sound.sql");
				await connexion.execute(
					"UPDATE user_progression SET profile_tag = ?, equipped_grade = ?, equipped_emblem_color = ?, equipped_tag_color = ?, equipped_name_color = ?, equipped_quote = ?, equipped_cursor = ? WHERE user_id = ?",
					[tagPropre, gradeChoisi, emblemColor, tagColor, nameColor, quote, cursor, utilisateur.id],
				);
				sonEnregistre = "";
			}

			ligne.profile_tag = tagPropre;
			ligne.equipped_grade = gradeChoisi;
			ligne.equipped_emblem_color = emblemColor;
			ligne.equipped_tag_color = tagColor;
			ligne.equipped_name_color = nameColor;
			ligne.equipped_quote = quote;
			ligne.equipped_cursor = cursor;
			ligne.equipped_sound = sonEnregistre;

			await connexion.commit();
			transactionOuverte = false;

			return res.json({
				message: "Profil enregistré sur le serveur.",
				progression: construireEtatProgression(ligne, idsAchats, maintenant, statsFresque, idsTrophees),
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

	routeur.get("/treasures", async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			const periode = await lirePeriodeCoffres(connexion);
			if (!periode) return res.status(404).json({ message: "La période des coffres n'est pas disponible." });

			let claimedIds = [];
			if (utilisateur) {
				const [lignes] = await connexion.execute(
					"SELECT chest_id FROM treasure_chest_claims WHERE user_id = ?",
					[utilisateur.id],
				);
				claimedIds = lignes.map((ligne) => ligne.chest_id);
			}

			return res.json({ user: utilisateur, ...periode, claimedIds });
		} catch (error) {
			console.error("Lecture des coffres impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les coffres n'ont pas pu être chargés." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/treasures/claim", actionProgressionLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const chestId = typeof req.body?.chestId === "string" ? req.body.chestId.trim() : "";
		if (!COFFRE_IDS.has(chestId)) {
			return res.status(404).json({ message: "Ce coffre n'existe pas." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour récupérer les pièces du coffre." });

			await connexion.beginTransaction();
			transactionOuverte = true;
			const periode = await lirePeriodeCoffres(connexion);
			if (!periode || !periode.isOpen) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(410).json({ message: "La chasse aux coffres est fermée." });
			}

			// le verrou du compte empêche deux ouvertures simultanées de créditer le même coffre.
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const [dejaReclame] = await connexion.execute(
				"SELECT reward_coins FROM treasure_chest_claims WHERE user_id = ? AND chest_id = ? LIMIT 1 FOR UPDATE",
				[utilisateur.id, chestId],
			);
			if (dejaReclame[0]) {
				await connexion.commit();
				transactionOuverte = false;
				return res.status(409).json({
					message: "Tu as déjà trouvé ce coffre.",
					alreadyClaimed: true,
					rewardCoins: Number(dejaReclame[0].reward_coins),
					coins: Number(ligne.coins || 0),
				});
			}

			const rewardCoins = crypto.randomInt(0, 2) === 0 ? 5 : 10;
			const nouveauSolde = Number(ligne.coins || 0) + rewardCoins;
			await connexion.execute(
				"INSERT INTO treasure_chest_claims (user_id, chest_id, reward_coins) VALUES (?, ?, ?)",
				[utilisateur.id, chestId, rewardCoins],
			);
			await connexion.execute(
				"UPDATE user_progression SET coins = ? WHERE user_id = ?",
				[nouveauSolde, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			return res.json({ chestId, rewardCoins, coins: nouveauSolde });
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Réclamation d'un coffre impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La récompense du coffre n'a pas pu être enregistrée." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/discoveries/arcade", async (req, res) => {
		res.set("Cache-Control", "no-store");
		try {
			const utilisateur = await lireSessionUtilisateur(db, req);
			if (!utilisateur) return res.json({ firstDiscovery: false });

			// La clé primaire arbitre aussi les visites simultanées depuis deux onglets.
			await db.execute("INSERT INTO arcade_discoveries (user_id) VALUES (?)", [utilisateur.id]);
			return res.json({ firstDiscovery: true });
		} catch (error) {
			if (error.code === "ER_DUP_ENTRY") return res.json({ firstDiscovery: false });
			console.error("Découverte de la borne impossible :", error.code || "erreur base de données");
			return res.status(503).json({ message: "La découverte n’a pas pu être enregistrée." });
		}
	});

	routeur.get("/achievements", async (req, res) => {
		res.set("Cache-Control", "no-store");
		for (let tentative = 0; tentative < 3; tentative++) {
			let connexion;
			let transactionOuverte = false;

			try {
				connexion = await db.getConnection();
				const utilisateur = await lireSessionUtilisateur(connexion, req);
				if (!utilisateur) {
					return res.json({
						user: null,
						coins: 0,
						stats: null,
						claimed: [],
						unlockedTitles: [],
						claimsReady: true,
					});
				}

				await connexion.beginTransaction();
				transactionOuverte = true;
				const { ligne, idsAchats } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
				const statsFresque = await lireStatsFresquePrincipale(connexion, utilisateur.id);
				const stats = await lireStatsTrophees(connexion, utilisateur.id, ligne, idsAchats, statsFresque);
				const { ids: claimed, tableDisponible } = await lireTropheesReclames(connexion, utilisateur.id);
				await connexion.commit();
				transactionOuverte = false;

				const readyItems = extraireTropheesPrets(stats, claimed);

				return res.json({
					user: utilisateur,
					coins: Number(ligne.coins || 0),
					stats,
					claimed,
					readyCount: readyItems.length,
					readyItems,
					unlockedTitles: extraireTitresDebloques(claimed),
					claimsReady: tableDisponible,
				});
			} catch (error) {
				if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
				if (error?.code === "ER_LOCK_DEADLOCK" && tentative < 2) {
					await new Promise((resolve) => setTimeout(resolve, 40 * (tentative + 1)));
					continue;
				}
				console.error("Lecture des trophées impossible :", error.code || "erreur base de données");
				return res.status(500).json({ message: "Impossible de charger tes trophées." });
			} finally {
				if (connexion) connexion.release();
			}
		}
	});

	routeur.post("/achievements/claim", actionProgressionLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const achievementId = typeof req.body?.achievementId === "string" ? req.body.achievementId.trim() : "";
		const entree = PALIERS_TROPHEES_MAP.get(achievementId);

		if (!entree) {
			return res.status(404).json({ message: "Ce trophée n'existe pas." });
		}

		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour réclamer une récompense de trophée." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne, idsAchats } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			const statsFresque = await lireStatsFresquePrincipale(connexion, utilisateur.id);
			const stats = await lireStatsTrophees(connexion, utilisateur.id, ligne, idsAchats, statsFresque);
			const { ids: claimed, tableDisponible } = await lireTropheesReclames(connexion, utilisateur.id);

			if (!tableDisponible) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(503).json({ message: "La table des trophées attend la mise à jour de la base de données." });
			}

			if (claimed.includes(entree.tier.id)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Tu as déjà réclamé cette récompense." });
			}

			const valeurActuelle = Number(stats[entree.achievement.metric] || 0);
			if (valeurActuelle < entree.tier.target) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({
					message: `Objectif non atteint (${valeurActuelle} / ${entree.tier.target} ${entree.achievement.unit}).`,
				});
			}

			const gainPieces = Math.max(0, Number(entree.tier.coins || 0));
			const nouveauSolde = Number(ligne.coins || 0) + gainPieces;

			await connexion.execute(
				"INSERT INTO user_achievements (user_id, achievement_id) VALUES (?, ?)",
				[utilisateur.id, entree.tier.id],
			);
			if (gainPieces > 0) {
				await connexion.execute(
					"UPDATE user_progression SET coins = ? WHERE user_id = ?",
					[nouveauSolde, utilisateur.id],
				);
			}

			await connexion.commit();
			transactionOuverte = false;

			const nouveauxReclames = [...claimed, entree.tier.id];
			const titreObjet = entree.tier.titleId ? TITRES_TROPHEES_MAP.get(entree.tier.titleId) : null;
			const nomPalier = entree.achievement.kind === "evolving"
				? `${entree.achievement.name} (${entree.tier.rankLabel})`
				: entree.achievement.name;
			const suiteTitre = titreObjet ? ` et titre spécial « ${titreObjet.label} » débloqué dans ton profil` : "";

			return res.json({
				message: gainPieces > 0
					? `Trophée « ${nomPalier} » validé : +${gainPieces} pièces${suiteTitre}.`
					: `Trophée « ${nomPalier} » validé${suiteTitre}.`,
				coinsEarned: gainPieces,
				unlockedTitle: titreObjet ? titreObjet.id : null,
				coins: nouveauSolde,
				stats,
				claimed: nouveauxReclames,
				unlockedTitles: extraireTitresDebloques(nouveauxReclames),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Réclamation de trophée impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La récompense n'a pas pu être enregistrée." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = {
	creerRouteurProgression,
	synchroniserProgressionUtilisateur,
	construireEtatProgression,
	lireSessionUtilisateur,
};
