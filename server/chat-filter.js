const MOTS_INTERDITS = [
	"connard",
	"connards",
	"connasse",
	"connasses",
	"encule",
	"encules",
	"enculer",
	"enculee",
	"merde",
	"putain",
	"salope",
	"salopes",
	"salopard",
	"salopards",
	"pute",
	"putes",
	"petasse",
	"petasses",
	"poufiasse",
	"pouffiasse",
	"grognasse",
	"garce",
	"cagole",
	"con",
	"cons",
	"conne",
	"connes",
	"suce",
	"batard",
	"batards",
	"enfoire",
	"enfoires",
	"ordure",
	"raclure",
	"trouduc",
	"trou du cul",
	"fils de pute",
	"fdp",
	"ntm",
	"nique",
	"niquer",
	"niques",
	"tg",
	"ta gueule",
	"ferme ta gueule",
	"suicide toi",
	"kys",
	"fuck",
	"fucking",
	"fucker",
	"motherfucker",
	"shit",
	"bitch",
	"bitches",
	"whore",
	"slut",
	"cunt",
	"asshole",
	"bastard",
	"nazi",
	"nazis",
	"neonazi",
	"neonazis",
	"hitler",
	"sieg heil",
	"heil hitler",
	"kkk",
	"nigga",
	"niggas",
	"nigger",
	"niggers",
	"negro",
	"negros",
	"negre",
	"negres",
	"negresse",
	"bamboula",
	"bamboulas",
	"bougnoule",
	"bougnoules",
	"bicot",
	"bicots",
	"raton",
	"ratons",
	"youpin",
	"youpins",
	"youpine",
	"chink",
	"chinks",
	"chinetoque",
	"chinetoques",
	"niakoue",
	"niakoues",
	"baptou",
	"babtou",
	"spic",
	"kike",
	"wetback",
	"gook",
	"akbar",
	"pd",
	"pds",
	"pede",
	"pedes",
	"tapette",
	"tapettes",
	"fiotte",
	"fiottes",
	"tarlouze",
	"tarlouzes",
	"tantouze",
	"tantouse",
	"gouine",
	"gouines",
	"travelo",
	"travelos",
	"fag",
	"fags",
	"faggot",
	"faggots",
	"dyke",
	"tranny",
	"mongolien",
	"mongoliens",
	"retarded",
	"pedophile",
	"violeur",
];

const MOTS_UNIQUES = [...new Set(MOTS_INTERDITS)];

function echapperRegex(texte) {
	return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
}

const MOTIFS_INTERDITS = MOTS_UNIQUES.map((mot) => new RegExp(
	`(^|[^\\p{L}\\p{N}])${echapperRegex(mot)}(?=$|[^\\p{L}\\p{N}])`,
	"u",
));

function normaliserMessage(message) {
	return String(message || "")
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLocaleLowerCase("fr");
}

function normaliserVariantes(messageNormalise) {
	return messageNormalise
		.replace(/0/g, "o")
		.replace(/1/g, "i")
		.replace(/3/g, "e")
		.replace(/4/g, "a")
		.replace(/5/g, "s")
		.replace(/7/g, "t")
		.replace(/@/g, "a")
		.replace(/\$/g, "s")
		.replace(/(\p{L})\1{2,}/gu, "$1");
}

function contientMotInterdit(message) {
	// les accents sont retirés avant la recherche pour traiter les variantes écrites.
	const messageNormalise = normaliserMessage(message);
	const messageVariante = normaliserVariantes(messageNormalise);

	// les limites de mot évitent de bloquer une suite de lettres au milieu d'un mot.
	return MOTIFS_INTERDITS.some((motif) => motif.test(messageNormalise) || motif.test(messageVariante));
}

module.exports = contientMotInterdit;
