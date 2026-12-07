const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1"]);
const ADRESSES_BOUCLE_LOCALE = new Set(["127.0.0.1", "::1"]);

/**
 * N'active les outils d'essai que sur le serveur de développement accessible
 * depuis la machine locale, même si le drapeau est accidentellement laissé actif.
 */
function outilsEssaiUtilisabiliteActifs(req) {
	if (process.env.NODE_ENV !== "development" || process.env.ENABLE_USABILITY_TEST_TOOLS !== "true") {
		return false;
	}

	const hoteBrut = String(req.headers.host || "").toLowerCase();
	const hote = hoteBrut.startsWith("[")
		? hoteBrut.slice(1, hoteBrut.indexOf("]"))
		: hoteBrut.split(":")[0];
	const adresseLocale = String(req.socket?.remoteAddress || "").replace(/^::ffff:/i, "");

	return HOTES_LOCAUX.has(hote) && ADRESSES_BOUCLE_LOCALE.has(adresseLocale);
}

module.exports = { outilsEssaiUtilisabiliteActifs };
