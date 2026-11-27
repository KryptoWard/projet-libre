const navToggle = document.querySelector(".nav-toggle");
const topbarMenus = document.querySelector("#topbar-menus");

if (navToggle && topbarMenus) {
    navToggle.addEventListener("click", () => {
        const isOpen = topbarMenus.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });
}

const currentFile = window.location.pathname.split("/").pop() || "index.html";
document.querySelectorAll(".site-topbar nav a").forEach((link) => {
    const href = link.getAttribute("href");
    if (href === currentFile) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
    }
});

const lienCompte = document.querySelector(".user-nav .nav-cta");
if (lienCompte) {
    fetch("/api/auth/me")
        .then((reponse) => reponse.ok ? reponse.json() : null)
        .then((resultat) => {
            const pseudo = resultat?.user?.username;
            if (!pseudo) return;

            lienCompte.textContent = pseudo;
            lienCompte.href = "parametres.html";
            lienCompte.setAttribute("aria-label", `Compte de ${pseudo}`);
        })
        .catch(() => {});
}

// Réglages temporaires pour essayer l'interface avant de créer le serveur.
const boardSize = 16;
const colors = [
    "#ffffff", "#888888", "#222222", "#ff6b6b", "#e51400", "#DC143C", "#ffb347", "#ff8c00",
    "#cc5500", "#fff380", "#f5d328", "#c29b0c", "#91c94d", "#4caf50", "#4d6c27", "#80deea",
    "#56c6c6", "#00838f", "#64b5f6", "#1976d2", "#0d47a1", "#6610f2", "#7138a8", "#4a148c",
    "#ff7ab6", "#e91e63", "#880e4f", "#8d5a3b", "#4e342e"
];

const board = document.querySelector("#pixel-board");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const message = document.querySelector("#selection-message");

if (board && palette && placeButton && message) {
    let selectedPixel = null;
    let selectedColor = colors[0];

    // Crée les petits carrés de la grille.
    for (let i = 0; i < boardSize * boardSize; i++) {
        const cell = document.createElement("li");
        const pixel = document.createElement("button");
        pixel.className = "pixel";
        pixel.type = "button";
        pixel.setAttribute("aria-label", "Case " + (i + 1));
        pixel.setAttribute("aria-pressed", "false");

        pixel.addEventListener("click", () => {
            if (selectedPixel) {
                selectedPixel.classList.remove("is-selected");
                selectedPixel.setAttribute("aria-pressed", "false");
            }
            selectedPixel = pixel;
            selectedPixel.classList.add("is-selected");
            selectedPixel.setAttribute("aria-pressed", "true");
            placeButton.disabled = false;
            message.textContent = "Case sélectionnée. Choisis une couleur.";
        });

        cell.append(pixel);
        board.append(cell);
    }

    // Crée un bouton par couleur et garde en mémoire la couleur choisie.
    colors.forEach((color, index) => {
        const choice = document.createElement("button");
        choice.className = "color-choice";
        choice.type = "button";
        choice.style.backgroundColor = color;
        choice.setAttribute("aria-label", "Couleur " + (index + 1));

        if (index === 0) choice.classList.add("is-selected");

        choice.addEventListener("click", () => {
            const previousChoice = document.querySelector(".color-choice.is-selected");
            if (previousChoice) previousChoice.classList.remove("is-selected");
            choice.classList.add("is-selected");
            selectedColor = color;
        });

        palette.append(choice);
    });

    // La pose reste locale et n'est pas encore envoyée au serveur.
    placeButton.addEventListener("click", () => {
        if (!selectedPixel) return;

        selectedPixel.style.backgroundColor = selectedColor;
        selectedPixel.classList.remove("is-selected");
        selectedPixel.setAttribute("aria-pressed", "false");
        selectedPixel = null;
        placeButton.disabled = true;
        message.textContent = "Pixel posé (aperçu local).";
    });
}
