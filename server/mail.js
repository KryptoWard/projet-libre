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

module.exports = { envoyerLienConfirmation };
