import "./firebase.js";

(function () {
  const defaultProducts = [
    { id: "contrast-tee", name: "Contrast Tee", description: "Soft colour. Strong character.", price: 12, currency: "USD", category: "Tops", image: "IMG_2631.PNG", quantity: 8, status: "active" },
    { id: "weekend-set", name: "Weekend Set", description: "The plan is to be comfortable.", price: 21, currency: "USD", category: "Sets", image: "IMG_2632.PNG", quantity: 5, status: "active" },
    { id: "statement-fit", name: "Statement Fit", description: "For making an entrance.", price: 38, currency: "USD", category: "Tops", image: "IMG_8459.PNG", quantity: 4, status: "active" }
  ];
  const grid = document.querySelector(".catalog-grid");
  let products = defaultProducts.slice();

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

  function safeImage(value) {
    const image = String(value || "");
    if (/^https:\/\//i.test(image) || /^[\w./-]+\.(png|jpe?g|webp|gif)$/i.test(image)) return image;
    return "IMG_2631.PNG";
  }

  function publishProducts() {
    window.smitadexProducts = products;
    window.dispatchEvent(new CustomEvent("smitadex:products-updated", { detail: products }));
  }

  function bindOrderLinks() {
    if (!grid) return;
    grid.querySelectorAll(".catalog-card").forEach(function (card, index) {
      const link = card.querySelector(".order-link");
      if (!link || !products[index]) return;
      link.href = "order.html?product=" + encodeURIComponent(products[index].id);
      link.removeAttribute("target");
      link.removeAttribute("rel");
      link.textContent = "Ask about this piece ";
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      link.appendChild(arrow);
    });
  }

  function renderCatalog() {
    if (!grid) return;
    const count = document.querySelector(".catalog-count");
    if (count) count.innerHTML = products.length + " PIECES <span>·</span> SELECTED WITH CARE";
    grid.innerHTML = products.map(function (product, index) {
      const image = safeImage(product.image);
      return '<article class="catalog-card">' +
        '<a class="product-image catalog-image" href="order.html?product=' + encodeURIComponent(product.id) +
        '" aria-label="Ask about ' + escapeHtml(product.name) + '">' +
        '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(product.name) + '" loading="lazy">' +
        '<span class="product-tag">' + String(index + 1).padStart(2, "0") + " / " + escapeHtml(product.category || "SELECTED PIECE") + '</span>' +
        '<span class="image-arrow" aria-hidden="true">↗</span></a>' +
        '<div class="product-details"><div><h3>' + escapeHtml(product.name) + '</h3><p>' + escapeHtml(product.description) +
        '</p></div><span class="price">' + escapeHtml(formatPrice(product.price, product.currency)) + '</span></div>' +
        '<a class="order-link" href="order.html?product=' + encodeURIComponent(product.id) +
        '">Ask about this piece <span aria-hidden="true">↗</span></a></article>';
    }).join("");
    publishProducts();
  }

  function formatPrice(price, currency) {
    const amount = Number(price || 0);
    return currency === "USD"
      ? "$" + amount.toLocaleString("en-US", { maximumFractionDigits: 2 })
      : "₦" + amount.toLocaleString("en-NG");
  }

  publishProducts();
  bindOrderLinks();

  if (window.smitadexBackendReady) {
    window.smitadexProductsLoading = true;
    window.smitadexDb.collection("products")
      .where("status", "==", "active")
      .limit(60)
      .get()
      .then(function (snapshot) {
        if (!snapshot.empty) {
          products = snapshot.docs.map(function (document) {
            return Object.assign({ id: document.id }, document.data());
          });
          if (grid) renderCatalog();
          else publishProducts();
        }
        window.smitadexProductsLoading = false;
        window.dispatchEvent(new CustomEvent("smitadex:products-loaded"));
      })
      .catch(function (error) {
        window.smitadexProductsLoading = false;
        window.dispatchEvent(new CustomEvent("smitadex:products-load-error", { detail: error.message }));
        const status = document.getElementById("catalogMessage") || document.getElementById("orderMessage");
        window.smitadexShowMessage(status, "We couldn't refresh the catalogue from the marketplace: " + error.message, true);
      });
  }
}());
(function () {