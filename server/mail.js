const nodemailer = require("nodemailer");

const secure = process.env.SMTP_SECURE === "true";
const transport = nodemailer.createTransport({
	host: process.env.SMTP_HOST,
	port: Number(process.env.SMTP_PORT || 587),
	secure,
	requireTLS: !secure && process.env.SMTP_REQUIRE_TLS !== "false",
	tls: process.env.SMTP_TLS_SERVERNAME
		? { servername: process.env.SMTP_TLS_SERVERNAME }
		: undefined,
	auth: {
		user: process.env.SMTP_USER,
		pass: process.env.SMTP_PASSWORD,
	},
});

async function envoyerLienConfirmation(email, token) {
	const lien = new URL("verification.html", `${process.env.PUBLIC_URL}/`);
	// Le fragment n’est pas envoyé dans les journaux HTTP lors de l’ouverture du lien.
	lien.hash = new URLSearchParams({ token }).toString();
	const accueil = new URL("/", process.env.PUBLIC_URL).toString();

	await transport.sendMail({
		from: process.env.SMTP_FROM,
		to: email,
		subject: "Confirme ton adresse e-mail — Fight & Draw",
		text: `Fight & Draw\n\nConfirme ton adresse e-mail pour activer ton compte :\n\n${lien.toString()}\n\nCe lien expire dans 24 heures.\n\nTu reçois ce message parce qu’une inscription a été demandée sur Fight & Draw avec cette adresse e-mail. Si tu n’en es pas à l’origine, ignore ce message. Le compte ne sera pas activé sans confirmation.\n\nFight & Draw\n${accueil}`,
		html: `<main style="max-width:560px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;color:#18202a;line-height:1.6"><p style="margin:0 0 8px;font-size:14px;color:#596575">Fight &amp; Draw</p><h1 style="margin:0 0 20px;font-size:24px;line-height:1.3">Confirme ton adresse e-mail</h1><p>Confirme ton adresse pour activer ton compte Fight &amp; Draw.</p><p style="margin:24px 0"><a href="${lien.toString()}" style="display:inline-block;padding:12px 18px;background:#ff684f;color:#111;text-decoration:none;font-weight:bold">Confirmer mon adresse</a></p><p>Ce lien expire dans 24 heures.</p><hr style="margin:28px 0;border:0;border-top:1px solid #d8dde3"><p style="font-size:13px;color:#596575">Tu reçois ce message parce qu’une inscription a été demandée sur Fight &amp; Draw avec cette adresse e-mail. Si tu n’en es pas à l’origine, ignore ce message. Le compte ne sera pas activé sans confirmation.</p><p style="margin:20px 0 0;font-size:13px"><a href="${accueil}" style="color:#34465b">Fight &amp; Draw</a></p></main>`,
	});
}

async function envoyerLienReinitialisation(email, token) {
	const lien = new URL("reset-password.html", `${process.env.PUBLIC_URL}/`);
	// le fragment reste dans le navigateur et ne part pas dans les requêtes de page.
	lien.hash = new URLSearchParams({ token }).toString();

	await transport.sendMail({
		from: process.env.SMTP_FROM,
		to: email,
		subject: "Réinitialise ton mot de passe — Fight & Draw",
		text: `Pour choisir un nouveau mot de passe, ouvre ce lien :\n\n${lien.toString()}\n\nCe lien expire dans 30 minutes. Si tu n’as pas demandé de changement, ignore ce message.`,
		html: `<p>Une demande de changement de mot de passe a été faite pour ton compte.</p><p><a href="${lien.toString()}">Choisir un nouveau mot de passe</a></p><p>Ce lien expire dans 30 minutes. Si tu n’as pas demandé de changement, ignore ce message.</p>`,
	});
}

module.exports = { envoyerLienConfirmation, envoyerLienReinitialisation };
