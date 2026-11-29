/**
 * "Você ouviu, quer avaliar?": a partir das músicas tocadas recentemente no Spotify,
 * separa as músicas e os álbuns que a pessoa ainda não avaliou (sem repetir, mais recentes primeiro).
 */
export interface RecentTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  albumId: string | null;
  albumArtist?: string;
  imageUrl: string;
  playedAt?: string;
}

export function buildRateSuggestions(
  recent: RecentTrack[],
  rated: { item_type: string; item_id: string }[],
  limits = { tracks: 10, albums: 6 }
) {
  const ratedKeys = new Set(rated.map((r) => `${r.item_type}:${r.item_id}`));
  const tracks: any[] = [];
  const albums: any[] = [];
  const seenTracks = new Set<string>();
  const seenAlbums = new Set<string>();
  const sorted = [...recent].sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')));

  for (const t of sorted) {
    if (t.id && !seenTracks.has(t.id) && !ratedKeys.has(`track:${t.id}`) && tracks.length < limits.tracks) {
      seenTracks.add(t.id);
      tracks.push({ type: 'track', id: t.id, name: t.name, artist: t.artist, album: t.album, imageUrl: t.imageUrl, playedAt: t.playedAt });
    }
    if (t.albumId && !seenAlbums.has(t.albumId) && !ratedKeys.has(`album:${t.albumId}`) && albums.length < limits.albums) {
      seenAlbums.add(t.albumId);
      albums.push({ type: 'album', id: t.albumId, name: t.album, artist: t.albumArtist || t.artist, imageUrl: t.imageUrl, playedAt: t.playedAt });
    }
  }
  return { tracks, albums };
}
