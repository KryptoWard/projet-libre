(() => {
    const form = document.querySelector("#room-form");
    const message = document.querySelector("#room-message");
    const login = document.querySelector("#room-login");
    const board = document.querySelector("#room-board");
    const dateFormat = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeStyle: "short" });

    async function appelerApi(url, donnees) {
        const options = { credentials: "same-origin", cache: "no-store" };
        if (donnees) {
            options.method = "POST";
            options.headers = { "Content-Type": "application/json" };
            options.body = JSON.stringify(donnees);
        }
        const response = await fetch(url, options);
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) {
            throw Object.assign(new Error(result?.message || "Le service des salons est indisponible."), {
                status: response.status
            });
        }
        return result;
    }

    function afficherMessage(texte, erreur = false) {
        message.textContent = texte;
        message.hidden = !texte;
        message.classList.toggle("form-message-error", erreur);
    }

    function afficherErreur(erreur) {
        afficherMessage(erreur.status ? erreur.message : "La connexion au serveur a échoué. Réessaie dans un instant.", true);
        login.hidden = erreur.status !== 401;
    }

    function urlSalon(slug) {
        return `room.html?room=${encodeURIComponent(slug)}`;
    }

    function formaterCode(code) {
        return code.match(/.{1,4}/g).join("-");
    }

    function afficherSalon(room) {
        const item = document.createElement("li");
        const lien = document.createElement("a");
        lien.className = "back-link";
        lien.href = urlSalon(room.slug);
        lien.textContent = room.name;
        const echeance = document.createElement("time");
        echeance.dateTime = room.closesAt;
        echeance.textContent = `Ferme le ${dateFormat.format(new Date(room.closesAt))}`;
        item.append(lien, echeance);

        if (room.inviteCode) {
            const invitation = document.createElement("span");
            const code = document.createElement("code");
            code.textContent = formaterCode(room.inviteCode);
            invitation.append("Code d’invitation  ", code);
            const copier = document.createElement("button");
            copier.className = "auth-continue";
            copier.type = "button";
            copier.textContent = "Copier le code";
            copier.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(code.textContent);
                    copier.textContent = "Code copié";
                } catch (_erreur) {
                    const selection = window.getSelection();
                    const range = document.createRange();
                    range.selectNodeContents(code);
                    selection.removeAllRanges();
                    selection.addRange(range);
                    copier.textContent = "Code sélectionné";
                }
            });
            item.append(invitation, copier);
        }
        return item;
    }

    async function chargerMesSalons() {
        const donnees = await appelerApi("/api/rooms");
        const salonListe = document.querySelector("#room-list");
        const salons = form.dataset.action === "create"
            ? donnees.rooms.filter((room) => room.inviteCode) : donnees.rooms;
        salonListe.replaceChildren(...salons.map(afficherSalon));
        document.querySelector("#room-history").hidden = salons.length === 0;

        const codes = document.querySelector("#creation-codes");
        if (codes) {
            const options = donnees.creationCodes.map((code) => {
                const option = document.createElement("option");
                option.value = formaterCode(code);
                return option;
            });
            codes.replaceChildren(...options);
            if (!form.elements.creationCode.value && options.length) {
                form.elements.creationCode.value = options[0].value;
            }
        }
        form.hidden = false;
    }

    if (form) {
        const creation = form.dataset.action === "create";
        const bouton = form.querySelector('button[type="submit"]');
        chargerMesSalons().then(() => afficherMessage("")).catch(afficherErreur);

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (bouton.disabled) return;
            const donnees = Object.fromEntries(new FormData(form));
            if (creation) donnees.durationDays = Number(donnees.durationDays);
            bouton.disabled = true;
            afficherMessage(creation ? "Création du salon…" : "Vérification de l’invitation…");
            try {
                const resultat = await appelerApi(creation ? "/api/rooms" : "/api/rooms/join", donnees);
                if (!creation) {
                    location.assign(urlSalon(resultat.room.slug));
                    return;
                }

                form.reset();
                document.querySelector("#room-invitation").replaceChildren(afficherSalon(resultat.room));
                document.querySelector("#room-created").hidden = false;
                afficherMessage(resultat.alreadyCreated ? "Ce code a déjà servi à créer le salon ci-dessous." : "Salon créé.");
                await chargerMesSalons();
            } catch (erreur) {
                afficherErreur(erreur);
            } finally {
                bouton.disabled = false;
            }
        });
    }

    if (board) {
        const slug = new URLSearchParams(location.search).get("room");
        const etat = document.querySelector("#room-board-state");
        const canevas = document.querySelector("#pixel-board");

        function fermerFresque() {
            board.hidden = true;
            document.querySelector("#pixel-confirmation").close();
            etat.hidden = false;
            afficherMessage("Ce salon a expiré.");
        }

        // Le script commun démarre seulement après la vérification d’accès et le choix de la bonne fresque.
        async function ouvrirFresque() {
            if (!slug || !/^prive-[0-9a-f]{32}$/.test(slug)) {
                afficherMessage("Choisis un salon dans la liste ou saisis son code d’invitation.");
                return;
            }
            const { mural } = await appelerApi(`/api/murals/${slug}/status`);
            canevas.dataset.mural = slug;
            document.querySelector("#room-board-title").textContent = mural.name;
            document.title = `${mural.name} — Fight & Draw`;
            etat.hidden = true;
            board.hidden = false;
            if (mural.isOpen) {
                try { localStorage.setItem("fd_last_mural", slug); } catch (_erreur) {}
            }

            const duree = Date.parse(mural.closesAt) - mural.serverNow;
            const echeance = Date.now() + duree;
            const debut = performance.now();
            let minuterie;
            function verifierEcheance() {
                clearTimeout(minuterie);
                const restant = Math.min(echeance - Date.now(), duree - (performance.now() - debut));
                if (restant <= 0) {
                    fermerFresque();
                    document.removeEventListener("visibilitychange", verifierEcheance);
                    return;
                }
                minuterie = setTimeout(verifierEcheance, Math.min(restant, 86400000));
            }
            verifierEcheance();
            document.addEventListener("visibilitychange", verifierEcheance);
        }

        ouvrirFresque().catch(afficherErreur).finally(() => {
            if (board.hidden) canevas.removeAttribute("id");
            const scriptCommun = document.createElement("script");
            scriptCommun.src = "public/js/main.js?v=20261207-view-controls";
            document.head.append(scriptCommun);
        });
    }
})();
