const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("./db");
const { lireSessionUtilisateur } = require("./progression");

const SUJETS_CONTACT = {
	question: "Question sur le jeu",
	report: "Signalement sur la fresque",
	bug: "Bug technique",
	account: "Compte ou données personnelles",
};

const creationDiscussionLimitee = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 5,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({
		message: "Trop de discussions ouvertes. Réessaie dans quelques minutes.",
	}),
});

const envoiMessageLimite = rateLimit({
	windowMs: 60 * 1000,
	limit: 15,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler: (_req, res) => res.status(429).json({
		message: "Tu envoies trop de messages. Patiente quelques secondes.",
	}),
});

function identifiantValide(valeur) {
	return typeof valeur === "string" && /^[1-9]\d{0,19}$/.test(valeur);
}

function nettoyerLigne(valeur) {
	if (typeof valeur !== "string") return "";
	return valeur.replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").trim();
}

function nettoyerMessage(valeur) {
	if (typeof valeur !== "string") return "";
	return valeur
		.replace(/\r\n?/g, "\n")
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, "")
		.trim();
}

function enregistrerSocketsSupport(io) {
	if (!io) return;

	io.on("connection", (socket) => {
		socket.on("support:watch", async (repondre) => {
			const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
			try {
				for (const salle of socket.rooms) {
					if (salle.startsWith("support:user:")) await socket.leave(salle);
				}

				const utilisateur = await lireSessionUtilisateur(db, socket.request);
				if (!utilisateur) {
					repondreAuClient({ ok: false });
					return;
				}

				await socket.join(`support:user:${utilisateur.id}`);
				const [staff] = await db.execute(
					"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1",
					[utilisateur.id],
				);
				if (staff[0]) {
					await socket.join("support:staff");
				}
				repondreAuClient({ ok: true });
			} catch (error) {
				console.error("Abonnement support impossible :", error.code || "erreur base de données");
				repondreAuClient({ ok: false });
			}
		});

		socket.on("support:join", async (threadIdBrut, repondre) => {
			const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
			const threadId = String(threadIdBrut || "");
			if (!identifiantValide(threadId)) {
				repondreAuClient({ ok: false });
				return;
			}

			try {
				for (const salle of socket.rooms) {
					if (salle.startsWith("support:thread:")) await socket.leave(salle);
				}

				const utilisateur = await lireSessionUtilisateur(db, socket.request);
				if (!utilisateur) {
					repondreAuClient({ ok: false });
					return;
				}

				const [fils] = await db.execute(
					"SELECT id, user_id FROM support_threads WHERE id = ? LIMIT 1",
					[threadId],
				);
				const fil = fils[0];
				if (!fil) {
					repondreAuClient({ ok: false });
					return;
				}

				let autorise = String(fil.user_id) === String(utilisateur.id);
				if (!autorise) {
					const [staff] = await db.execute(
						"SELECT user_id FROM site_staff WHERE user_id = ? LIMIT 1",
						[utilisateur.id],
					);
					autorise = Boolean(staff[0]);
				}
				if (!autorise) {
					repondreAuClient({ ok: false });
					return;
				}

				await socket.join(`support:thread:${threadId}`);
				repondreAuClient({ ok: true, threadId });
			} catch (error) {
				console.error("Abonnement à la discussion impossible :", error.code || "erreur base de données");
				repondreAuClient({ ok: false });
			}
		});
	});
}

function creerRouteurContact(io) {
	enregistrerSocketsSupport(io);

	const routeur = express.Router();

	routeur.use(async (req, res, next) => {
		res.set("Cache-Control", "no-store");
		try {
			const utilisateur = await lireSessionUtilisateur(db, req);
			if (!utilisateur) {
				return res.status(401).json({ message: "Connecte-toi pour discuter avec l’équipe." });
			}
			req.utilisateur = utilisateur;
			return next();
		} catch (error) {
			console.error("Lecture de session contact impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "La session n’a pas pu être vérifiée." });
		}
	});

	routeur.get("/threads", async (req, res) => {
		try {
			const [fils] = await db.execute(
				`SELECT CAST(st.id AS CHAR) AS id,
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
				WHERE st.user_id = ?
				ORDER BY st.updated_at DESC, st.id DESC
				LIMIT 30`,
				[req.utilisateur.id],
			);

			return res.json({
				threads: fils.map((fil) => ({
					...fil,
					messageCount: Number(fil.messageCount || 0),
				})),
			});
		} catch (error) {
			console.error("Lecture des discussions joueur impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger tes discussions." });
		}
	});

	routeur.post("/threads", creationDiscussionLimitee, async (req, res) => {
		const corps = req.body || {};
		const topic = typeof corps.topic === "string" ? corps.topic.trim() : "";
		if (!Object.prototype.hasOwnProperty.call(SUJETS_CONTACT, topic)) {
			return res.status(400).json({ message: "Choisis un sujet valide." });
		}

		const coords = topic === "report" ? nettoyerLigne(corps.coords) : "";
		if (coords.length > 40) {
			return res.status(400).json({ message: "Les coordonnées ne doivent pas dépasser 40 caractères." });
		}

		const message = nettoyerMessage(corps.message);
		if (message.length < 3 || message.length > 1200) {
			return res.status(400).json({ message: "Le message doit contenir entre 3 et 1200 caractères." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			const [ouverts] = await connexion.execute(
				"SELECT COUNT(*) AS nombre FROM support_threads WHERE user_id = ? AND status = 'open' FOR UPDATE",
				[req.utilisateur.id],
			);
			if (Number(ouverts[0]?.nombre || 0) >= 5) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({
					message: "Tu as déjà 5 discussions ouvertes. Écris dans une discussion existante ou attends la réponse du staff.",
				});
			}

			const [insertThread] = await connexion.execute(
				`INSERT INTO support_threads
					(user_id, topic, coords, status, last_sender_role, updated_at, created_at)
				VALUES (?, ?, ?, 'open', 'user', UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
				[req.utilisateur.id, topic, coords || null],
			);
			const threadId = String(insertThread.insertId);

			await connexion.execute(
				`INSERT INTO support_messages
					(thread_id, sender_id, sender_username, is_staff, message, created_at)
				VALUES (?, ?, ?, 0, ?, UTC_TIMESTAMP())`,
				[threadId, req.utilisateur.id, req.utilisateur.username, message],
			);

			await connexion.commit();
			transactionOuverte = false;

			io?.to("support:staff").emit("support:updated", { threadId });
			return res.status(201).json({
				threadId,
				message: "Discussion ouverte avec l’équipe.",
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Création de discussion impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible d’ouvrir la discussion pour le moment." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	routeur.get("/threads/:threadId", async (req, res) => {
		const threadId = req.params.threadId;
		if (!identifiantValide(threadId)) {
			return res.status(400).json({ message: "Identifiant de discussion invalide." });
		}

		try {
			const [fils] = await db.execute(
				`SELECT CAST(id AS CHAR) AS id,
					topic,
					coords,
					status,
					last_sender_role AS lastSenderRole,
					closed_by_username AS closedByUsername,
					DATE_FORMAT(closed_at, '%Y-%m-%dT%H:%i:%s.000Z') AS closedAt,
					DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%s.000Z') AS updatedAt,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM support_threads
				WHERE id = ? AND user_id = ?
				LIMIT 1`,
				[threadId, req.utilisateur.id],
			);
			if (!fils[0]) {
				return res.status(404).json({ message: "Cette discussion n’existe pas." });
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
			console.error("Lecture de discussion impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Impossible de charger la discussion." });
		}
	});

	routeur.post("/threads/:threadId/messages", envoiMessageLimite, async (req, res) => {
		const threadId = req.params.threadId;
		if (!identifiantValide(threadId)) {
			return res.status(400).json({ message: "Identifiant de discussion invalide." });
		}

		const message = nettoyerMessage(req.body?.message);
		if (message.length < 1 || message.length > 1200) {
			return res.status(400).json({ message: "Le message doit contenir entre 1 et 1200 caractères." });
		}

		let connexion;
		let transactionOuverte = false;
		try {
			connexion = await db.getConnection();
			await connexion.beginTransaction();
			transactionOuverte = true;

			const [fils] = await connexion.execute(
				"SELECT id, status FROM support_threads WHERE id = ? AND user_id = ? LIMIT 1 FOR UPDATE",
				[threadId, req.utilisateur.id],
			);
			const fil = fils[0];
			if (!fil) {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(404).json({ message: "Cette discussion n’existe pas." });
			}
			if (fil.status !== "open") {
				await connexion.rollback();
				transactionOuverte = false;
				return res.status(400).json({ message: "Cette discussion est clôturée. Ouvre une nouvelle discussion si besoin." });
			}

			const [insertion] = await connexion.execute(
				`INSERT INTO support_messages
					(thread_id, sender_id, sender_username, is_staff, message, created_at)
				VALUES (?, ?, ?, 0, ?, UTC_TIMESTAMP())`,
				[threadId, req.utilisateur.id, req.utilisateur.username, message],
			);
			await connexion.execute(
				"UPDATE support_threads SET last_sender_role = 'user', updated_at = UTC_TIMESTAMP() WHERE id = ?",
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

			io?.to("support:staff").emit("support:updated", { threadId });
			io?.to(`support:thread:${threadId}`).emit("support:message", { threadId });

			const cree = crees[0];
			return res.status(201).json({
				message: cree ? { ...cree, isStaff: Boolean(cree.isStaff) } : null,
			});
		} catch (error) {
			if (connexion && transactionOuverte) await connexion.rollback().catch(() => {});
			console.error("Envoi du message support impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Le message n’a pas pu être envoyé." });
		} finally {
			if (connexion) connexion.release();
		}
	});

	return routeur;
}

module.exports = creerRouteurContact;
