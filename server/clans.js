const crypto = require("node:crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const { synchroniserProgressionUtilisateur } = require("./progression");

const actionClanLimitee = rateLimit({
	windowMs: 60 * 1000,
	limit: 20,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d'actions sur les clans. Patiente quelques secondes." }),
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

function nettoyerNomClan(valeur) {
	return String(valeur || "")
		.trim()
		.replace(/\s+/g, " ")
		.replace(/[\r\n\t]/g, "")
		.slice(0, 24);
}

function nettoyerTag(valeur) {
	const propre = String(valeur || "")
		.toUpperCase()
		.replace(/[^A-Z0-9_-]/g, "")
		.slice(0, 4);
	return propre.length >= 2 ? propre : "";
}

async function chargerListeClans(connexion) {
	const [membres] = await connexion.execute(
		`SELECT
			up.user_id,
			u.username,
			up.profile_clan,
			up.profile_tag,
			up.equipped_grade,
			up.pixels_placed_total,
			COALESCE(mp.owned_pixels, 0) AS owned_pixels
		FROM user_progression up
		JOIN users u ON u.id = up.user_id
		LEFT JOIN (
			SELECT mural_pixels.user_id, COUNT(*) AS owned_pixels
			FROM mural_pixels
			JOIN murals ON murals.id = mural_pixels.mural_id
			WHERE murals.slug = 'main' AND LOWER(mural_pixels.color) <> '#ffffff'
			GROUP BY mural_pixels.user_id
		) mp ON mp.user_id = up.user_id
		WHERE up.profile_clan <> ''
		ORDER BY up.pixels_placed_total DESC, u.username ASC`,
	);

	const parCle = new Map();
	membres.forEach((ligne) => {
		const nomClan = String(ligne.profile_clan || "").trim();
		if (!nomClan) return;
		const cle = nomClan.toLowerCase();

		if (!parCle.has(cle)) {
			parCle.set(cle, {
				name: nomClan,
				leader: null,
				membersCount: 0,
				totalPixelsPlaced: 0,
				ownedMuralPixels: 0,
				members: [],
			});
		}

		const clan = parCle.get(cle);
		const owned = Number(ligne.owned_pixels || 0);
		const placed = Number(ligne.pixels_placed_total || 0);

		clan.membersCount += 1;
		clan.totalPixelsPlaced += placed;
		clan.ownedMuralPixels += owned;
		if (!clan.leader && ligne.equipped_grade === "clan_leader") {
			clan.leader = ligne.username;
		}
		clan.members.push({
			username: ligne.username,
			tag: ligne.profile_tag || "JOUE",
			grade: ligne.equipped_grade || "member",
			pixelsPlacedTotal: placed,
			ownedPixels: owned,
		});
	});

	const liste = Array.from(parCle.values()).map((clan) => ({
		...clan,
		leader: clan.leader || clan.members[0]?.username || "",
	}));

	liste.sort((a, b) => {
		if (b.ownedMuralPixels !== a.ownedMuralPixels) return b.ownedMuralPixels - a.ownedMuralPixels;
		if (b.totalPixelsPlaced !== a.totalPixelsPlaced) return b.totalPixelsPlaced - a.totalPixelsPlaced;
		if (b.membersCount !== a.membersCount) return b.membersCount - a.membersCount;
		return a.name.localeCompare(b.name, "fr");
	});

	return liste;
}

function creerRouteurClans() {
	const routeur = express.Router();

	routeur.get("/", async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			const clans = await chargerListeClans(connexion);
			let monClan = "";
			let monGrade = "member";

			if (utilisateur) {
				const [lignes] = await connexion.execute(
					"SELECT profile_clan, equipped_grade FROM user_progression WHERE user_id = ? LIMIT 1",
					[utilisateur.id],
				);
				monClan = lignes[0]?.profile_clan || "";
				monGrade = lignes[0]?.equipped_grade || "member";
			}

			return res.json({
				clans,
				currentUser: utilisateur ? { username: utilisateur.username, clan: monClan, grade: monGrade } : null,
			});
		} catch (error) {
			console.error("Lecture des clans impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger la liste des clans." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/create", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const nomClan = nettoyerNomClan(req.body?.name);
		const tagClan = nettoyerTag(req.body?.tag);

		if (nomClan.length < 3 || nomClan.length > 24) {
			return res.status(400).json({ message: "Le nom du clan doit contenir entre 3 et 24 caractères." });
		}

		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour créer un clan." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);

			const [existants] = await connexion.execute(
				"SELECT user_id FROM user_progression WHERE LOWER(profile_clan) = LOWER(?) LIMIT 1",
				[nomClan],
			);
			if (existants[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Un clan porte déjà ce nom. Choisis-en un autre ou rejoins-le." });
			}

			const gradeFinal = ligne.equipped_grade === "staff" ? "staff" : "clan_leader";
			const tagFinal = tagClan || ligne.profile_tag || "JOUE";

			await connexion.execute(
				"UPDATE user_progression SET profile_clan = ?, profile_tag = ?, equipped_grade = ? WHERE user_id = ?",
				[nomClan, tagFinal, gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			const clans = await chargerListeClans(connexion);
			return res.status(201).json({
				message: `Clan « ${nomClan} » créé. Tu es maintenant chef de ce clan.`,
				clans,
				currentUser: { username: utilisateur.username, clan: nomClan, grade: gradeFinal },
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Création de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le clan n'a pas pu être créé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/join", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const nomDemande = nettoyerNomClan(req.body?.name);

		if (nomDemande.length < 3) {
			return res.status(400).json({ message: "Indique un clan valide à rejoindre." });
		}

		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour rejoindre un clan." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);

			const [cibles] = await connexion.execute(
				"SELECT profile_clan FROM user_progression WHERE LOWER(profile_clan) = LOWER(?) LIMIT 1",
				[nomDemande],
			);
			if (!cibles[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Ce clan n'existe pas encore." });
			}

			const nomExact = cibles[0].profile_clan;
			const gradeFinal = ligne.equipped_grade === "staff" ? "staff" : "clan_member";

			await connexion.execute(
				"UPDATE user_progression SET profile_clan = ?, equipped_grade = ? WHERE user_id = ?",
				[nomExact, gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: `Tu as rejoint le clan « ${nomExact} ».`,
				clans,
				currentUser: { username: utilisateur.username, clan: nomExact, grade: gradeFinal },
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Adhésion au clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de rejoindre ce clan pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/leave", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour gérer ton clan." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);

			const gradeFinal = (ligne.equipped_grade === "clan_leader" || ligne.equipped_grade === "clan_member")
				? "member"
				: (ligne.equipped_grade || "member");

			await connexion.execute(
				"UPDATE user_progression SET profile_clan = '', equipped_grade = ? WHERE user_id = ?",
				[gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: "Tu as quitté ton clan.",
				clans,
				currentUser: { username: utilisateur.username, clan: "", grade: gradeFinal },
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Départ du clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de quitter ton clan pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = creerRouteurClans;
