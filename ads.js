import "./firebase.js";

(function () {
  const container = document.getElementById("marketplaceAds");
  if (!container || !window.smitadexBackendReady) return;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  function loadAds() {
    window.smitadexDb.collection("ads").where("status", "==", "active").limit(12).get()
      .then(function (snapshot) {
        const ads = snapshot.docs.map(function (document) {
          return Object.assign({ id: document.id }, document.data());
        }).filter(function (ad) {
          return !window.localStorage.getItem("smitadex-dismissed-ad-" + ad.id);
        });
        container.innerHTML = ads.map(function (ad) {
          return '<article class="marketplace-ad"><img src="' + escapeHtml(ad.image) +
            '" alt="' + escapeHtml(ad.title || "Marketplace advertisement") + '" loading="lazy">' +
            '<div><p class="eyebrow">MARKETPLACE AD</p><h2>' + escapeHtml(ad.title) +
            '</h2><p>' + escapeHtml(ad.description || "") + '</p></div><button class="ad-dismiss" type="button" aria-label="Dismiss advertisement" data-dismiss-ad="' +
            escapeHtml(ad.id) + '">×</button></article>';
        }).join("");
        container.hidden = ads.length === 0;
      })
      .catch(function (error) {
        const status = document.getElementById("catalogMessage") || document.getElementById("dashboardMessage");
        if (status) {
          window.smitadexShowMessage(status, "Marketplace advertisements could not be loaded: " + error.message, true);
        } else {
          container.textContent = "Marketplace advertisements could not be loaded: " + error.message;
          container.hidden = false;
        }
      });
  }

  container.addEventListener("click", function (event) {
    const button = event.target.closest("[data-dismiss-ad]");
    if (!button) return;
    window.localStorage.setItem("smitadex-dismissed-ad-" + button.dataset.dismissAd, "1");
    button.closest(".marketplace-ad").remove();
    container.hidden = !container.querySelector(".marketplace-ad");
  });
  window.addEventListener("smitadex:ads-updated", loadAds);
  loadAds();
}());
