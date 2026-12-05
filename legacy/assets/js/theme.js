// مزادنا - المظهر: غامق / فاتح / تلقائي حسب الجهاز
const KEY = "mazadna_theme"; // system | light | dark
const mq = window.matchMedia("(prefers-color-scheme: dark)");

export function getThemeChoice() {
  try { return localStorage.getItem(KEY) || "system"; } catch (_) { return "system"; }
}

function resolve(choice) {
  if (choice === "system") return mq.matches ? "dark" : "light";
  return choice;
}

export function applyTheme() {
  const choice = getThemeChoice();
  document.documentElement.dataset.theme = resolve(choice);
  document.documentElement.dataset.themeChoice = choice;
}

export function cycleTheme() {
  const order = ["system", "light", "dark"];
  const next = order[(order.indexOf(getThemeChoice()) + 1) % order.length];
  try { localStorage.setItem(KEY, next); } catch (_) {}
  applyTheme();
  window.dispatchEvent(new CustomEvent("themechange", { detail: { choice: next } }));
  return next;
}

mq.addEventListener("change", () => {
  if (getThemeChoice() === "system") applyTheme();
});

// يتطبق فوراً قبل أول رسم (الملف ده بيتحمل في الـ head)
applyTheme();
