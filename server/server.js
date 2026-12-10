require("dotenv").config();

const { createServer } = require("node:http");
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const { Server: SocketServer } = require("socket.io");
const db = require("./db");
const authRoutes = require("./auth");
const creerRouteurMural = require("./murals");
const { creerRouteurProgression, lireSessionUtilisateur } = require("./progression");
const { creerRouteurSalons, estSalonPrive, lireAccesSalon } = require("./rooms");
const creerRouteurClans = require("./clans");
const creerRouteurModeration = require("./moderation");
const creerRouteurContact = require("./contact");
const creerRouteurAnnonces = require("./announcements");
const {
	cleOrganisateurRequise,
	configurationEssaiDisponible,
	outilsEssaiUtilisabiliteActifs,
} = require("./usability-test-mode");

const app = express();
const staticRoot = process.env.STATIC_ROOT || path.join(__dirname, "..", "src");
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const serveurHttp = createServer(app);
const io = new SocketServer(serveurHttp, { path: "/api/socket.io/" });
const nombreMaxJoueursAffiches = 20;
const presencesFresques = new Map();
const joueursParFresque = new Map();
const etatAffichageFresques = new Map();

function obtenirPresencesFresque(slug) {
	if (!presencesFresques.has(slug)) presencesFresques.set(slug, new Map());
	return presencesFresques.get(slug);
}

function enregistrerPresence(slug, presence) {
	const presences = obtenirPresencesFresque(slug);
	const joueurs = joueursParFresque.get(slug) || new Map();
	const nombre = joueurs.get(presence.userId) || 0;
	joueurs.set(presence.userId, nombre + 1);
	joueursParFresque.set(slug, joueurs);
	presences.set(presence.socketId, presence);
}

function retirerPresence(slug, presence) {
	obtenirPresencesFresque(slug).delete(presence.socketId);
	const joueurs = joueursParFresque.get(slug);
	if (!joueurs) return;
	const nombre = joueurs.get(presence.userId) || 0;
	if (nombre <= 1) joueurs.delete(presence.userId);
	else joueurs.set(presence.userId, nombre - 1);
}

function nomSalleClan(slug, clan) {
	return `mural:${slug}:clan:${clan.toLocaleLowerCase()}`;
}

function estVisiblePour(destinataire, presence, affichageLimite) {
	if (destinataire.socketId === presence.socketId) return false;
	if (!affichageLimite) return true;
	return Boolean(destinataire.clan && presence.clan
		&& destinataire.clan.toLocaleLowerCase() === presence.clan.toLocaleLowerCase());
}

function envoyerInstantaneFresque(slug) {
	const presences = obtenirPresencesFresque(slug);
	const liste = [...presences.values()];
	const affichageLimite = (joueursParFresque.get(slug)?.size || 0) > nombreMaxJoueursAffiches;
	etatAffichageFresques.set(slug, affichageLimite);
	io.to(`mural:${slug}`).emit("mural:cursor:snapshot", { affichageLimite, presences: [] });

	for (const destinataire of liste) {
		const visibles = liste
			.filter((presence) => presence.x !== null && presence.y !== null)
			.filter((presence) => estVisiblePour(destinataire, presence, affichageLimite))
			.map(({ socketId, username, x, y }) => ({ socketId, username, x, y }));
		io.to(destinataire.socketId).emit("mural:cursor:snapshot", {
			affichageLimite,
			presences: visibles,
		});
	}
}

function transmettreCurseurFresque(slug, type, presence) {
	const affichageLimite = (joueursParFresque.get(slug)?.size || 0) > nombreMaxJoueursAffiches;
	const evenement = type === "leave" ? "mural:cursor:leave" : "mural:cursor:update";
	const donnees = type === "leave"
		? { socketId: presence.socketId }
		: { socketId: presence.socketId, username: presence.username, x: presence.x, y: presence.y };

	if (!affichageLimite) {
		io.to(`mural:${slug}`).except(presence.socketId).emit(evenement, donnees);
	} else if (presence.clan) {
		io.to(nomSalleClan(slug, presence.clan)).except(presence.socketId).emit(evenement, donnees);
	}
}

function supprimerPresenceFresque(socket, recalculer = true) {
	const slug = socket.data.muralSlug;
	if (!slug) return;

	const presences = obtenirPresencesFresque(slug);
	const presence = presences.get(socket.id);
	if (presence) {
		retirerPresence(slug, presence);
		if (presence.x !== null && presence.y !== null) transmettreCurseurFresque(slug, "leave", presence);
	}
	socket.data.muralSlug = null;

	if (recalculer) {
		const limiteAvant = etatAffichageFresques.get(slug);
		const limiteMaintenant = (joueursParFresque.get(slug)?.size || 0) > nombreMaxJoueursAffiches;
		if (limiteAvant !== limiteMaintenant) envoyerInstantaneFresque(slug);
		else etatAffichageFresques.set(slug, limiteMaintenant);
		if (presences.size === 0) {
			presencesFresques.delete(slug);
			joueursParFresque.delete(slug);
			etatAffichageFresques.delete(slug);
		}
	}
}

io.on("connection", (socket) => {
	// chaque onglet doit prouver sa session avant de rejoindre son canal de réserve.
	socket.on("progression:join", async (repondre) => {
		const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
		try {
			const utilisateur = await lireSessionUtilisateur(db, socket.request);
			if (!utilisateur) {
				repondreAuClient({ ok: false });
				return;
			}
			await socket.join(`progression:${utilisateur.id}`);
			repondreAuClient({ ok: true });
		} catch (error) {
			console.error("Abonnement à la réserve impossible :", error.code || "erreur base de données");
			repondreAuClient({ ok: false });
		}
	});

	socket.on("mural:join", async (slug, repondre) => {
		const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
		if (typeof slug !== "string" || !/^[a-z0-9-]{1,64}$/.test(slug)) {
			repondreAuClient({ ok: false });
			return;
		}

		try {
			let autorise;
			const utilisateur = await lireSessionUtilisateur(db, socket.request);
			if (estSalonPrive(slug)) {
				const salon = utilisateur && await lireAccesSalon(db, slug, utilisateur.id);
				autorise = salon && !salon.expired;
			} else {
				const [fresques] = await db.execute("SELECT id FROM murals WHERE slug = ? LIMIT 1", [slug]);
				autorise = Boolean(fresques[0]);
			}
			if (!autorise) {
				repondreAuClient({ ok: false });
				return;
			}
			let clanUtilisateur = "";
			if (utilisateur) {
				const [lignes] = await db.execute(
					"SELECT profile_clan FROM user_progression WHERE user_id = ? LIMIT 1",
					[utilisateur.id],
				);
				clanUtilisateur = String(lignes[0]?.profile_clan || "").trim();
			}

			const ancienSlug = socket.data.muralSlug;
			const ancienneLimite = ancienSlug ? etatAffichageFresques.get(ancienSlug) : null;
			supprimerPresenceFresque(socket, false);
			for (const salle of socket.rooms) {
				if (salle.startsWith("mural:")) await socket.leave(salle);
			}
			await socket.join(`mural:${slug}`);
			if (clanUtilisateur) await socket.join(nomSalleClan(slug, clanUtilisateur));
			socket.data.muralSlug = slug;
			socket.data.muralUtilisateur = utilisateur;
			socket.data.muralDerniereEmission = 0;
			socket.data.muralClan = clanUtilisateur;
			if (utilisateur) {
				const presence = {
					socketId: socket.id,
					userId: String(utilisateur.id),
					username: String(utilisateur.username || "Joueur").slice(0, 24),
					clan: socket.data.muralClan,
					x: null,
					y: null,
				};
				enregistrerPresence(slug, presence);
				const presences = obtenirPresencesFresque(slug);
				const limiteAvant = etatAffichageFresques.get(slug);
				const limiteMaintenant = (joueursParFresque.get(slug)?.size || 0) > nombreMaxJoueursAffiches;
				if (limiteAvant !== limiteMaintenant) envoyerInstantaneFresque(slug);
				else {
					etatAffichageFresques.set(slug, limiteMaintenant);
					io.to(socket.id).emit("mural:cursor:snapshot", {
						affichageLimite: limiteMaintenant,
						presences: [...presences.values()]
							.filter((autre) => autre.socketId !== socket.id && autre.x !== null && autre.y !== null)
							.filter((autre) => estVisiblePour(presence, autre, limiteMaintenant))
							.map(({ socketId, username, x, y }) => ({ socketId, username, x, y })),
					});
				}
			} else {
				io.to(socket.id).emit("mural:cursor:snapshot", { affichageLimite: false, presences: [] });
			}
			if (ancienSlug && ancienneLimite !== null) {
				const anciennesPresences = obtenirPresencesFresque(ancienSlug);
				const limiteMaintenant = (joueursParFresque.get(ancienSlug)?.size || 0) > nombreMaxJoueursAffiches;
				if (ancienneLimite !== limiteMaintenant) envoyerInstantaneFresque(ancienSlug);
				else etatAffichageFresques.set(ancienSlug, limiteMaintenant);
				if (anciennesPresences.size === 0) {
					presencesFresques.delete(ancienSlug);
					joueursParFresque.delete(ancienSlug);
					etatAffichageFresques.delete(ancienSlug);
				}
			}
			repondreAuClient({ ok: true, slug });
		} catch (error) {
			console.error("Abonnement à la fresque impossible :", error.code || "erreur base de données");
			repondreAuClient({ ok: false });
		}
	});

	socket.on("mural:cursor", (coordonnees) => {
		const slug = socket.data.muralSlug;
		if (!slug || !socket.data.muralUtilisateur) return;
		const presence = obtenirPresencesFresque(slug).get(socket.id);
		if (!presence) return;

		if (coordonnees === null) {
			if (presence.x !== null && presence.y !== null) {
				presence.x = null;
				presence.y = null;
				transmettreCurseurFresque(slug, "leave", presence);
			}
			return;
		}

		const x = Number(coordonnees?.x);
		const y = Number(coordonnees?.y);
		if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > 5000 || y > 5000) return;
		const now = Date.now();
		if (now - Number(socket.data.muralDerniereEmission || 0) < 80) return;
		if (presence.x === x && presence.y === y) return;

		socket.data.muralDerniereEmission = now;
		presence.x = x;
		presence.y = y;
		transmettreCurseurFresque(slug, "update", presence);
	});

	socket.on("disconnect", () => supprimerPresenceFresque(socket));
});

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			scriptSrc: ["'self'", "https://challenges.cloudflare.com"],
			frameSrc: ["'self'", "https://challenges.cloudflare.com"],
			imgSrc: ["'self'", "data:"],
			connectSrc: [
				"'self'",
				"https://challenges.cloudflare.com",
				"wss://fightanddraw.me",
				"wss://www.fightanddraw.me",
				"ws://localhost:*",
				"ws://127.0.0.1:*",
			],
		},
	},
}));
app.use(express.json({ limit: "10kb" }));

app.get("/api/config", (_req, res) => {
	res.set("Cache-Control", "no-store");
	res.json({
		turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || "",
		usabilityTestSetupEnabled: configurationEssaiDisponible(_req),
		usabilityTestAccessKeyRequired: cleOrganisateurRequise(_req),
		usabilityTestToolsEnabled: outilsEssaiUtilisabiliteActifs(_req),
	});
});

app.use("/api/auth", authRoutes);
app.use("/api/progression", creerRouteurProgression());
app.use("/api/clans", creerRouteurClans(io));
app.use("/api/rooms", creerRouteurSalons());
app.use("/api/murals", creerRouteurMural(io));
app.use("/api/moderation", creerRouteurModeration(io));
app.use("/api/contact", creerRouteurContact(io));
app.use("/api/announcements", creerRouteurAnnonces());
app.use(express.static(staticRoot, { index: "accueil.html" }));

// Les routes API et les ressources manquantes gardent leur réponse habituelle.
app.get(/^(?!\/(?:api|public)(?:\/|$)).*/, (req, res, next) => {
	if (!req.accepts("html")) return next();
	res.status(404).sendFile(path.join(staticRoot, "404.html"));
});

async function demarrer() {
	await db.query("SELECT 1");
	serveurHttp.listen(port, host, () => {
		console.log(`Fight & Draw écoute sur ${host}:${port}`);
	});
}

demarrer().catch((error) => {
	console.error("Démarrage impossible : vérifie la configuration de la base.", error.code || "erreur inconnue");
	process.exit(1);
});
