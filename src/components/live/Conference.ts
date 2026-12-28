import type { Room, RemoteParticipant } from "livekit-client";
import { request } from "./client";
export type Slot = "camera" | "mic" | "screen";
export type Tracks = Partial<Record<Slot, MediaStreamTrack>>;
export async function connectConference(
  room: string,
  tab: string,
  refresh: () => void,
  failed: () => void,
) {
  const [{ Room, RoomEvent, Track }, ticket] = await Promise.all([
    import("livekit-client"),
    request(room, "&tab=" + tab + "&ticket=1"),
  ]);
  const connection: Room = new Room({ adaptiveStream: false, dynacast: true });
  const kinds = {
    camera: Track.Source.Camera,
    mic: Track.Source.Microphone,
    screen: Track.Source.ScreenShare,
  };
  for (const event of [
    RoomEvent.TrackSubscribed,
    RoomEvent.TrackUnsubscribed,
    RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted,
    RoomEvent.Reconnected,
    RoomEvent.ParticipantConnected,
    RoomEvent.ParticipantDisconnected,
  ])
    connection.on(event, refresh);
  await connection.connect(ticket.url, ticket.token);
  connection.on(RoomEvent.Disconnected, failed);
  let compact = false;
  function bandwidth(low: boolean) {
    compact = low;
    for (const p of connection.remoteParticipants.values())
      for (const pub of p.videoTrackPublications.values())
        pub.setSubscribed(!low || pub.source === Track.Source.ScreenShare);
  }
  connection.on(RoomEvent.TrackPublished, () => bandwidth(compact));
  return {
    bandwidth,
    close() {
      connection.off(RoomEvent.Disconnected, failed);
      void connection.disconnect();
    },
    participant(id: string) {
      const p: RemoteParticipant = connection.remoteParticipants.get(id);
      if (!p) return;
      const tracks: Tracks = {};
      for (const slot of Object.keys(kinds) as Slot[]) {
        const publication = p.getTrackPublication(kinds[slot]);
        if (publication && !publication.isMuted)
          tracks[slot] = publication.track?.mediaStreamTrack;
      }
      return tracks;
    },
    async change(slot: Slot, track?: MediaStreamTrack) {
      const self = connection.localParticipant,
        old = self.getTrackPublication(kinds[slot]);
      if (old?.track) await self.unpublishTrack(old.track);
      if (track) await self.publishTrack(track, { source: kinds[slot] });
    },
  };
}
