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

io.on("connection", (socket) => {
	socket.on("mural:join", async (slug, repondre) => {
		const repondreAuClient = typeof repondre === "function" ? repondre : () => {};
		if (typeof slug !== "string" || !/^[a-z0-9-]{1,64}$/.test(slug)) {
			repondreAuClient({ ok: false });
			return;
		}

		try {
			let autorise;
			if (estSalonPrive(slug)) {
				const utilisateur = await lireSessionUtilisateur(db, socket.request);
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

			// chaque connexion reçoit les poses d'une fresque existante uniquement.
			for (const salle of socket.rooms) {
				if (salle.startsWith("mural:")) await socket.leave(salle);
			}
			await socket.join(`mural:${slug}`);
			repondreAuClient({ ok: true, slug });
		} catch (error) {
			console.error("Abonnement à la fresque impossible :", error.code || "erreur base de données");
			repondreAuClient({ ok: false });
		}
	});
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
