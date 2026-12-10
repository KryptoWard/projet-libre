// Couleurs de base (gratuites pour tout le monde)
const BASE_COLORS = [
    "#ffffff", "#222222", "#ff6b6b", "#e51400", "#DC143C", "#ffb347", "#ff8c00",
    "#cc5500", "#fff380", "#f5d328", "#c29b0c", "#91c94d", "#4caf50", "#4d6c27", "#80deea",
    "#56c6c6", "#00838f", "#64b5f6", "#1976d2", "#0d47a1", "#6610f2", "#7138a8", "#4a148c",
    "#ff7ab6", "#e91e63", "#880e4f", "#8d5a3b", "#4e342e"
];

const MAX_PIXEL_STOCK = 50;
const REWARD_PIXELS_STEP = 500;
const REWARD_COINS_AMOUNT = 100;
const CLAN_CREATION_COST = 1000;

const STOCK_LEVELS = [
    {
        level: 0,
        maxStock: 50,
        price: 0,
        description: "Capacité de départ : jusqu'à 50 pixels en réserve."
    },
    {
        level: 1,
        maxStock: 75,
        price: 80,
        description: "Porte la réserve maximale à 75 pixels."
    },
    {
        level: 2,
        maxStock: 100,
        price: 160,
        description: "Porte la réserve maximale à 100 pixels."
    },
    {
        level: 3,
        maxStock: 150,
        price: 280,
        description: "Porte la réserve maximale à 150 pixels."
    },
    {
        level: 4,
        maxStock: 200,
        price: 450,
        description: "Porte la réserve maximale à 200 pixels."
    },
    {
        level: 5,
        maxStock: 300,
        price: 700,
        description: "Capacité maximale : jusqu'à 300 pixels en réserve."
    }
];

function getMaxPixelStockForLevel(level) {
    const idx = Math.min(Math.max(0, Number(level || 0)), STOCK_LEVELS.length - 1);
    return STOCK_LEVELS[idx].maxStock;
}

const REGEN_LEVELS = [
    {
        level: 0,
        pixelsPerMinute: 6,
        intervalMs: 10000,
        price: 0,
        description: "Cadence de départ : 6 pixels par minute (1 pixel toutes les 10 s)."
    },
    {
        level: 1,
        pixelsPerMinute: 8,
        intervalMs: 7500,
        price: 100,
        description: "Passe à 8 pixels par minute (1 pixel toutes les 7,5 s)."
    },
    {
        level: 2,
        pixelsPerMinute: 10,
        intervalMs: 6000,
        price: 200,
        description: "Passe à 10 pixels par minute (1 pixel toutes les 6 s)."
    },
    {
        level: 3,
        pixelsPerMinute: 12,
        intervalMs: 5000,
        price: 350,
        description: "Passe à 12 pixels par minute (1 pixel toutes les 5 s)."
    },
    {
        level: 4,
        pixelsPerMinute: 15,
        intervalMs: 4000,
        price: 550,
        description: "Passe à 15 pixels par minute (1 pixel toutes les 4 s)."
    },
    {
        level: 5,
        pixelsPerMinute: 20,
        intervalMs: 3000,
        price: 800,
        description: "Cadence maximale : 20 pixels par minute (1 pixel toutes les 3 s)."
    }
];

const SOLIDIFY_LEVELS = [
    {
        level: 0,
        maxReinforce: 0,
        price: 0,
        description: "Option verrouillée : pose standard de solidité 1."
    },
    {
        level: 1,
        maxReinforce: 1,
        price: 120,
        description: "Débloque l'option : renforce une case de +1 en payant 1 pixel supplémentaire."
    },
    {
        level: 2,
        maxReinforce: 2,
        price: 250,
        description: "Permet de renforcer une case jusqu'à +2 en payant 2 pixels supplémentaires."
    },
    {
        level: 3,
        maxReinforce: 3,
        price: 450,
        description: "Permet de renforcer une case jusqu'à +3 en payant 3 pixels supplémentaires."
    },
    {
        level: 4,
        maxReinforce: 4,
        price: 700,
        description: "Solidification maximale : renforce jusqu'à +4 en payant 4 pixels supplémentaires."
    }
];

// Catalogue de la boutique
const STORE_PACKS = [
    {
        id: "pack_greys",
        name: "Pack 5 Nuances de Gris",
        description: "Du blanc cassé au gris anthracite pour des ombrages nets.",
        price: 80,
        colors: ["#d9d9d9", "#b3b3b3", "#8c8c8c", "#666666", "#404040"]
    },
    {
        id: "pack_skin",
        name: "Pack Portraits & Tons chair",
        description: "5 nuances naturelles pour dessiner des visages et personnages.",
        price: 90,
        colors: ["#ffe0bd", "#ffcd94", "#eac086", "#c68642", "#5c3818"]
    },
    {
        id: "pack_metal",
        name: "Pack Or & Métaux précieux",
        description: "3 teintes métallisées avec reflet brillant intégré sur chaque pixel.",
        price: 100,
        colors: ["special:gold", "special:silver", "special:bronze"]
    },
    {
        id: "pack_pastel",
        name: "Pack Pastel Doux",
        description: "5 teintes claires : rose poudré, lavande, menthe, pêche et bleu ciel.",
        price: 110,
        colors: ["#ffb5c2", "#cdb4db", "#b8e0d2", "#ffd6a5", "#a2d2ff"]
    },
    {
        id: "pack_earth",
        name: "Pack Forêt & Minéraux",
        description: "5 couleurs organiques : sapin, mousse, sable, ocre cuit et ardoise.",
        price: 120,
        colors: ["#2d4c1e", "#6b8e23", "#d2b48c", "#a0522d", "#36454f"]
    },
    {
        id: "pack_earth_2",
        name: "Pack Forêt & Minéraux II",
        description: "Vert jeune feuille, marron écorce et jaune lanterne.",
        price: null,
        colors: ["#bfd78a", "#583d2c", "#ffe167"]
    },
    {
        id: "pack_ocean",
        name: "Mer et Océan",
        description: "Des bleus profonds, des reflets clairs et une touche d'or pour les scènes marines.",
        price: null,
        colors: ["#0b2545", "#126782", "#2c9cb5", "#83d5e1", "#f3f4e8", "#c9a227"]
    },
    {
        id: "pack_gradient",
        name: "Pack Dégradés Arc-en-ciel",
        description: "3 cases dégradées bicolores pour des effets lumineux.",
        price: 150,
        colors: ["special:sunset", "special:ocean", "special:galaxy"]
    },
    {
        id: "pack_cyber",
        name: "Pack Nocturne & Synthwave",
        description: "5 couleurs contrastées : nuit profonde, magenta, cyan, violet et ambre.",
        price: 160,
        colors: ["#1b003a", "#ff2a85", "#00f5d4", "#7b2cbf", "#f9c80e"]
    },
    {
        id: "pack_neon",
        name: "Pack Néon",
        description: "5 couleurs fluorescentes très vives.",
        price: 180,
        colors: ["#39ff14", "#ff073a", "#00f3ff", "#fe019a", "#fff01f"]
    },
    {
        id: "pack_60s",
        name: "Pack Années 60 (Vintage)",
        description: "5 couleurs rétro : moutarde, avocat, orange brûlé, turquoise et noisette.",
        price: 200,
        colors: ["#e1ad01", "#568203", "#cc5500", "#40e0d0", "#7b3f00"]
    }
];

// l'achat débloque durablement l'outil, chaque case peinte consomme ensuite la réserve normale.
const AREA_PAINT_TOOL = {
    id: "tool_area_paint",
    name: "Pinceau de zone",
    description: "Débloque la sélection et la peinture de zones rectangulaires, elliptiques ou triangulaires.",
    price: 500,
};

const EMBLEM_COLORS = [
    { id: "emblem_coral", name: "Emblème Corail", value: "#ff6b4a", price: 50, description: "Fond corail vif pour le carré d'initiales de ta carte joueur." },
    { id: "emblem_emerald", name: "Emblème Émeraude", value: "#2ecc71", price: 60, description: "Fond vert franc pour afficher tes initiales." },
    { id: "emblem_cobalt", name: "Emblème Cobalt", value: "#1976d2", price: 60, description: "Fond bleu profond pour ta carte joueur." },
    { id: "emblem_amethyst", name: "Emblème Améthyste", value: "#8e44ad", price: 75, description: "Fond violet soutenu pour ton emblème." },
    { id: "emblem_sunset", name: "Emblème Crépuscule", value: "special:sunset", price: 110, description: "Effet bicolore chaud sur l'emblème du profil." },
    { id: "emblem_gold", name: "Emblème Or Royal", value: "special:gold", price: 140, description: "Reflet métallisé doré pour ton emblème." }
];

const TAG_COLORS = [
    { id: "tag_gold", name: "Tag Or", darkHex: "#f5d328", lightHex: "#9a6b00", price: 60, description: "Colore ton [TAG] en or sur ton profil et sur l'accueil." },
    { id: "tag_emerald", name: "Tag Émeraude", darkHex: "#4caf50", lightHex: "#1b5e20", price: 60, description: "Colore ton [TAG] en vert franc." },
    { id: "tag_cyan", name: "Tag Cyan", darkHex: "#4dd0e1", lightHex: "#006064", price: 75, description: "Colore ton [TAG] en bleu glacier." },
    { id: "tag_crimson", name: "Tag Rubis", darkHex: "#ff5252", lightHex: "#b71c1c", price: 75, description: "Colore ton [TAG] en rouge vif." },
    { id: "tag_violet", name: "Tag Violet", darkHex: "#b388ff", lightHex: "#4a148c", price: 90, description: "Colore ton [TAG] en violet électrique." }
];

const NAME_COLORS = [
    { id: "name_coral", name: "Pseudo Corail", darkHex: "#ff6b4a", lightHex: "#c93b1b", price: 80, description: "Affiche ton pseudo en corail sur ton profil et sur l'accueil." },
    { id: "name_ice", name: "Pseudo Glace", darkHex: "#80deea", lightHex: "#006978", price: 90, description: "Affiche ton pseudo en bleu givré." },
    { id: "name_mint", name: "Pseudo Menthe", darkHex: "#69f0ae", lightHex: "#1b5e20", price: 90, description: "Affiche ton pseudo en vert menthe." },
    { id: "name_rose", name: "Pseudo Rose", darkHex: "#ff80ab", lightHex: "#880e4f", price: 100, description: "Affiche ton pseudo en rose vif." },
    { id: "name_gold", name: "Pseudo Or", darkHex: "#f5d328", lightHex: "#8d6200", price: 130, description: "Affiche ton pseudo en lettres dorées." }
];

const CUSTOM_CURSORS = [
    {
        id: "cursor_67",
        name: "Curseur 67",
        price: 67,
        description: "Un 67 doré et turquoise en pixel art, avec une pointe ivoire pour viser la case.",
        hotspot: [2, 2],
        asset: "/public/assets/curseurs/67.svg"
    },
    {
        id: "cursor_frost_shard",
        name: "Éclat de givre",
        price: 120,
        description: "Une pointe de cristal bleu taillée dans la glace.",
        hotspot: [2, 2],
        asset: "/public/assets/curseurs/hiver-eclat-de-givre.svg"
    },
    {
        id: "cursor_polar_flake",
        name: "Flocon polaire",
        price: 120,
        description: "Un viseur de neige à six branches, centré sur un grain de glace.",
        hotspot: [12, 12],
        asset: "/public/assets/curseurs/hiver-flocon-polaire.svg"
    },
    {
        id: "cursor_charm_leaf",
        name: "Feuille de charme",
        price: 120,
        description: "Une feuille dentelée dont la nervure dorée rejoint la pointe.",
        hotspot: [2, 2],
        asset: "/public/assets/curseurs/foret-feuille-de-charme.svg"
    },
    {
        id: "cursor_amber_firefly",
        name: "Luciole ambrée",
        price: 120,
        description: "Les ailes sont ouvertes et le bout lumineux de l’abdomen désigne la case.",
        hotspot: [2, 19],
        asset: "/public/assets/curseurs/foret-luciole.svg"
    },
    {
        id: "cursor_foam_saber",
        name: "Sabre d’écume",
        price: 120,
        description: "Un sabre recourbé à garde de laiton, pointé vers la case visée.",
        hotspot: [21, 2],
        asset: "/public/assets/curseurs/traversee-sabre-decume.svg"
    },
    {
        id: "cursor_compass_rose",
        name: "Rose des vents",
        price: 120,
        description: "Un viseur de navigation en laiton, au centre d’une boussole marine.",
        hotspot: [12, 12],
        asset: "/public/assets/curseurs/traversee-rose-des-vents.svg"
    },
    {
        id: "cursor_target",
        name: "Curseur Viseur Tactique",
        price: 80,
        description: "Réticule carré corail et ivoire utilisé au survol de la fresque.",
        hotspot: [12, 12],
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#151c24" d="M10 1h4v6h-4zM10 17h4v6h-4zM1 10h6v4H1zM17 10h6v4h-6z"/><path fill="#ff6b4a" d="M11 2h2v4h-2zM11 18h2v4h-2zM2 11h4v2H2zM18 11h4v2h-4z"/><rect x="10" y="10" width="4" height="4" fill="#fff3d6"/></svg>'
    },
    {
        id: "cursor_brush",
        name: "Curseur Pinceau Pixel",
        price: 90,
        description: "Pinceau dessiné en pixel art pour peindre sur la grille.",
        hotspot: [3, 21],
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#151c24" d="M16 2h6v6l-8 8h-4v-4z"/><path fill="#f5d328" d="M17 3h4v4l-7 7h-2v-2z"/><path fill="#ff6b4a" d="M5 15h5v4H6v3H2v-4h3z"/></svg>'
    },
    {
        id: "cursor_sword",
        name: "Curseur Lame Pixel",
        price: 110,
        description: "Épée en pixel art pour partir à la conquête des cases adverses.",
        hotspot: [3, 3],
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#151c24" d="M2 2h6l10 10 2-2 2 2-3 3 3 3-3 3-3-3-3 3-2-2 2-2L2 8z"/><path fill="#fff3d6" d="M3 3h4l10 10-2 2L5 5V3z"/><path fill="#f5d328" d="M14 16l2-2 5 5-2 2z"/></svg>'
    },
    {
        id: "cursor_crown",
        name: "Curseur Viseur Royal",
        price: 140,
        description: "Viseur carré doré bordé d'ardoise pour viser chaque case.",
        hotspot: [12, 12],
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#151c24" d="M4 4h6v3H7v3H4zM14 4h6v6h-3V7h-3zM4 14h3v3h3v3H4zM17 14h3v6h-6v-3h3z"/><path fill="#f5d328" d="M5 5h4v1H6v3H5zM15 5h4v4h-1V6h-3zM5 15h1v3h3v1H5zM18 15h1v4h-4v-1h3z"/><rect x="10" y="10" width="4" height="4" fill="#ff6b4a"/></svg>'
    }
];

const CLICK_SOUNDS = [
    {
        id: "sound_laser",
        name: "Son Tir Laser",
        description: "Un bruitage laser à chaque pixel posé.",
        price: 150,
        file: "public/assets/laserShoot.wav"
    },
    {
        id: "sound_coin",
        name: "Son Pièce Rétro",
        description: "Le tintement d'une pièce.",
        price: 150,
        file: "public/assets/pickupCoin.wav"
    },
    {
        id: "sound_powerup",
        name: "Son Power-Up",
        description: "Une montée sonore assez énergique quand tu poses un pixel.",
        price: 200,
        file: "public/assets/powerUp.wav"
    },
    {
        id: "sound_synth",
        name: "Son Synthé",
        description: "Une note de synthé",
        price: 200,
        file: "public/assets/synth.wav"
    }
];

const PURCHASABLE_QUOTES = [
    { id: "quote_pixel", name: "Citation Végèce", text: "Si vis pacem, para bellum. (Si tu veux la paix, prépare la guerre)", author: "Végèce", price: 50 },
    { id: "quote_guard", name: "Citation Jules César", text: "Veni, vidi, vici. (Je suis venu, j'ai vu, j'ai vaincu)", author: "Jules César", price: 60 },
    { id: "quote_night", name: "Citation Brennus", text: "Vae victis. (Malheur aux vaincus)", author: "Brennus", price: 60 },
    { id: "quote_solid", name: "Citation Platon", text: "Seuls les morts ont vu la fin de la guerre.", author: "Platon", price: 70 },
    { id: "quote_clan", name: "Citation Benjamin Bayart", text: "L'imprimerie a permis au peuple de lire, Internet va lui permettre d'écrire.", author: "Benjamin Bayart", price: 80 },
    { id: "quote_conquest", name: "Citation Tim Berners-Lee", text: "This is for everyone. (Le Web est pour tout le monde)", author: "Tim Berners-Lee", price: 70 },
    { id: "quote_404", name: "Citation Erreur 404", text: "Erreur 404 : pitié introuvable sur cette fresque.", author: "Protocole HTTP", price: 50 },
    { id: "quote_localhost", name: "Citation Localhost", text: "On n'est jamais aussi bien qu'en 127.0.0.1.", author: "Culture Web", price: 60 },
    { id: "quote_ctrlz", name: "Citation Sans retour", text: "Pas de Ctrl+Z dans la guerre des pixels.", author: "Raccourci universel", price: 70 },
    { id: "quote_allbase", name: "Citation Zero Wing", text: "All your pixels are belong to us.", author: "Mème d'Internet", price: 80 },
    { id: "quote_rplace", name: "Citation Pixel War", text: "Un seul pixel ne fait rien, un million écrit l'histoire d'Internet.", author: "Esprit r/place", price: 90 },
    { id: "quote_rick", name: "Citation Rickroll", text: "Never gonna give my pixels up, never gonna let this canvas down.", author: "Internet, 1987", price: 100 }
];

// Définition visuelle des effets spéciaux
const SPECIAL_STYLES = {
    "special:gold": {
        label: "Or",
        stops: ["#fff3a1", "#f5d328", "#b8860b"],
        css: "linear-gradient(135deg, #fff3a1 0%, #f5d328 50%, #b8860b 100%)"
    },
    "special:silver": {
        label: "Argent",
        stops: ["#ffffff", "#c0c0c0", "#7a7a7a"],
        css: "linear-gradient(135deg, #ffffff 0%, #c0c0c0 50%, #7a7a7a 100%)"
    },
    "special:bronze": {
        label: "Bronze",
        stops: ["#f0b27a", "#cd7f32", "#6e3b0e"],
        css: "linear-gradient(135deg, #f0b27a 0%, #cd7f32 50%, #6e3b0e 100%)"
    },
    "special:sunset": {
        label: "Dégradé coucher de soleil",
        stops: ["#ff512f", "#f09819"],
        css: "linear-gradient(135deg, #ff512f 0%, #f09819 100%)"
    },
    "special:ocean": {
        label: "Dégradé océan",
        stops: ["#00c6ff", "#0072ff"],
        css: "linear-gradient(135deg, #00c6ff 0%, #0072ff 100%)"
    },
    "special:galaxy": {
        label: "Dégradé galaxie",
        stops: ["#da22ff", "#9733ee"],
        css: "linear-gradient(135deg, #da22ff 0%, #9733ee 100%)"
    }
};

const ACHIEVEMENT_TITLES = [
    {
        id: "title_artisan",
        label: "Artisan",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Grand Bâtisseur (Or)."
    },
    {
        id: "title_architect",
        label: "Architecte",
        className: "grade-trophy-gold",
        description: "Titre spécial débloqué via le trophée Grand Bâtisseur (Diamant)."
    },
    {
        id: "title_strategist",
        label: "Stratège",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Maître du Territoire (Or)."
    },
    {
        id: "title_sovereign",
        label: "Souverain",
        className: "grade-trophy-gold",
        description: "Titre spécial débloqué via le trophée Maître du Territoire (Diamant)."
    },
    {
        id: "title_aesthete",
        label: "Esthète",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Collectionneur d'Atelier (Or)."
    },
    {
        id: "title_engineer",
        label: "Ingénieur",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Ingénieur du Pixel (Or)."
    },
    {
        id: "title_virtuoso",
        label: "Virtuose",
        className: "grade-trophy-gold",
        description: "Titre spécial débloqué via le trophée Ingénieur du Pixel (Diamant)."
    },
    {
        id: "title_pioneer",
        label: "Pionnier",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Explorateur d'Évènements (Or)."
    },
    {
        id: "title_bastion",
        label: "Bastion",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Rempart de Pixel."
    },
    {
        id: "title_founder",
        label: "Fondateur",
        className: "grade-trophy-gold",
        description: "Titre spécial débloqué via le trophée Fondateur de Bannière."
    },
    {
        id: "title_corsair",
        label: "Corsaire",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Chasseur de Largage."
    },
    {
        id: "title_colorist",
        label: "Coloriste",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Palette Complète."
    },
    {
        id: "title_quartermaster",
        label: "Intendant",
        className: "grade-trophy",
        description: "Titre spécial débloqué via le trophée Réserve Blindée (Or)."
    },
    {
        id: "title_treasurer",
        label: "Trésorier",
        className: "grade-trophy-gold",
        description: "Titre spécial débloqué via le trophée Réserve Blindée (Diamant)."
    }
];

const ACHIEVEMENTS_CATALOG = [
    {
        id: "unique_arcade",
        name: "Hors de la fresque",
        category: "fresque",
        kind: "single",
        mystery: true,
        metric: "arcadeDiscovered",
        unit: "découverte",
        description: "Trouver la borne d’arcade cachée de Fight & Draw.",
        tiers: [
            { id: "unique_arcade", rankLabel: "Unique", target: 1, coins: 10, titleId: null }
        ]
    },
    {
        id: "builder",
        name: "Grand Bâtisseur",
        category: "fresque",
        kind: "evolving",
        metric: "pixelsPlacedTotal",
        unit: "pixels posés",
        description: "Pose des pixels sur les fresques pour gravir les quatre paliers.",
        tiers: [
            { id: "builder_t1", rankLabel: "Bronze", target: 25, coins: 30, titleId: null },
            { id: "builder_t2", rankLabel: "Argent", target: 200, coins: 75, titleId: null },
            { id: "builder_t3", rankLabel: "Or", target: 1000, coins: 180, titleId: "title_artisan" },
            { id: "builder_t4", rankLabel: "Diamant", target: 3000, coins: 400, titleId: "title_architect" }
        ]
    },
    {
        id: "territory",
        name: "Maître du Territoire",
        category: "fresque",
        kind: "evolving",
        metric: "ownedMainPixels",
        unit: "cases actives",
        description: "Maintiens plusieurs cases simultanément sous ton nom sur la fresque principale.",
        tiers: [
            { id: "territory_t1", rankLabel: "Bronze", target: 10, coins: 30, titleId: null },
            { id: "territory_t2", rankLabel: "Argent", target: 50, coins: 80, titleId: null },
            { id: "territory_t3", rankLabel: "Or", target: 150, coins: 180, titleId: "title_strategist" },
            { id: "territory_t4", rankLabel: "Diamant", target: 400, coins: 350, titleId: "title_sovereign" }
        ]
    },
    {
        id: "shop_collector",
        name: "Collectionneur d'Atelier",
        category: "boutique",
        kind: "evolving",
        metric: "purchasesCount",
        unit: "achats",
        description: "Débloque des packs de couleurs, cosmétiques, curseurs et citations dans la boutique.",
        tiers: [
            { id: "shop_collector_t1", rankLabel: "Bronze", target: 1, coins: 25, titleId: null },
            { id: "shop_collector_t2", rankLabel: "Argent", target: 4, coins: 60, titleId: null },
            { id: "shop_collector_t3", rankLabel: "Or", target: 8, coins: 140, titleId: "title_aesthete" },
            { id: "shop_collector_t4", rankLabel: "Diamant", target: 14, coins: 300, titleId: null }
        ]
    },
    {
        id: "stock_capacity",
        name: "Réserve Blindée",
        category: "boutique",
        kind: "evolving",
        metric: "stockLevel",
        unit: "niveaux de réserve",
        description: "Agrandis la capacité de ta réserve de pixels en boutique (de 50 px jusqu'à 300 px).",
        tiers: [
            { id: "stock_capacity_t1", rankLabel: "Bronze", target: 1, coins: 25, titleId: null },
            { id: "stock_capacity_t2", rankLabel: "Argent", target: 2, coins: 60, titleId: null },
            { id: "stock_capacity_t3", rankLabel: "Or", target: 3, coins: 140, titleId: "title_quartermaster" },
            { id: "stock_capacity_t4", rankLabel: "Diamant", target: 5, coins: 300, titleId: "title_treasurer" }
        ]
    },
    {
        id: "upgrades",
        name: "Ingénieur du Pixel",
        category: "boutique",
        kind: "evolving",
        metric: "upgradesTotal",
        unit: "niveaux d'évolution",
        description: "Améliore ta cadence, ta capacité de réserve et ta solidification en boutique.",
        tiers: [
            { id: "upgrades_t1", rankLabel: "Bronze", target: 1, coins: 30, titleId: null },
            { id: "upgrades_t2", rankLabel: "Argent", target: 4, coins: 80, titleId: null },
            { id: "upgrades_t3", rankLabel: "Or", target: 8, coins: 160, titleId: "title_engineer" },
            { id: "upgrades_t4", rankLabel: "Diamant", target: 14, coins: 350, titleId: "title_virtuoso" }
        ]
    },
    {
        id: "event_explorer",
        name: "Explorateur d'Évènements",
        category: "evenements",
        kind: "evolving",
        metric: "eventPixelsOwned",
        unit: "cases en évènement",
        description: "Participe aux fresques évènementielles (La Clairière, Traversée aventureuse).",
        tiers: [
            { id: "event_explorer_t1", rankLabel: "Bronze", target: 5, coins: 30, titleId: null },
            { id: "event_explorer_t2", rankLabel: "Argent", target: 25, coins: 75, titleId: null },
            { id: "event_explorer_t3", rankLabel: "Or", target: 75, coins: 160, titleId: "title_pioneer" },
            { id: "event_explorer_t4", rankLabel: "Diamant", target: 200, coins: 300, titleId: null }
        ]
    },
    {
        id: "unique_first_pixel",
        name: "Premier Coup de Pinceau",
        category: "fresque",
        kind: "single",
        metric: "pixelsPlacedTotal",
        unit: "pixel posé",
        description: "Pose ton tout premier pixel sur une fresque de Fight & Draw.",
        tiers: [
            { id: "unique_first_pixel", rankLabel: "Unique", target: 1, coins: 20, titleId: null }
        ]
    },
    {
        id: "unique_solidify",
        name: "Rempart de Pixel",
        category: "fresque",
        kind: "single",
        metric: "solidifiedOwned",
        unit: "case solidifiée",
        description: "Renforce au moins un pixel actif avec l'option de solidification.",
        tiers: [
            { id: "unique_solidify", rankLabel: "Unique", target: 1, coins: 50, titleId: "title_bastion" }
        ]
    },
    {
        id: "unique_join_clan",
        name: "Esprit de Clan",
        category: "communaute",
        kind: "single",
        metric: "hasClan",
        unit: "clan",
        description: "Rejoins un clan ou fonde le tien depuis la page Clans.",
        tiers: [
            { id: "unique_join_clan", rankLabel: "Unique", target: 1, coins: 40, titleId: null }
        ]
    },
    {
        id: "unique_found_clan",
        name: "Fondateur de Bannière",
        category: "communaute",
        kind: "single",
        metric: "isClanLeader",
        unit: "clan dirigé",
        description: "Prends la tête d'un clan pour fédérer d'autres bâtisseurs.",
        tiers: [
            { id: "unique_found_clan", rankLabel: "Unique", target: 1, coins: 150, titleId: "title_founder" }
        ]
    },
    {
        id: "unique_clan_chat",
        name: "Stratégie de Groupe",
        category: "communaute",
        kind: "single",
        metric: "clanMessagesCount",
        unit: "messages de clan",
        description: "Envoie au moins 5 messages dans la messagerie de ton clan.",
        tiers: [
            { id: "unique_clan_chat", rankLabel: "Unique", target: 5, coins: 40, titleId: null }
        ]
    },
    {
        id: "unique_bomb_hunter",
        name: "Chasseur de Largage",
        category: "evenements",
        kind: "single",
        metric: "bombsClaimed",
        unit: "bombe récupérée",
        description: "Récupère une bombe bonus de pixels pendant Traversée aventureuse.",
        tiers: [
            { id: "unique_bomb_hunter", rankLabel: "Unique", target: 1, coins: 60, titleId: "title_corsair" }
        ]
    },
    {
        id: "unique_packs_3",
        name: "Palette Complète",
        category: "boutique",
        kind: "single",
        metric: "packsCount",
        unit: "packs fresque",
        description: "Débloque au moins 3 packs de couleurs pour la fresque dans la boutique.",
        tiers: [
            { id: "unique_packs_3", rankLabel: "Unique", target: 3, coins: 100, titleId: "title_colorist" }
        ]
    }
];

function getAllAchievementTiers() {
    const entries = [];
    ACHIEVEMENTS_CATALOG.forEach((achievement) => {
        achievement.tiers.forEach((tier, tierIndex) => {
            entries.push({ achievement, tier, tierIndex });
        });
    });
    return entries;
}

function getCursorCssValue(cursorId) {
    const item = CUSTOM_CURSORS.find((c) => c.id === cursorId);
    if (!item) return "";
    if (item.asset) return `url("${item.asset}") ${item.hotspot[0]} ${item.hotspot[1]}, crosshair`;
    const encoded = encodeURIComponent(item.svg);
    return `url("data:image/svg+xml,${encoded}") ${item.hotspot[0]} ${item.hotspot[1]}, crosshair`;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        BASE_COLORS,
        MAX_PIXEL_STOCK,
        REWARD_PIXELS_STEP,
        REWARD_COINS_AMOUNT,
        CLAN_CREATION_COST,
        REGEN_LEVELS,
        SOLIDIFY_LEVELS,
        STOCK_LEVELS,
        getMaxPixelStockForLevel,
        STORE_PACKS,
        AREA_PAINT_TOOL,
        EMBLEM_COLORS,
        TAG_COLORS,
        NAME_COLORS,
        CUSTOM_CURSORS,
        CLICK_SOUNDS,
        PURCHASABLE_QUOTES,
        SPECIAL_STYLES,
        ACHIEVEMENT_TITLES,
        ACHIEVEMENTS_CATALOG,
        getAllAchievementTiers,
        getCursorCssValue
    };
}
