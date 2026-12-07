export const themePreferenceKey = "sledge-theme";

// Restore the browser preference in the document head, before the app paints.
export const restoreTheme = `try {
  const theme = localStorage.getItem(${JSON.stringify(themePreferenceKey)});
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}`;
