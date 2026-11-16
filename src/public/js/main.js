// Réglages temporaires pour essayer l'interface avant de créer le serveur.
const boardSize = 16;
const colors = [
    "#ffffff", "#222222", "#e51400", "#ff8c00",
    "#f5d328", "#37a852", "#1976d2", "#7138a8",
    "#ff7ab6", "#8d5a3b", "#56c6c6", "#91c94d"
];

const board = document.querySelector("#pixel-board");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const message = document.querySelector("#selection-message");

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

// La pose ne change que la page. Le serveur viendra plus tard.
placeButton.addEventListener("click", () => {
    if (!selectedPixel) return;

    selectedPixel.style.backgroundColor = selectedColor;
    selectedPixel.classList.remove("is-selected");
    selectedPixel.setAttribute("aria-pressed", "false");
    selectedPixel = null;
    placeButton.disabled = true;
    message.textContent = "Pixel posé (aperçu local).";
});
