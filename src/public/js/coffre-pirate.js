// <coffre-pirate variante="maree"></coffre-pirate>
// La largeur se règle en CSS sur l’élément. Chaque instance a son propre état.
(() => {
    if (customElements.get("coffre-pirate")) return;

    const variantes = {
        maree: {
            nom: "Marée d’azur", bois: ["#173349", "#225671", "#347d94", "#64bbbe"],
            blason: "M42 48h2v3h3v2h-3v4h2v-2h2v3h-2v1h-6v-1h-2v-3h2v2h2v-4h-3v-2h3z"
        },
        braise: {
            nom: "Braise du corsaire", bois: ["#492332", "#823c42", "#ac5350", "#ea8a6a"],
            blason: "M42 48h2v2h2v2h2v2h-2v2h-2v3h-2v-3h-2v-2h-2v-2h2v-2h2z"
        },
        lagon: {
            nom: "Perle du lagon", bois: ["#153c3d", "#226057", "#388069", "#81bb8a"],
            blason: "M41 49h4v1h2v2h2v3h-2v1h-2v2h-4v-2h-2v-1h-2v-3h2v-2h2z M40 52v2h1v-2z M43 51v4h1v-4z M46 52v2h1v-2z"
        },
        abysses: {
            nom: "Kraken des abysses", bois: ["#312641", "#563b69", "#79568c", "#bc87bf"],
            blason: "M41 49h4v1h2v4h-1v2h1v-1h2v3h-4v-3h-1v4h-2v-4h-1v3h-4v-3h2v1h1v-2h-1v-4h2z M41 52v1h1v-1z M44 52v1h1v-1z"
        }
    };

    const style = `
        :host { display:inline-block; width:100px; max-width:100%; vertical-align:middle }
        button { position:relative; display:block; width:100%; aspect-ratio:84/64; padding:0;
            border:0; background:none; color:inherit; cursor:pointer; touch-action:manipulation }
        button:focus-visible { outline:2px dashed #ffdc91; outline-offset:2px }
        svg { display:block; width:100%; height:100%; overflow:visible; pointer-events:none }
        .metal { fill:#c28a4b } .or { fill:#f0c674 } .reflet { fill:#ffe3a0 }
        .bois { fill:var(--bois) } .nuit { fill:var(--nuit) }
        .planche { fill:var(--planche) } .fil { fill:var(--fil) }
        .interieur, .couvercle { transform-origin:44px 36px }
        .interieur { transform:scaleY(0) }
        [aria-pressed=true] .interieur { transform:scaleY(1) }
        [aria-pressed=true] .couvercle { opacity:0 }
        .jet { opacity:0 }
        @media (prefers-reduced-motion:no-preference) {
            [aria-pressed=true] .couvercle { animation:soulever .27s ease-in both }
            [aria-pressed=true] .interieur { animation:basculer .32s .23s ease-out both }
            [aria-pressed=true] .jet { animation:jaillir var(--duree) var(--delai) linear both }
            [aria-pressed=true] .rotation { transform-origin:0 0; animation:tourner .29s var(--delai) linear 4 alternate }
            @keyframes soulever {
                0% { opacity:1; transform:none } 94% { opacity:1 }
                100% { opacity:0; transform:scaleY(.06) }
            }
            @keyframes basculer {
                0% { transform:scaleY(0) } 78% { transform:scaleY(1.08) } 100% { transform:scaleY(1) }
            }
            @keyframes jaillir {
                0% { opacity:0; transform:translate(0,0) }
                5% { opacity:1 }
                26% { transform:translate(var(--x1),var(--y1)) }
                48% { transform:translate(var(--x2),var(--sommet)) }
                70% { opacity:1; transform:translate(var(--x3),var(--y1)) }
                95% { opacity:.9 }
                100% { opacity:0; transform:translate(var(--fin),17px) }
            }
            @keyframes tourner { 0%,100% { transform:scaleX(1) } 50% { transform:scaleX(.24) } }
        }
    `;

    // Origine, déplacement horizontal, hauteur, retard et durée de chaque pièce.
    const trajectoires = [
        [38,-27,29,.38,.73], [44,25,33,.45,.81], [40,-10,36,.54,.84],
        [49,21,22,.64,.68], [36,-18,19,.71,.65], [45,6,30,.78,.77]
    ];
    const pieces = trajectoires.map(([x, dx, h, delai, duree]) =>
        `<g transform="translate(${x} 41)"><g class="jet" style="--fin:${dx}px;--x1:${dx*.26}px;--x2:${dx*.48}px;--x3:${dx*.7}px;--sommet:-${h}px;--y1:-${Math.round(h*.77)}px;--delai:${delai}s;--duree:${duree}s">
          <g class="rotation"><use href="#piece"/></g></g></g>`
    ).join("");

    const modele = document.createElement("template");
    modele.innerHTML = `<style>${style}</style>
      <button type="button" aria-pressed="false">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 64" aria-hidden="true" shape-rendering="crispEdges">
          <defs><g id="piece">
            <path fill="#673e30" d="M-2-4h4v1h2v6H2v1h-4V3h-2v-6h2z"/>
            <path fill="#f3b64e" d="M-2-3h4v1h1v4H1v1h-3V2h-1v-4h1z"/>
            <path fill="#ffeaa2" d="M-2-2h2v1h-1v3h-2v-3h1z"/><path fill="#cb8439" d="M1-1h1v3H1z"/>
          </g></defs>
          <path fill="#101828" opacity=".45" d="M15 59h6v-2h41v-2h8v3h-5v3H21v1h-6z"/>
          <!-- Couvercle relevé, doublure sombre et ferrures intérieures. -->
          <g class="interieur">
            <path fill="#17212b" d="M18 36V20h2v-5h3v-3h36v-2h6v2h3v17h-2v6l-7 5H21z"/>
            <path class="metal" d="M20 34V20h2v-4h3v-2h33v20H25v2z"/>
            <path class="or" d="M23 16h3v-2h32v2H26v2h-3z"/>
            <path class="nuit" d="M24 32V21h2v-3h29v14z"/>
            <path class="bois" d="M26 22h26v2H26zm1 6h26v2H27z"/>
            <path class="planche" d="M59 15l6-3v17l-6 5z"/>
            <path class="fil" d="M60 15l4-2v3l-4 2z"/>
            <path class="metal" d="M27 30h4v9h-4zm24-1h4v9h-4z"/>
          </g>
          <!-- Caisse, plateau creux et doublons visibles sous le couvercle. -->
          <path fill="#16212a" d="M16 40l9-7h44v21l-9 7H21v-2h-5z"/>
          <path class="metal" d="M19 41l8-6h39l-8 7z"/>
          <path class="nuit" d="M23 40l5-4h33l-5 4z"/>
          <path fill="#b27b3e" d="M25 40v-2h4v-2h7v2h4v-3h6v2h7v-2h6v3h-4v4H25z"/>
          <path class="or" d="M29 36h6v2h-6zm11-1h5v2h-5zm11 3h6v2h-6zm-15 1h6v2h-6z"/>
          <g class="planches">
            <path class="bois" d="M18 42h40v17H22v-2h-4z"/>
            <path class="planche" d="M19 43h37v5H19zm2 8h34v4H21z"/>
            <path class="nuit" d="M19 48h38v2H19zm1 8h36v2H20zm39-13 8-6v16l-8 5z"/>
            <path class="fil" d="M28 44h8v1h-8zm16 1h6v1h-6zm-14 7h5v1h-5zm17 1h6v1h-6z"/>
            <path class="bois" d="m60 44 6-4v3l-6 4zm0 7 5-3v2l-5 3z"/>
            <path class="metal" d="M22 42h5v16h-5zm30 0h5v17h-5zm12-4 3-2v18l-3 2z"/>
            <path class="or" d="M22 43h2v13h-2zm30 0h2v14h-2z"/>
            <path fill="#664638" d="M24 46h2v2h-2zm0 8h2v2h-2zm30-8h2v2h-2zm0 8h2v2h-2z"/>
            <path class="nuit" d="M36 48h14v8h-2v3h-3v1h-4v-1h-3v-3h-2z"/>
            <path class="or blason" fill-rule="evenodd"/>
          </g>
          <g>${pieces}</g>
          <!-- Calotte bombée, cerclages en laiton et serrure. -->
          <g class="couvercle">
            <path fill="#17212b" d="M16 46V34h2v-4h3v-3h6v-2h33v-2h6v2h3v4h2v10l-10 8H19v-1z"/>
            <path class="bois" d="M18 44v-9h2v-4h3v-2h35v15z"/>
            <path class="fil" d="M23 29l5-3h31l-3 4H23z"/>
            <path class="planche" d="M20 31h36v4H20zm-1 5h38v3H19z"/>
            <path class="fil" d="M29 32h10v1H29zm15 3h7v1h-7z"/>
            <path class="nuit" d="M58 31l6-6h2v3h2v10l-9 7z"/>
            <path class="bois" d="m60 34 7-5v4l-7 5z"/>
            <path class="metal" d="M21 44V34h2v-4h3l6-4h4l-7 5h-2v4h-1v9zm29 0V34h2v-4h3l6-5h5l-8 6h-2v4h-1v9z"/>
            <path class="or" d="M22 42v-8h2v-4h3l5-4h2l-6 5h-3v4h-1v7zm29 0v-8h2v-4h3l6-5h2l-7 6h-3v4h-1v7z"/>
            <path class="metal" d="M18 42h40v3H18zm41 0 10-7v3l-10 7z"/>
            <path class="reflet" d="M18 42h10v1H18zm30 0h9v1h-9z"/>
            <path fill="#453240" d="M36 38h9v2h2v7h-2v2h-7v-2h-2z"/>
            <path class="or" d="M38 39h6v2h1v5h-1v1h-5v-2h-1z"/>
            <path class="reflet" d="M38 39h5v1h-4v3h-1z"/>
            <path fill="#533c39" d="M40 41h3v2h-1v2h-1v-2h-1z"/>
          </g>
        </svg>
      </button>`;

    class CoffrePirate extends HTMLElement {
        static get observedAttributes() { return ["variante"]; }

        constructor() {
            super();
            this.attachShadow({ mode: "open" }).append(modele.content.cloneNode(true));
            const bouton = this.shadowRoot.querySelector("button");
            bouton.addEventListener("click", () => {
                const ouvert = bouton.getAttribute("aria-pressed") !== "true";
                bouton.setAttribute("aria-pressed", String(ouvert));
                if (ouvert) this.dispatchEvent(new CustomEvent("coffre-ouvert", { bubbles:true, composed:true }));
            });
        }

        connectedCallback() { this.appliquerVariante(); }
        attributeChangedCallback() { this.appliquerVariante(); }

        appliquerVariante() {
            const cle = this.getAttribute("variante");
            const variante = Object.hasOwn(variantes, cle) ? variantes[cle] : variantes.maree;
            const bouton = this.shadowRoot.querySelector("button");
            bouton.setAttribute("aria-label", "Coffre " + variante.nom);
            ["--nuit","--bois","--planche","--fil"].forEach((nom, i) => bouton.style.setProperty(nom, variante.bois[i]));
            bouton.querySelector(".blason").setAttribute("d", variante.blason);
        }
    }
    customElements.define("coffre-pirate", CoffrePirate);
})();
