import "./firebase.js";
import "./product.js";

(function () {
  const form = document.getElementById("orderForm");
  if (!form) return;

  const productsSelect = document.getElementById("orderProduct");
  const quantityInput = document.getElementById("orderQuantity");
  const message = document.getElementById("orderMessage");
  const directLink = document.getElementById("orderDirectLink");
  const ownerWhatsapp = "2347048924975";
  const defaultProducts = [
    { id: "contrast-tee", name: "Contrast Tee", price: 12, currency: "USD", quantity: 8 },
    { id: "weekend-set", name: "Weekend Set", price: 21, currency: "USD", quantity: 5 },
    { id: "statement-fit", name: "Statement Fit", price: 38, currency: "USD", quantity: 4 }
  ];
  let products = window.smitadexProducts || defaultProducts;
  const requestedProduct = new URLSearchParams(window.location.search).get("product");
  let catalogLoaded = !window.smitadexProductsLoading;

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

  function populateProducts() {
    const foundRequestedProduct = products.some(function (product) {
      return product.id === requestedProduct;
    });
    const options = products.map(function (product) {
      const label = product.name + " — " + formatPrice(product.price, product.currency);
      return '<option value="' + escapeHtml(product.id) + '"' +
        (requestedProduct === product.id ? " selected" : "") + ">" + escapeHtml(label) + "</option>";
    });
    if (requestedProduct && !foundRequestedProduct) {
      options.unshift('<option value="" selected disabled>Selected item unavailable — choose another</option>');
    }
    productsSelect.innerHTML = options.join("");
    form.querySelector('button[type="submit"]').disabled = !catalogLoaded;
    updateQuantityLimit();
    updateDirectLink();
  }

  function formatPrice(price, currency) {
    return currency === "USD"
      ? "$" + Number(price || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })
      : "₦" + Number(price || 0).toLocaleString("en-NG");
  }

  function currentProduct() {
    return products.find(function (product) {
      return product.id === productsSelect.value;
    }) || (productsSelect.value ? products[0] : null);
  }

  function whatsappNumber(product) {
    const number = String(product && product.sellerWhatsapp || ownerWhatsapp).replace(/\D/g, "");
    return number || ownerWhatsapp;
  }

  function updateDirectLink() {
    const product = currentProduct();
    directLink.href = "https://wa.me/" + whatsappNumber(product);
  }

  function updateQuantityLimit() {
    const product = currentProduct();
    const available = Math.max(1, Number(product && product.quantity) || 1);
    quantityInput.max = String(available);
    if (Number(quantityInput.value) > available) quantityInput.value = String(available);
  }

  productsSelect.addEventListener("change", updateQuantityLimit);
  productsSelect.addEventListener("change", updateDirectLink);
  window.addEventListener("smitadex:products-updated", function (event) {
    products = event.detail || defaultProducts;
    populateProducts();
  });
  window.addEventListener("smitadex:products-loaded", function () {
    catalogLoaded = true;
    populateProducts();
    if (requestedProduct && !products.some(function (product) {
      return product.id === requestedProduct;
    })) {
      window.smitadexShowMessage(message, "That item is no longer available. Choose another product to continue.", true);
    }
  });
  window.addEventListener("smitadex:products-load-error", function () {
    catalogLoaded = true;
    populateProducts();
  });
  populateProducts();

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const product = currentProduct();
    const formData = new FormData(form);
    const customerName = String(formData.get("customerName") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const quantity = Number(formData.get("quantity"));
    if (!product) {
      window.smitadexShowMessage(message, "Choose an available product before continuing.", true);
      return;
    }

    const available = Number(product.quantity) || 1;

    if (!customerName || !phone || !Number.isInteger(quantity) || quantity < 1 || quantity > available) {
      window.smitadexShowMessage(message, "Check your name, contact number, and available quantity.", true);
      return;
    }

    const text = [
      "Hello, I would like to enquire about an order.",
      "",
      "Product: " + product.name,
      "Price: " + formatPrice(product.price, product.currency),
      "Quantity: " + quantity,
      "Name: " + customerName,
      "Phone: " + phone
    ].join("\n");
    const whatsappUrl = "https://wa.me/" + whatsappNumber(product) + "?text=" + encodeURIComponent(text);
    directLink.href = whatsappUrl;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;

    try {
      if (window.smitadexBackendReady) {
        await window.smitadexDb.collection("orders").add({
          customerName: customerName,
          phone: phone,
          productId: product.id,
          productName: product.name,
          price: Number(product.price),
          currency: product.currency || "NGN",
          quantity: quantity,
          status: "Pending",
          createdAt: window.smitadexServerTimestamp()
        });
      } else {
        window.smitadexShowMessage(message, "Order tracking is not connected yet. Continuing to WhatsApp.", false);
      }

      window.location.assign(whatsappUrl);
    } catch (error) {
      directLink.hidden = false;
      window.smitadexShowMessage(
        message,
        "We couldn't save your enquiry (" + error.message + "). You can still send it through WhatsApp below.",
        true
      );
    } finally {
      submit.disabled = false;
    }
  });
}());
