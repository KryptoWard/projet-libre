const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

async function verifierTurnstile(token, ip) {
	if (!token || token.length > 2048) return false;

	const form = new FormData();
	form.set("secret", process.env.TURNSTILE_SECRET_KEY);
	form.set("response", token);
	if (ip) form.set("remoteip", ip);

	try {
		const response = await fetch(TURNSTILE_URL, {
			method: "POST",
			body: form,
			signal: AbortSignal.timeout(10000),
		});
		if (!response.ok) return false;

		const result = await response.json();
		const publicUrl = new URL(process.env.PUBLIC_URL);
		return result.success === true && result.hostname === publicUrl.hostname;
	} catch (error) {
		console.error("Échec de la vérification Turnstile");
		return false;
	}
}

module.exports = verifierTurnstile;
