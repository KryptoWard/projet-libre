const crypto = require("node:crypto");

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1"]);
const ADRESSES_BOUCLE_LOCALE = new Set(["127.0.0.1", "::1"]);
const NOM_COOKIE = "fnd_usability_mode";
const DUREE_COOKIE_SECONDES = 6 * 60 * 60;
const LONGUEUR_MINIMALE_CLE = 32;

function hoteDeRequete(req) {
	return String(req.hostname || "").trim().toLowerCase();
}

function configurationLocaleAutorisee(req) {
	if (process.env.NODE_ENV !== "development" || process.env.ENABLE_USABILITY_TEST_TOOLS !== "true") {
		return false;
	}

	const adresseLocale = String(req.socket?.remoteAddress || "").replace(/^::ffff:/i, "");
	return HOTES_LOCAUX.has(hoteDeRequete(req)) && ADRESSES_BOUCLE_LOCALE.has(adresseLocale);
}

function cleAccesValide() {
	return typeof process.env.USABILITY_TEST_ACCESS_KEY === "string"
		&& process.env.USABILITY_TEST_ACCESS_KEY.length >= LONGUEUR_MINIMALE_CLE;
}

function configurationVpsAutorisee(req) {
	if (process.env.NODE_ENV !== "production"
		|| process.env.ENABLE_USABILITY_TEST_TOOLS !== "true"
		|| req.secure !== true
		|| !cleAccesValide()) {
		return false;
	}

	const hotesAutorises = String(process.env.USABILITY_TEST_ALLOWED_HOST || "")
		.split(",")
		.map((hote) => hote.trim().toLowerCase())
		.filter(Boolean);
	return hotesAutorises.includes(hoteDeRequete(req));
}

function comparerSecrets(candidat, attendu) {
	if (typeof candidat !== "string" || typeof attendu !== "string") return false;
	const candidatBuffer = Buffer.from(candidat, "utf8");
	const attenduBuffer = Buffer.from(attendu, "utf8");
	return candidatBuffer.length === attenduBuffer.length
		&& crypto.timingSafeEqual(candidatBuffer, attenduBuffer);
}

function signatureModeEssai(expiration, hote) {
	return crypto.createHmac("sha256", process.env.USABILITY_TEST_ACCESS_KEY)
		.update(`${expiration}.${hote}`)
		.digest("base64url");
}

function modeEssaiSigneValide(req) {
	const cookie = String(req.headers.cookie || "")
		.split(";")
		.map((partie) => partie.trim())
		.find((partie) => partie.startsWith(`${NOM_COOKIE}=`))
		?.slice(NOM_COOKIE.length + 1);
	if (!cookie) return false;

	const [expirationTexte, signature, ...reste] = cookie.split(".");
	if (reste.length || !/^\d{10,13}$/.test(expirationTexte || "") || !signature) return false;
	const expiration = Number(expirationTexte);
	const expirationMs = expiration < 1e12 ? expiration * 1000 : expiration;
	if (!Number.isFinite(expirationMs) || expirationMs <= Date.now()) return false;

	const attendue = signatureModeEssai(expirationTexte, hoteDeRequete(req));
	return comparerSecrets(signature, attendue);
}

function outilsEssaiUtilisabiliteActifs(req) {
	if (configurationLocaleAutorisee(req)) return true;
	return configurationVpsAutorisee(req) && modeEssaiSigneValide(req);
}

function configurationEssaiDisponible(req) {
	return configurationLocaleAutorisee(req) || configurationVpsAutorisee(req);
}

function cleOrganisateurRequise(req) {
	return configurationVpsAutorisee(req);
}

function autoriserPreparationComptes(req) {
	if (configurationLocaleAutorisee(req)) return true;
	if (!configurationVpsAutorisee(req)) return false;
	return comparerSecrets(req.get("X-Usability-Test-Key"), process.env.USABILITY_TEST_ACCESS_KEY);
}

function definirCookieModeEssai(res, req) {
	if (!configurationVpsAutorisee(req)) return;
	const expiration = String(Math.floor(Date.now() / 1000) + DUREE_COOKIE_SECONDES);
	const signature = signatureModeEssai(expiration, hoteDeRequete(req));
	res.append(
		"Set-Cookie",
		`${NOM_COOKIE}=${expiration}.${signature}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DUREE_COOKIE_SECONDES}`,
	);
}

module.exports = {
	autoriserPreparationComptes,
	cleOrganisateurRequise,
	configurationEssaiDisponible,
	definirCookieModeEssai,
	outilsEssaiUtilisabiliteActifs,
};
