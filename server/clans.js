const crypto = require("node:crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const { synchroniserProgressionUtilisateur } = require("./progression");
const { contientMotInterdit, contientMotInterditIdentifiant } = require("./chat-filter");
const { CLAN_CREATION_COST = 1000 } = require("../src/public/js/catalog");

const actionClanLimitee = rateLimit({
	windowMs: 60 * 1000,
	limit: 20,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Trop d'actions sur les clans. Patiente quelques secondes." }),
});

const messageClanLimite = rateLimit({
	windowMs: 60 * 1000,
	limit: 20,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({ message: "Tu envoies trop de messages. Réessaie dans un instant." }),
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

function creerSalleClan(nomClan) {
	// chaque clan reçoit une salle distincte pour ses notifications en direct.
	const cle = crypto.createHash("sha256").update(String(nomClan).toLowerCase()).digest("hex");
	return `clan:${cle}`;
}

async function retirerSocketsDuClan(io, utilisateurId) {
	if (!io) return;

	for (const socket of io.sockets.sockets.values()) {
		if (String(socket.data.clanUserId || "") !== String(utilisateurId) || !socket.data.clanRoom) continue;
		socket.emit("clan:membership-changed");
		try {
			await socket.leave(socket.data.clanRoom);
			socket.data.clanRoom = "";
		} catch (_error) {
			console.error("Retrait d'une salle de clan impossible.");
		}
	}
}

function enregistrerMessagerie(io) {
	if (!io) return;

	io.on("connection", (socket) => {
		socket.on("clan:join", async (_donnees, repondre) => {
			const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
			let connexion;

			try {
				// une reconnexion vérifie de nouveau le compte avant de rejoindre une salle.
				for (const salle of socket.rooms) {
					if (salle.startsWith("clan:")) await socket.leave(salle);
				}
				socket.data.clanRoom = "";
				socket.data.clanUserId = "";

				connexion = await db.getConnection();
				const utilisateur = await lireSessionUtilisateur(connexion, { headers: socket.request.headers });
				if (!utilisateur) {
					repondreAuClient({ ok: false, message: "Connecte-toi pour accéder à la messagerie du clan." });
					return;
				}

				// le clan vient du compte vérifié, jamais d'un nom fourni par le navigateur.
				const [lignes] = await connexion.execute(
					"SELECT profile_clan FROM user_progression WHERE user_id = ? LIMIT 1",
					[utilisateur.id],
				);
				const nomClan = String(lignes[0]?.profile_clan || "").trim();
				if (!nomClan) {
					repondreAuClient({ ok: false, message: "Rejoins un clan pour accéder à sa messagerie." });
					return;
				}

				const salle = creerSalleClan(nomClan);
				await socket.join(salle);
				socket.data.clanUserId = String(utilisateur.id);
				socket.data.clanRoom = salle;
				repondreAuClient({ ok: true, clan: nomClan });
			} catch (error) {
				console.error("Connexion à la messagerie de clan impossible :", error.code || "erreur base de données");
				repondreAuClient({ ok: false, message: "La messagerie du clan est momentanément indisponible." });
			} finally {
				if (connexion) connexion.release();
			}
		});
	});
}

async function lireMessagesClan(connexion, nomClan, curseur, sens) {
	// les messages arrivent par lots pour ne pas charger tout l'historique d'un coup.
	const parametres = [nomClan];
	let condition = "clan_messages.clan_name = ?";
	let ordre = "DESC";
	let limite = 51;

	if (curseur && sens === "before") {
		condition += " AND clan_messages.id < ?";
		parametres.push(curseur);
	} else if (curseur && sens === "after") {
		condition += " AND clan_messages.id > ?";
		parametres.push(curseur);
		ordre = "ASC";
		limite = 50;
	}

	const [lignes] = await connexion.execute(
		`SELECT CAST(clan_messages.id AS CHAR) AS id, users.username, clan_messages.message,
			DATE_FORMAT(clan_messages.created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
		FROM clan_messages
		JOIN users ON users.id = clan_messages.user_id
		WHERE ${condition}
		ORDER BY clan_messages.id ${ordre}
		LIMIT ${limite}`,
		parametres,
	);

	if (sens === "after") return { messages: lignes, hasMore: false };
	const hasMore = lignes.length > 50;
	return { messages: lignes.slice(0, 50).reverse(), hasMore };
}

async function chargerListeClans(connexion) {
	const [membres] = await connexion.execute(
		`SELECT
			up.user_id,
			u.username,
			up.profile_clan,
			up.profile_tag,
			COALESCE(c.tag, '') AS clan_tag,
			up.use_clan_tag,
			up.equipped_grade,
			up.pixels_placed_total,
			COALESCE(mp.owned_pixels, 0) AS owned_pixels
		FROM user_progression up
		JOIN users u ON u.id = up.user_id
		LEFT JOIN clans c ON c.name = up.profile_clan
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
				tag: ligne.clan_tag || "",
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
			tag: Number(ligne.use_clan_tag || 0) === 1 && ligne.clan_tag
				? ligne.clan_tag
				: (ligne.profile_tag || "JOUE"),
			usesClanTag: Number(ligne.use_clan_tag || 0) === 1 && Boolean(ligne.clan_tag),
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

function determinerEstChef(clans, nomClan, username, grade) {
	if (!nomClan) return false;
	if (grade === "clan_leader") return true;
	const clan = clans.find((c) => c.name.toLowerCase() === nomClan.toLowerCase());
	if (!clan) return false;
	return clan.leader === username;
}

function construireUtilisateurClan(utilisateur, ligne, clans) {
	const nomClan = String(ligne.profile_clan || "");
	const clan = clans.find((element) => element.name.toLowerCase() === nomClan.toLowerCase());
	const tagClan = clan?.tag || "";
	return {
		username: utilisateur.username,
		clan: nomClan,
		grade: ligne.equipped_grade || "member",
		coins: Number(ligne.coins ?? 250),
		isLeader: determinerEstChef(clans, nomClan, utilisateur.username, ligne.equipped_grade),
		clanTag: tagClan,
		useClanTag: Number(ligne.use_clan_tag || 0) === 1 && Boolean(tagClan),
	};
}

function creerRouteurClans(io) {
	const routeur = express.Router();
	enregistrerMessagerie(io);

	routeur.get("/", async (req, res) => {
		res.set("Cache-Control", "no-store");
		let connexion;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			const clans = await chargerListeClans(connexion);
			let monClan = "";
			let monGrade = "member";
			let mesPieces = 250;
			let monTagClan = "";
			let utiliseTagClan = false;

			if (utilisateur) {
				const [lignes] = await connexion.execute(
					`SELECT up.coins, up.profile_clan, up.equipped_grade, up.use_clan_tag,
						COALESCE(clans.tag, '') AS clan_tag
					FROM user_progression up
					LEFT JOIN clans ON clans.name = up.profile_clan
					WHERE up.user_id = ? LIMIT 1`,
					[utilisateur.id],
				);
				if (lignes[0]) {
					monClan = lignes[0].profile_clan || "";
					monGrade = lignes[0].equipped_grade || "member";
					mesPieces = Number(lignes[0].coins ?? 250);
					monTagClan = lignes[0].clan_tag || "";
					utiliseTagClan = Number(lignes[0].use_clan_tag || 0) === 1 && Boolean(monTagClan);
				}
			}

			const estChef = utilisateur
				? determinerEstChef(clans, monClan, utilisateur.username, monGrade)
				: false;

			return res.json({
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: utilisateur
					? {
						username: utilisateur.username,
						clan: monClan,
						grade: monGrade,
						coins: mesPieces,
						isLeader: estChef,
						clanTag: monTagClan,
						useClanTag: utiliseTagClan,
					}
					: null,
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
		const tagSoumis = typeof req.body?.tag === "string" ? req.body.tag.trim() : "";
		const tagClan = nettoyerTag(tagSoumis);

		if (nomClan.length < 3 || nomClan.length > 24) {
			return res.status(400).json({ message: "Le nom du clan doit contenir entre 3 et 24 caractères." });
		}
		if (contientMotInterditIdentifiant(nomClan)) {
			return res.status(400).json({ message: "Ce nom de clan n'est pas autorisé. Choisis-en un autre." });
		}
		if (tagSoumis && !tagClan) {
			return res.status(400).json({ message: "Le tag du clan doit contenir 2 à 4 lettres ou chiffres." });
		}
		if (tagClan && contientMotInterditIdentifiant(tagClan)) {
			return res.status(400).json({ message: "Ce tag de clan n'est pas autorisé. Choisis-en un autre." });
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

			if (ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({
					message: `Tu appartiens déjà au clan « ${ligne.profile_clan} ». Quitte-le ou supprime-le d'abord.`,
				});
			}

			const piecesActuelles = Number(ligne.coins || 0);
			if (piecesActuelles < CLAN_CREATION_COST) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({
					message: `Il faut ${CLAN_CREATION_COST} pièces pour créer un clan (solde actuel : ${piecesActuelles}).`,
				});
			}

			const [existants] = await connexion.execute(
				"SELECT name FROM clans WHERE name = ? LIMIT 1",
				[nomClan],
			);
			if (existants[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Un clan porte déjà ce nom. Choisis-en un autre ou rejoins-le." });
			}

			const nouveauSolde = piecesActuelles - CLAN_CREATION_COST;
			const gradeFinal = ligne.equipped_grade === "staff" ? "staff" : "clan_leader";
			await connexion.execute(
				"INSERT INTO clans (name, tag) VALUES (?, ?)",
				[nomClan, tagClan],
			);

			await connexion.execute(
				"UPDATE user_progression SET coins = ?, profile_clan = ?, use_clan_tag = 0, equipped_grade = ? WHERE user_id = ?",
				[nouveauSolde, nomClan, gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;
			await retirerSocketsDuClan(io, utilisateur.id);

			const clans = await chargerListeClans(connexion);
			return res.status(201).json({
				message: `Clan « ${nomClan} » créé pour ${CLAN_CREATION_COST} pièces. Tu es maintenant chef de ce clan.`,
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: {
					username: utilisateur.username,
					clan: nomClan,
					grade: gradeFinal,
					coins: nouveauSolde,
					isLeader: true,
					clanTag: tagClan,
					useClanTag: false,
				},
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

			if (ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({
					message: `Tu appartiens déjà au clan « ${ligne.profile_clan} ». Quitte-le (ou supprime-le si tu es chef) avant d'en rejoindre un autre.`,
				});
			}

			const [cibles] = await connexion.execute(
				"SELECT name, tag FROM clans WHERE name = ? LIMIT 1",
				[nomDemande],
			);
			if (!cibles[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Ce clan n'existe pas encore." });
			}

			const nomExact = cibles[0].name;
			const tagClan = cibles[0].tag || "";
			const useClanTag = req.body?.useClanTag === true;
			if (useClanTag && !tagClan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Ce clan n'a pas de tag à utiliser." });
			}
			const gradeFinal = ligne.equipped_grade === "staff" ? "staff" : "clan_member";

			await connexion.execute(
				"UPDATE user_progression SET profile_clan = ?, use_clan_tag = ?, equipped_grade = ? WHERE user_id = ?",
				[nomExact, useClanTag ? 1 : 0, gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;
			await retirerSocketsDuClan(io, utilisateur.id);

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: `Tu as rejoint le clan « ${nomExact} ».`,
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: {
					username: utilisateur.username,
					clan: nomExact,
					grade: gradeFinal,
					coins: Number(ligne.coins || 0),
					isLeader: false,
					clanTag: tagClan,
					useClanTag,
				},
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Adhésion au clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de rejoindre ce clan pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/tag", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const tagSoumis = typeof req.body?.tag === "string" ? req.body.tag.trim() : "";
		const tagClan = nettoyerTag(tagSoumis);
		if (tagSoumis && !tagClan) {
			return res.status(400).json({ message: "Le tag du clan doit contenir 2 à 4 lettres ou chiffres." });
		}
		if (tagClan && contientMotInterditIdentifiant(tagClan)) {
			return res.status(400).json({ message: "Ce tag de clan n'est pas autorisé. Choisis-en un autre." });
		}
		let connexion;
		let transactionOuverte = false;

		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour modifier le tag du clan." });

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			if (!ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Tu n'appartiens actuellement à aucun clan." });
			}

			const clansAvant = await chargerListeClans(connexion);
			if (!determinerEstChef(clansAvant, ligne.profile_clan, utilisateur.username, ligne.equipped_grade)) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Seul le chef du clan peut modifier son tag." });
			}

			const [existants] = await connexion.execute(
				"SELECT name FROM clans WHERE name = ? FOR UPDATE",
				[ligne.profile_clan],
			);
			if (!existants[0]) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({ message: "Le clan n'a pas de configuration de tag." });
			}

			await connexion.execute(
				"UPDATE clans SET tag = ? WHERE name = ?",
				[tagClan, ligne.profile_clan],
			);
			if (!tagClan) {
				await connexion.execute(
					"UPDATE user_progression SET use_clan_tag = 0 WHERE profile_clan = ?",
					[ligne.profile_clan],
				);
				ligne.use_clan_tag = 0;
			}
			await connexion.commit();
			transactionOuverte = false;

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: tagClan ? `Le tag du clan est maintenant [${tagClan}].` : "Le tag du clan a été retiré.",
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: construireUtilisateurClan(utilisateur, ligne, clans),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Modification du tag de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le tag du clan n'a pas pu être modifié." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/tag-preference", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		if (typeof req.body?.useClanTag !== "boolean") {
			return res.status(400).json({ message: "Choisis si tu veux afficher le tag du clan." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour modifier ton tag affiché." });

			await connexion.beginTransaction();
			transactionOuverte = true;
			const { ligne } = await synchroniserProgressionUtilisateur(connexion, utilisateur.id);
			if (!ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Rejoins un clan avant de choisir son tag." });
			}

			const [clans] = await connexion.execute(
				"SELECT tag FROM clans WHERE name = ? LIMIT 1",
				[ligne.profile_clan],
			);
			const tagClan = clans[0]?.tag || "";
			if (req.body.useClanTag && !tagClan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Ce clan n'a pas défini de tag." });
			}

			await connexion.execute(
				"UPDATE user_progression SET use_clan_tag = ? WHERE user_id = ?",
				[req.body.useClanTag ? 1 : 0, utilisateur.id],
			);
			ligne.use_clan_tag = req.body.useClanTag ? 1 : 0;
			ligne.clan_tag = tagClan;
			await connexion.commit();
			transactionOuverte = false;

			const listeClans = await chargerListeClans(connexion);
			return res.json({
				message: req.body.useClanTag ? `Ton tag affiché est maintenant [${tagClan}].` : "Ton tag personnel est de nouveau affiché.",
				clans: listeClans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: construireUtilisateurClan(utilisateur, ligne, listeClans),
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Préférence de tag de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Ton choix de tag n'a pas pu être enregistré." });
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

			if (!ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Tu n'appartiens actuellement à aucun clan." });
			}

			const clansAvant = await chargerListeClans(connexion);
			const estChef = determinerEstChef(clansAvant, ligne.profile_clan, utilisateur.username, ligne.equipped_grade);
			if (estChef) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(409).json({
					message: "En tant que chef, utilise l'option « Supprimer le clan » pour dissoudre ton clan.",
				});
			}

			const gradeFinal = (ligne.equipped_grade === "clan_leader" || ligne.equipped_grade === "clan_member")
				? "member"
				: (ligne.equipped_grade || "member");

			await connexion.execute(
				"UPDATE user_progression SET profile_clan = '', use_clan_tag = 0, equipped_grade = ? WHERE user_id = ?",
				[gradeFinal, utilisateur.id],
			);
			await connexion.commit();
			transactionOuverte = false;
			await retirerSocketsDuClan(io, utilisateur.id);

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: "Tu as quitté ton clan.",
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: {
					username: utilisateur.username,
					clan: "",
					grade: gradeFinal,
					coins: Number(ligne.coins || 0),
					isLeader: false,
					clanTag: "",
					useClanTag: false,
				},
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Départ du clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de quitter ton clan pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/delete", actionClanLimitee, async (req, res) => {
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

			if (!ligne.profile_clan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Tu n'as aucun clan à supprimer." });
			}

			const clansAvant = await chargerListeClans(connexion);
			const estChef = determinerEstChef(clansAvant, ligne.profile_clan, utilisateur.username, ligne.equipped_grade);
			if (!estChef) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Seul le chef de clan peut supprimer ce clan." });
			}

			const nomSupprime = ligne.profile_clan;
			const [membresDuClan] = await connexion.execute(
				"SELECT user_id FROM user_progression WHERE LOWER(profile_clan) = LOWER(?)",
				[nomSupprime],
			);
			const gradeFinal = (ligne.equipped_grade === "clan_leader" || ligne.equipped_grade === "clan_member")
				? "member"
				: (ligne.equipped_grade || "member");

			await connexion.execute(
				`UPDATE user_progression
				SET profile_clan = '',
					use_clan_tag = 0,
					equipped_grade = CASE
						WHEN equipped_grade IN ('clan_leader', 'clan_member') THEN 'member'
						ELSE equipped_grade
					END
				WHERE LOWER(profile_clan) = LOWER(?)`,
				[nomSupprime],
			);
			// un clan recréé avec le même nom ne doit pas retrouver les anciens échanges.
			await connexion.execute(
				"DELETE FROM clan_messages WHERE LOWER(clan_name) = LOWER(?)",
				[nomSupprime],
			);
			await connexion.execute(
				"DELETE FROM clans WHERE name = ?",
				[nomSupprime],
			);
			await connexion.commit();
			transactionOuverte = false;
			await Promise.all(membresDuClan.map((membre) => retirerSocketsDuClan(io, membre.user_id)));

			const clans = await chargerListeClans(connexion);
			return res.json({
				message: `Le clan « ${nomSupprime} » a été supprimé.`,
				clans,
				clanCreationCost: CLAN_CREATION_COST,
				currentUser: {
					username: utilisateur.username,
					clan: "",
					grade: gradeFinal,
					coins: Number(ligne.coins || 0),
					isLeader: false,
					clanTag: "",
					useClanTag: false,
				},
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Suppression de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de supprimer ce clan pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.get("/messages", async (req, res) => {
		res.set("Cache-Control", "no-store");
		const avant = req.query.before;
		const apres = req.query.after;
		const curseur = avant ?? apres ?? "";
		const sens = avant !== undefined ? "before" : apres !== undefined ? "after" : "latest";

		if (curseur && (typeof curseur !== "string" || !/^\d{1,20}$/.test(curseur) || /^0+$/.test(curseur))) {
			return res.status(400).json({ message: "Le repère de chargement des messages est invalide." });
		}

		let connexion;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour lire la messagerie." });

			// le clan est déduit de la session pour que personne ne puisse lire un autre clan.
			const [lignes] = await connexion.execute(
				"SELECT profile_clan FROM user_progression WHERE user_id = ? LIMIT 1",
				[utilisateur.id],
			);
			const nomClan = String(lignes[0]?.profile_clan || "").trim();
			if (!nomClan) return res.status(403).json({ message: "Rejoins un clan pour lire sa messagerie." });

			const resultat = await lireMessagesClan(connexion, nomClan, curseur, sens);
			return res.json(resultat);
		} catch (error) {
			console.error("Lecture de la messagerie de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger les messages du clan." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.post("/messages", messageClanLimite, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const message = typeof req.body?.message === "string"
			? req.body.message.replace(/\r\n/g, "\n").trim()
			: "";
		if (!message || message.length > 500) {
			return res.status(400).json({ message: "Le message doit contenir entre 1 et 500 caractères." });
		}
		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour écrire dans la messagerie." });
			// le filtre bloque le message avant son enregistrement et son envoi au clan.
			if (contientMotInterdit(message)) {
				return res.status(400).json({ message: "Ton message contient un mot qui ne peut pas être envoyé." });
			}

			await connexion.beginTransaction();
			transactionOuverte = true;
			// le verrou empêche un départ du clan de passer pendant l'enregistrement du message.
			const [lignes] = await connexion.execute(
				"SELECT profile_clan FROM user_progression WHERE user_id = ? LIMIT 1 FOR UPDATE",
				[utilisateur.id],
			);
			const nomClan = String(lignes[0]?.profile_clan || "").trim();
			if (!nomClan) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(403).json({ message: "Rejoins un clan pour écrire dans sa messagerie." });
			}

			const [insertion] = await connexion.execute(
				"INSERT INTO clan_messages (clan_name, user_id, message, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())",
				[nomClan, utilisateur.id, message],
			);
			const [messages] = await connexion.execute(
				`SELECT CAST(clan_messages.id AS CHAR) AS id, users.username, clan_messages.message,
					DATE_FORMAT(clan_messages.created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM clan_messages
				JOIN users ON users.id = clan_messages.user_id
				WHERE clan_messages.id = ? LIMIT 1`,
				[insertion.insertId],
			);
			await connexion.commit();
			transactionOuverte = false;

			// la socket signale seulement une nouveauté, puis chaque membre relit l'api avec sa session.
			if (io) io.to(creerSalleClan(nomClan)).emit("clan:message:new");
			return res.status(201).json({ message: messages[0] });
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Envoi d'un message de clan impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le message n'a pas pu être envoyé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.put("/messages/:id", messageClanLimite, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const messageId = String(req.params.id || "");
		if (!/^\d{1,20}$/.test(messageId)) {
			return res.status(400).json({ message: "Identifiant de message invalide" });
		}

		const nouveauTexte = typeof req.body?.message === "string"
			? req.body.message.replace(/\r\n/g, "\n").trim()
			: "";
		if (!nouveauTexte || nouveauTexte.length > 500) {
			return res.status(400).json({ message: "Le message doit contenir entre 1 et 500 caractères." });
		}

		let connexion;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour modifier ce message." });

			const [lignes] = await connexion.execute(
				"SELECT id, clan_name, user_id FROM clan_messages WHERE id = ? LIMIT 1",
				[messageId],
			);
			const msg = lignes[0];
			if (!msg) return res.status(404).json({ message: "Ce message n'existe plus." });
			if (String(msg.user_id) !== String(utilisateur.id)) {
				return res.status(403).json({ message: "Tu ne peux modifier que tes propres messages." });
			}

			await connexion.execute("UPDATE clan_messages SET message = ? WHERE id = ?", [nouveauTexte, messageId]);

			if (io) {
				io.to(creerSalleClan(msg.clan_name)).emit("clan:message:updated", {
					id: messageId,
					message: nouveauTexte,
				});
			}

			return res.json({ id: messageId, message: nouveauTexte });
		} catch (error) {
			console.error("Modification message clan impossible :", error.code || error.message);
			return res.status(500).json({ message: "Le message n'a pas pu être modifié." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.delete("/messages/:id", actionClanLimitee, async (req, res) => {
		res.set("Cache-Control", "no-store");
		const messageId = String(req.params.id || "");
		if (!/^\d{1,20}$/.test(messageId)) {
			return res.status(400).json({ message: "Identifiant de message invalide" });
		}

		let connexion;
		try {
			connexion = await db.getConnection();
			const utilisateur = await lireSessionUtilisateur(connexion, req);
			if (!utilisateur) return res.status(401).json({ message: "Connecte-toi pour supprimer ce message." });

			const [lignes] = await connexion.execute(
				"SELECT id, clan_name, user_id FROM clan_messages WHERE id = ? LIMIT 1",
				[messageId],
			);
			const msg = lignes[0];
			if (!msg) return res.status(404).json({ message: "Ce message n'existe plus." });

			// autorise l'auteur du message OU le chef du clan à supprimer
			const [prog] = await connexion.execute(
				"SELECT profile_clan, equipped_grade FROM user_progression WHERE user_id = ? LIMIT 1",
				[utilisateur.id],
			);
			const estAuteur = String(msg.user_id) === String(utilisateur.id);
			const estChefDuClan = prog[0]?.equipped_grade === "clan_leader"
				&& String(prog[0]?.profile_clan || "").toLowerCase() === String(msg.clan_name).toLowerCase();

			if (!estAuteur && !estChefDuClan) {
				return res.status(403).json({ message: "Tu n'as pas l'autorisation de supprimer ce message." });
			}

			await connexion.execute("DELETE FROM clan_messages WHERE id = ?", [messageId]);

			if (io) {
				io.to(creerSalleClan(msg.clan_name)).emit("clan:message:deleted", { id: messageId });
			}

			return res.json({ deletedId: messageId });
		} catch (error) {
			console.error("Suppression message clan impossible :", error.code || error.message);
			return res.status(500).json({ message: "Le message n'a pas pu être supprimé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = creerRouteurClans;
