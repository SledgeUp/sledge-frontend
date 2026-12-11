/** Turn a stored user-agent into a label. Reduced user-agents rarely identify a device model. */
export function sessionClient(userAgent: string): string {
  const device = /\biPad\b|Macintosh.*\bMobile\//i.test(userAgent)
    ? "iPad"
    : /\biPhone\b|\biPod\b/i.test(userAgent)
      ? "iPhone"
      : /Android/i.test(userAgent)
        ? /\bMobile\b/i.test(userAgent)
          ? "Android phone"
          : "Android tablet"
        : /Windows Phone/i.test(userAgent)
          ? "Windows phone"
          : /Windows/i.test(userAgent)
            ? "Windows"
            : /Macintosh|Mac OS X/i.test(userAgent)
              ? "Mac"
              : /CrOS/i.test(userAgent)
                ? "Chromebook"
                : /Linux/i.test(userAgent)
                  ? "Linux"
                  : null;

  // Chromium-based browsers often also include Chrome and Safari identifiers.
  const browsers: [RegExp, string][] = [
    [/\b(?:Edg|EdgiOS|EdgA|Edge)\//i, "Edge"],
    [/\b(?:OPR|OPiOS|Opera)\//i, "Opera"],
    [/\bSamsungBrowser\//i, "Samsung Internet"],
    [/\b(?:Firefox|FxiOS)\//i, "Firefox"],
    [/\bVivaldi\//i, "Vivaldi"],
    [/\bBrave\//i, "Brave"],
    [/\bwv\b.*\bChrome\//i, "In-app browser"],
    [/\b(?:Chrome|CriOS|Chromium|HeadlessChrome)\//i, "Chrome"],
    [/\bVersion\/.*\bSafari\//i, "Safari"],
  ];
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  return device
    ? `${browser ?? "Browser"} on ${device}`
    : (browser ?? "Unknown browser");
}
