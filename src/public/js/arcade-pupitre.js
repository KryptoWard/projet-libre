// Le SVG de la borne fournit les sprites dessinés dans un repère 400 × 430.
// Les boutons HTML superposés conservent le focus, le toucher et le clic clavier natifs.
(() => {
    const cabinet = document.querySelector(".cabinet");
    const image = cabinet.querySelector(".cabinet-art");
    const source = image.getAttribute("src");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("pupitre-dessin");
    svg.setAttribute("viewBox", "0 0 400 430");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    function sprite(id, parent = svg) {
        const use = document.createElementNS(svg.namespaceURI, "use");
        use.setAttribute("href", source + "#" + id);
        use.classList.add(id);
        parent.append(use);
        return use;
    }

    // La fente masque le disque pendant sa sortie et sa rentrée.
    svg.innerHTML = `<defs>
        <clipPath id="pupitre-fente"><path d="M172 388h37v26h-37z"/></clipPath>
        <g id="pupitre-doublon">
            <path fill="#713d21" d="M-4-7h8v2h2v10H4v2h-8V5h-2V-5h2z"/>
            <path fill="#e9a83f" d="M-3-6h6v2h2v8H3v2h-6V4h-2V-4h2z"/>
            <path fill="#ffe39a" d="M-3-4h5v1h-5zm-1 1h2v6h-2z"/>
            <path fill="#b97b30" d="M1-2h2v5H0V2h1z"/>
        </g>
    </defs>
    <g clip-path="url(#pupitre-fente)"><g class="pupitre-disque">
        <path fill="#091622" d="M181 370h18v2h4v2h3v7h-3v2h-4v2h-18v-2h-4v-2h-3v-7h3v-2h4z"/>
        <path fill="#617e8c" d="M181 372h18v1h3v2h2v5h-3v2h-5v1h-13v-1h-5v-2h-2v-5h2v-2h3z"/>
        <path fill="#233749" d="M181 374h18v1h3v4h-3v2h-18v-2h-3v-4h3z"/>
        <path fill="#f39365" d="M187 375h7v1h2v2h-2v1h-7v-1h-2v-2h2z"/>
        <path fill="#2c3b4a" d="M189 376h3v2h-3z"/>
        <g class="pupitre-reflet"><path fill="#c8e1dc" d="M180 374h5l-5 3h-2v-1z"/><path fill="#95b7c0" d="M196 379h5l-4 3h-5z"/></g>
    </g></g>`;
    const manche = sprite("manche-direction");
    const jaune = sprite("poussoir-jaune");
    const corail = sprite("poussoir-corail");
    const poignee = sprite("poignee-tiroir");
    const ejection = sprite("pastille-ejection");
    const pluie = document.createElementNS(svg.namespaceURI, "g");
    pluie.classList.add("pupitre-pluie");
    svg.append(pluie);
    cabinet.append(svg);
    image.src = source + "#interactif";

    function bouton(id, label) {
        const el = document.createElement("button");
        el.type = "button";
        el.id = "pupitre-" + id;
        el.className = "pupitre-commande";
        el.setAttribute("aria-label", label);
        el.title = label;
        cabinet.append(el);
        return el;
    }

    const gauche = bouton("levier-gauche", "Incliner le joystick à gauche");
    const droite = bouton("levier-droite", "Incliner le joystick à droite");
    const suivant = bouton("suivant", "Bouton jaune · Jeu suivant");
    const lancer = bouton("lancer", "Bouton corail · Lancer le jeu sélectionné");
    const tirer = bouton("poignee", "Tirer la poignée de la trappe à jetons");
    const ejecter = bouton("disque", "Éjecter le disque");
    const reduit = matchMedia("(prefers-reduced-motion: reduce)");
    let rappelManche;

    function incliner(sens) {
        clearTimeout(rappelManche);
        manche.classList.toggle("vers-gauche", sens < 0);
        manche.classList.toggle("vers-droite", sens > 0);
        rappelManche = setTimeout(() => manche.classList.remove("vers-gauche", "vers-droite"), 210);
    }
    document.addEventListener("arcade-incliner", event => incliner(event.detail));

    function parcourir(sens) {
        incliner(sens);
        document.dispatchEvent(new CustomEvent("arcade-navigation", { detail: sens }));
    }

    function enfoncer(piece) {
        if (piece.classList.contains("enfonce")) return;
        piece.classList.add("enfonce");
        setTimeout(() => piece.classList.remove("enfonce"), 180);
    }
    suivant.addEventListener("click", () => {
        enfoncer(jaune);
        document.dispatchEvent(new CustomEvent("arcade-navigation", { detail: 1 }));
    });
    lancer.addEventListener("click", () => {
        enfoncer(corail);
        document.dispatchEvent(new Event("arcade-lancer"));
    });

    const dureePluie = 1050;
    const sorties = [[-74,53], [42,64], [-31,74], [90,58], [-54,59], [62,76], [19,55]];
    let pluieActive = false;
    function jetons() {
        if (pluieActive) return;
        pluieActive = true;
        cabinet.classList.add("trappe-ouverte");
        if (!reduit.matches) {
            sorties.forEach(([dx, hauteur], i) => {
                const piece = document.createElementNS(svg.namespaceURI, "use");
                piece.setAttribute("href", "#pupitre-doublon");
                pluie.append(piece);
                const pose = (x, y, face) => `translate(${x}px, ${y}px) scaleX(${face})`;
                piece.animate([
                    { transform: pose(139, 394, .65), opacity: 0 },
                    { transform: pose(139 + dx * .13, 394 - hauteur * .55, 1), opacity: 1, offset: .14 },
                    { transform: pose(139 + dx * .38, 394 - hauteur, .4), offset: .38 },
                    { transform: pose(139 + dx * .53, 395 - hauteur, 1), offset: .53 },
                    { transform: pose(139 + dx * .78, 398 - hauteur * .66, .36), offset: .76 },
                    { transform: pose(139 + dx, 414, .93), opacity: 0 }
                ], { duration: 750, delay: i * 38, fill: "both" });
            });
        }
        setTimeout(() => {
            pluie.replaceChildren();
            cabinet.classList.remove("trappe-ouverte");
            pluieActive = false;
        }, reduit.matches ? 320 : dureePluie);
    }

    // Capture du pointeur pour terminer également un geste qui sort de son bouton.
    function geste(el, mesurer, terminer, annuler) {
        let pointeur = null;
        let depart;
        el.addEventListener("pointerdown", event => {
            if (!event.isPrimary || event.button !== 0 || pointeur !== null) return;
            pointeur = event.pointerId;
            depart = { x: event.clientX, y: event.clientY };
            el.setPointerCapture(pointeur);
        });
        function distance(event) {
            const unite = 400 / cabinet.getBoundingClientRect().width;
            return [(event.clientX - depart.x) * unite, (event.clientY - depart.y) * unite];
        }
        el.addEventListener("pointermove", event => {
            if (event.pointerId === pointeur) mesurer(...distance(event));
        });
        el.addEventListener("pointerup", event => {
            if (event.pointerId !== pointeur) return;
            pointeur = null;
            terminer(...distance(event));
        });
        el.addEventListener("lostpointercapture", event => {
            if (event.pointerId !== pointeur) return;
            pointeur = null;
            annuler();
        });
        el.addEventListener("click", event => {
            if (event.detail === 0) terminer(0, 0);
        });
    }

    for (const [el, sens] of [[gauche, -1], [droite, 1]]) {
        geste(el, dx => {
            if (Math.abs(dx) >= 4) incliner(Math.sign(dx));
        }, dx => parcourir(Math.abs(dx) >= 8 ? Math.sign(dx) : sens), () => incliner(0));
    }
    let tiree = false;
    function relacher() {
        poignee.removeAttribute("transform");
        tiree = false;
    }
    geste(tirer, (_dx, dy) => {
        if (!reduit.matches) poignee.setAttribute("transform", `translate(0 ${Math.min(8, Math.max(0, dy))})`);
        if (dy >= 8 && !tiree) {
            tiree = true;
            jetons();
        }
    }, () => {
        if (!tiree) jetons();
        relacher();
    }, relacher);
    ejecter.addEventListener("click", () => {
        if (cabinet.classList.contains("disque-sorti")) return;
        enfoncer(ejection);
        cabinet.classList.add("disque-sorti");
        setTimeout(() => cabinet.classList.remove("disque-sorti"), reduit.matches ? 750 : 1450);
    });
})();
