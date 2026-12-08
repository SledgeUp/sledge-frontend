/** The first YouTube video id in a piece of text (watch, youtu.be, embed or shorts links), or null. */
export function youtubeId(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.match(/(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/);
  return m ? m[1]! : null;
}

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** Privacy-enhanced embed: no cookies until the viewer presses play. */
export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`;

/** Title and channel from YouTube's public oEmbed endpoint (CORS-enabled). Null if unavailable. */
export async function youtubeMeta(id: string): Promise<{ title: string; channel: string; channelUrl: string } | null> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(id))}`);
    if (!r.ok) return null;
    const j = (await r.json()) as { title?: string; author_name?: string; author_url?: string };
    return j.author_name ? { title: j.title ?? "", channel: j.author_name, channelUrl: j.author_url ?? "" } : null;
  } catch {
    return null;
  }
}
