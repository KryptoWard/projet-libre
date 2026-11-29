try {
    const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
    if (savedPrefs && savedPrefs.theme === "light") {
        document.documentElement.dataset.theme = "light";
    }
} catch (_error) {}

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

const authReady = fetch("/api/auth/me", { credentials: "same-origin" })
    .then((reponse) => reponse.ok ? reponse.json() : null)
    .then((resultat) => resultat?.user || null)
    .catch(() => null);

window.fdAuthReady = authReady;

const lienCompte = document.querySelector(".user-nav .nav-cta");
if (lienCompte) {
    authReady.then((user) => {
        const pseudo = user?.username;
        if (!pseudo) return;

        lienCompte.textContent = pseudo;
        lienCompte.href = "parametres.html";
        lienCompte.setAttribute("aria-label", `Compte de ${pseudo}`);
    });
}

// Réglages temporaires pour essayer l'interface avant de créer le serveur
const boardSize = 100;
// Récupère les packs débloqués (temporairement en localStorage avant liaison BDD)
const unlockedPacks = JSON.parse(localStorage.getItem("fd_unlocked_packs") || "[]");
const colors = typeof BASE_COLORS !== "undefined" ? [...BASE_COLORS] : ["#ffffff", "#222222"];

if (typeof STORE_PACKS !== "undefined") {
    STORE_PACKS.forEach((pack) => {
        if (unlockedPacks.includes(pack.id)) {
            colors.push(...pack.colors);
        }
    });
}

const canvas = document.querySelector("#pixel-board");
const ctx = canvas?.getContext("2d");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const message = document.querySelector("#selection-message");
const controlsPanel = document.querySelector(".controls");
const canvasWrapper = document.querySelector(".canvas-wrapper");
const authLockNotice = document.querySelector("#auth-lock-notice");

if (canvas && ctx && palette && placeButton && message) {
    const cellSize = 6;
    canvas.width = boardSize * cellSize;
    canvas.height = boardSize * cellSize;

    const grid = Array.from({ length: boardSize }, () => Array(boardSize).fill("#ffffff"));
    let selectedCoords = null;
    let selectedColor = colors[0];
    let utilisateurConnecte = null;

    // Fonction qui remplit une case (couleur unie OU dégradé métallisé)
    function fillPixelCell(x, y, colorValue) {
        const px = x * cellSize;
        const py = y * cellSize;

        if (colorValue.startsWith("special:") && SPECIAL_STYLES[colorValue]) {
            const stops = SPECIAL_STYLES[colorValue].stops;
            const gradient = ctx.createLinearGradient(px, py, px + cellSize, py + cellSize);
            stops.forEach((stopColor, i) => {
                gradient.addColorStop(i / (stops.length - 1), stopColor);
            });
            ctx.fillStyle = gradient;
        } else {
            ctx.fillStyle = colorValue;
        }

        ctx.fillRect(px, py, cellSize, cellSize);
    }

    function drawBoard() {
        for (let y = 0; y < boardSize; y++) {
            for (let x = 0; x < boardSize; x++) {
                fillPixelCell(x, y, grid[y][x]);
            }
        }

        const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
        if (savedPrefs.grid !== false) {
            ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            for (let i = 0; i <= boardSize; i++) {
                const pos = i * cellSize;
                ctx.moveTo(pos, 0);
                ctx.lineTo(pos, canvas.height);
                ctx.moveTo(0, pos);
                ctx.lineTo(canvas.width, pos);
            }
            ctx.stroke();
        }

        if (selectedCoords) {
            ctx.strokeStyle = "#111111";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(
                selectedCoords.x * cellSize + 0.5,
                selectedCoords.y * cellSize + 0.5,
                cellSize - 1,
                cellSize - 1
            );
        }
    }

    function mettreAJourEtatConnexion(estConnecte) {
        if (controlsPanel) controlsPanel.classList.toggle("is-locked", !estConnecte);
        if (canvasWrapper) canvasWrapper.classList.toggle("is-locked", !estConnecte);
        if (authLockNotice) authLockNotice.hidden = estConnecte;

        palette.querySelectorAll(".color-choice").forEach((choice) => {
            choice.disabled = !estConnecte;
        });

        if (!estConnecte) {
            selectedCoords = null;
            placeButton.disabled = true;
            placeButton.textContent = "Connexion requise";
            message.textContent = "Connecte-toi pour sélectionner une case et poser un pixel.";
            drawBoard();
        } else {
            placeButton.textContent = "Poser le pixel";
            placeButton.disabled = !selectedCoords;
            message.textContent = "Sélectionne une case dans la fresque.";
        }
    }

    drawBoard();

    canvas.addEventListener("click", (event) => {
        if (!utilisateurConnecte) return;

        const rect = canvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardSize);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardSize);

        if (x >= 0 && x < boardSize && y >= 0 && y < boardSize) {
            selectedCoords = { x, y };
            placeButton.disabled = false;
            message.textContent = `Case (${x}, ${y}) sélectionnée. Choisis une couleur.`;
            drawBoard();
        }
    });

    // Création des boutons de la palette (gère aussi les dégradés CSS)
    colors.forEach((color, index) => {
        const choice = document.createElement("button");
        choice.className = "color-choice";
        choice.type = "button";

        if (color.startsWith("special:") && SPECIAL_STYLES[color]) {
            choice.style.background = SPECIAL_STYLES[color].css;
            choice.title = SPECIAL_STYLES[color].label;
            choice.setAttribute("aria-label", SPECIAL_STYLES[color].label);
        } else {
            choice.style.backgroundColor = color;
            choice.setAttribute("aria-label", "Couleur " + (index + 1));
        }

        if (index === 0) choice.classList.add("is-selected");

        choice.addEventListener("click", () => {
            if (!utilisateurConnecte) return;

            const previousChoice = document.querySelector(".color-choice.is-selected");
            if (previousChoice) previousChoice.classList.remove("is-selected");
            choice.classList.add("is-selected");
            selectedColor = color;
        });

        palette.append(choice);
    });

    mettreAJourEtatConnexion(false);

    authReady.then((user) => {
        utilisateurConnecte = user;
        mettreAJourEtatConnexion(Boolean(user));
    });

    placeButton.addEventListener("click", () => {
        if (!utilisateurConnecte || !selectedCoords) return;

        grid[selectedCoords.y][selectedCoords.x] = selectedColor;
        selectedCoords = null;
        placeButton.disabled = true;
        message.textContent = "Pixel posé (aperçu local).";
        drawBoard();
    });
}