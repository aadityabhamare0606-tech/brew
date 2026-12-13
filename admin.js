const STORAGE_ORDERS = "brownombre-orders";
const STORAGE_STATUSES = "brownombre-admin-statuses";
const ADMIN_SESSION = "brownombre-admin-preview";
const DEMO_EMAIL = "admin@brownombre.com";
const DEMO_PASSWORD = "atelier2026";

const sampleOrders = [
  { id: "BB-28416", customer: "Amira Hassan", email: "amira@example.com", date: "2026-11-28T09:10:00.000Z", items: [{ name: "Heirloom Album Box", quantity: 1 }], total: 450, status: "New" },
  { id: "BB-28415", customer: "Omar Khalid", email: "omar@example.com", date: "2026-11-28T07:45:00.000Z", items: [{ name: "Round Keepsake Sign", quantity: 1 }, { name: "Engraved Name Plaque", quantity: 1 }], total: 610, status: "New" },
  { id: "BB-28414", customer: "Leila Rahman", email: "leila@example.com", date: "2026-11-27T14:20:00.000Z", items: [{ name: "Personalised Gift Set", quantity: 1 }], total: 520, status: "In progress" },
  { id: "BB-28413", customer: "Noah Williams", email: "noah@example.com", date: "2026-11-27T11:05:00.000Z", items: [{ name: "Classic Memory Box", quantity: 1 }], total: 390, status: "Complete" },
  { id: "BB-28412", customer: "Maya Farouk", email: "maya@example.com", date: "2026-11-26T08:30:00.000Z", items: [{ name: "The Custom Keepsake", quantity: 1 }], total: 590, status: "In progress" },
  { id: "BB-28411", customer: "Daniel Reed", email: "daniel@example.com", date: "2026-11-25T13:15:00.000Z", items: [{ name: "Heirloom Album Box", quantity: 1 }, { name: "Engraved Name Plaque", quantity: 1 }], total: 740, status: "New" }
];

const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector(".login-error");
const adminToast = document.querySelector(".admin-toast");
const orderTable = document.querySelector(".order-table");
const statusFilter = document.querySelector(".status-filter");
const searchInput = document.querySelector(".search-orders input");
let showAllOrders = false;
let toastTimer;

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    notify("Could not read sample data from this browser.");
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    notify("Could not save this change in browser storage.");
    return false;
  }
}

function notify(message) {
  adminToast.textContent = message;
  adminToast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => adminToast.classList.remove("is-visible"), 2400);
}

function formatPrice(value) {
  return `AED ${Number(value).toLocaleString("en-AE")}`;
}

function getOrders() {
  const liveOrders = safeRead(STORAGE_ORDERS, []);
  const statuses = safeRead(STORAGE_STATUSES, {});
  const safeLiveOrders = Array.isArray(liveOrders) ? liveOrders : [];
  const liveIds = new Set(safeLiveOrders.map((order) => order.id));
  return [...safeLiveOrders, ...sampleOrders.filter((order) => !liveIds.has(order.id))]
    .map((order) => ({ ...order, status: statuses[order.id] || order.status }))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function renderOrders() {
  const orders = getOrders();
  const newCount = orders.filter((order) => order.status === "New").length;
  const query = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;
  const filtered = orders.filter((order) => {
    const matchesText = `${order.id} ${order.customer} ${order.email} ${order.personalisation || ""} ${(order.items || []).map((item) => item.name).join(" ")}`.toLowerCase().includes(query);
    return matchesText && (status === "all" || order.status === status);
  });
  const visible = showAllOrders ? filtered : filtered.slice(0, 5);
  orderTable.replaceChildren();

  visible.forEach((order) => {
    const row = document.createElement("tr");
    const id = document.createElement("td");
    id.textContent = order.id;

    const customer = document.createElement("td");
    customer.className = "customer-cell";
    const customerName = document.createElement("strong");
    customerName.textContent = order.customer;
    const customerEmail = document.createElement("span");
    customerEmail.textContent = order.email;
    customer.append(customerName, customerEmail);

    const date = document.createElement("td");
    date.textContent = new Intl.DateTimeFormat("en-AE", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(order.date));
    const items = document.createElement("td");
    items.textContent = `${(order.items || []).reduce((count, item) => count + (item.quantity || 1), 0)} ${(order.items || []).length === 1 ? "item" : "items"}`;
    const personalisation = document.createElement("td");
    personalisation.className = "personalisation-cell";
    personalisation.textContent = order.personalisation || "—";
    const total = document.createElement("td");
    total.textContent = formatPrice(order.total);

    const statusCell = document.createElement("td");
    const statusPill = document.createElement("span");
    statusPill.className = `status-pill ${order.status === "Complete" ? "complete" : order.status === "In progress" ? "in-progress" : ""}`;
    statusPill.textContent = order.status;
    statusCell.append(statusPill);

    const actionCell = document.createElement("td");
    const select = document.createElement("select");
    select.className = "status-select";
    select.setAttribute("aria-label", `Update status for order ${order.id}`);
    ["New", "In progress", "Complete"].forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      option.selected = value === order.status;
      select.append(option);
    });
    select.addEventListener("change", () => updateStatus(order.id, select.value));
    actionCell.append(select);
    row.append(id, customer, date, items, personalisation, total, statusCell, actionCell);
    orderTable.append(row);
  });

  document.querySelector(".recent-order-count").textContent = `(${filtered.length})`;
  document.querySelector(".nav-orders").textContent = String(newCount + 3);
  document.querySelector(".empty-orders").hidden = visible.length > 0;
  updateMetrics(orders);
}

function updateMetrics(orders) {
  const liveOrders = safeRead(STORAGE_ORDERS, []);
  const count = Array.isArray(liveOrders) ? liveOrders.length : 0;
  const newCount = orders.filter((order) => order.status === "New").length;
  document.querySelector(".metric-orders").textContent = String(24 + count);
  document.querySelector(".donut-total").textContent = String(24 + count);
  document.querySelector(".metric-fulfil").textContent = String(newCount + 3).padStart(2, "0");
  document.querySelector(".metric-sales").textContent = formatPrice(8420 + orders.slice(0, count).reduce((sum, order) => sum + order.total, 0));
  document.querySelector(".metric-average").textContent = formatPrice(Math.round((8420 + orders.slice(0, count).reduce((sum, order) => sum + order.total, 0)) / (24 + count)));
  document.querySelector(".legend-new-count").textContent = String(newCount + 3).padStart(2, "0");
  document.querySelector(".legend-progress-count").textContent = String(orders.filter((order) => order.status === "In progress").length + 6).padStart(2, "0");
  document.querySelector(".legend-done-count").textContent = String(orders.filter((order) => order.status === "Complete").length + 9).padStart(2, "0");
}

function updateStatus(orderId, status) {
  const statuses = safeRead(STORAGE_STATUSES, {});
  statuses[orderId] = status;
  if (safeWrite(STORAGE_STATUSES, statuses)) {
    renderOrders();
    notify(`Order ${orderId} updated.`);
  }
}

function showDashboard() {
  loginView.hidden = true;
  dashboardView.hidden = false;
  renderOrders();
}

if (sessionStorage.getItem(ADMIN_SESSION) === "signed-in") showDashboard();

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(loginForm);
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  if (email !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
    loginError.textContent = "Those sample details don’t match. Use the credentials shown below.";
    return;
  }
  loginError.textContent = "";
  sessionStorage.setItem(ADMIN_SESSION, "signed-in");
  showDashboard();
});

document.querySelector(".sign-out").addEventListener("click", () => {
  sessionStorage.removeItem(ADMIN_SESSION);
  dashboardView.hidden = true;
  loginView.hidden = false;
  loginForm.elements.password.value = "";
});

searchInput.addEventListener("input", renderOrders);
statusFilter.addEventListener("change", renderOrders);
document.querySelector(".view-all").addEventListener("click", (event) => {
  showAllOrders = !showAllOrders;
  event.currentTarget.innerHTML = showAllOrders ? "Show recent <span>↑</span>" : "View all <span>→</span>";
  renderOrders();
});

document.querySelectorAll(".side-link").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".side-link").forEach((item) => item.classList.remove("is-active"));
    button.classList.add("is-active");
    const view = button.dataset.view;
    const label = view.charAt(0).toUpperCase() + view.slice(1);
    document.querySelector(".current-view-label").textContent = label;
    if (view === "orders") {
      document.querySelector("#orders-section").scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelector(".search-orders input").focus({ preventScroll: true });
    } else if (view !== "overview") {
      notify(`${label} view is part of the full dashboard build.`);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});
