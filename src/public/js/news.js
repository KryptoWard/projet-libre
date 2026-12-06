const newsTabs = document.querySelector("#news-tabs");
const newsCards = Array.from(document.querySelectorAll("#news-list [data-news-category]"));

if (newsTabs && newsCards.length > 0) {
    newsTabs.addEventListener("click", (event) => {
        const btn = event.target.closest(".store-tab[data-news-filter]");
        if (!btn) return;
        const filter = btn.dataset.newsFilter || "all";

        newsTabs.querySelectorAll(".store-tab").forEach((tab) => {
            tab.classList.toggle("is-active", tab === btn);
        });

        newsCards.forEach((card) => {
            const match = filter === "all" || card.dataset.newsCategory === filter;
            card.hidden = !match;
        });
    });
}
