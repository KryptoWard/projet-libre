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

	await transport.sendMail({
		from: process.env.SMTP_FROM,
		to: email,
		subject: "Confirme ton adresse e-mail — Fight & Draw",
		text: `Pour confirmer ton adresse e-mail, ouvre ce lien :\n\n${lien.toString()}\n\nCe lien expire dans 24 heures.`,
		html: `<p>Pour confirmer ton adresse e-mail, clique sur ce lien :</p><p><a href="${lien.toString()}">Confirmer mon adresse</a></p><p>Ce lien expire dans 24 heures.</p>`,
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
