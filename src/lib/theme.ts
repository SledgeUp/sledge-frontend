export const themePreferenceKey = "sledge-theme";

// Restore the browser preference in the document head, before the app paints.
export const restoreTheme = `try {
  const requested = new URLSearchParams(location.search).get("look");
  if (["clubhouse", "broadcast", "salon", "ember"].includes(requested)) sessionStorage.setItem("sledge-direction", requested);
  const direction = sessionStorage.getItem("sledge-direction");
  if (["clubhouse", "broadcast", "salon"].includes(direction)) document.documentElement.dataset.direction = direction;
  const theme = localStorage.getItem(${JSON.stringify(themePreferenceKey)});
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}`;
