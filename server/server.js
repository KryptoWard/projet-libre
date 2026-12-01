require("dotenv").config();

const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const db = require("./db");
const authRoutes = require("./auth");
const muralRoutes = require("./murals");

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			scriptSrc: ["'self'", "https://challenges.cloudflare.com"],
			frameSrc: ["'self'", "https://challenges.cloudflare.com"],
			connectSrc: ["'self'", "https://challenges.cloudflare.com"],
		},
	},
}));
app.use(express.json({ limit: "10kb" }));

app.get("/api/config", (_req, res) => {
	res.set("Cache-Control", "no-store");
	res.json({ turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || "" });
});

app.use("/api/auth", authRoutes);
app.use("/api/murals", muralRoutes);
app.use(express.static(path.join(__dirname, "..", "src"), { index: "accueil.html" }));

async function demarrer() {
	await db.query("SELECT 1");
	app.listen(port, host, () => {
		console.log(`Fight & Draw écoute sur ${host}:${port}`);
	});
}

demarrer().catch((error) => {
	console.error("Démarrage impossible : vérifie la configuration de la base.", error.code || "erreur inconnue");
	process.exit(1);
});
