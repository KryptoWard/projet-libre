const MOTS_INTERDITS = [
	"connard",
	"connasse",
	"encule",
	"merde",
	"putain",
	"salope",
	"fuck",
	"shit",
	"nazi",
	"hitler",
	"nigga",
	"negro",
	"chink",
	"baptou",
	"akbar",
	"suce",
	"pute",
	"cagole",
	"con",
	"merde",
];

const MOTIFS_INTERDITS = MOTS_INTERDITS.map((mot) => new RegExp(
	`(^|[^\\p{L}\\p{N}])${mot}(?=$|[^\\p{L}\\p{N}])`,
	"u",
));

function contientMotInterdit(message) {
	// les accents sont retirés avant la recherche pour traiter les variantes écrites.
	const messageNormalise = message
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLocaleLowerCase("fr");

	// les limites de mot évitent de bloquer une suite de lettres au milieu d'un mot.
	return MOTIFS_INTERDITS.some((motif) => motif.test(messageNormalise));
}

module.exports = contientMotInterdit;
