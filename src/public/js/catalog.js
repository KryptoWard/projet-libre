// Couleurs de base (gratuites pour tout le monde)
const BASE_COLORS = [
    "#ffffff", "#222222", "#ff6b6b", "#e51400", "#DC143C", "#ffb347", "#ff8c00",
    "#cc5500", "#fff380", "#f5d328", "#c29b0c", "#91c94d", "#4caf50", "#4d6c27", "#80deea",
    "#56c6c6", "#00838f", "#64b5f6", "#1976d2", "#0d47a1", "#6610f2", "#7138a8", "#4a148c",
    "#ff7ab6", "#e91e63", "#880e4f", "#8d5a3b", "#4e342e"
];

// Catalogue de la boutique
const STORE_PACKS = [
    {
        id: "pack_metal",
        name: "Pack Or & Métaux précieux",
        description: "3 teintes métallisées avec reflet brillant intégré sur chaque pixel.",
        price: 100,
        colors: ["special:gold", "special:silver", "special:bronze"]
    },
    {
        id: "pack_gradient",
        name: "Pack Dégradés Arc-en-ciel",
        description: "3 cases dégradées bicolores pour des effets lumineux.",
        price: 150,
        colors: ["special:sunset", "special:ocean", "special:galaxy"]
    },
    {
        id: "pack_neon",
        name: "Pack Néon",
        description: "5 couleurs fluorescentes ultra-vives.",
        price: 200,
        colors: ["#39ff14", "#ff073a", "#00f3ff", "#fe019a", "#fff01f"]
    },
    {
        id: "pack_greys",
        name: "Pack 5 Nuances de Gris",
        description: "Du blanc cassé au gris anthracite pour des ombrages parfaits.",
        price: 100,
        colors: ["#d9d9d9", "#b3b3b3", "#8c8c8c", "#666666", "#404040"]
    },
    {
        id: "pack_60s",
        name: "Pack Années 60 (Vintage)",
        description: "5 couleurs emblématiques : Jaune moutarde, Vert avocat, Orange brûlé, Turquoise rétro et Brun noisette.",
        price: 300,
        colors: ["#e1ad01", "#568203", "#cc5500", "#40e0d0", "#7b3f00"]
    }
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
