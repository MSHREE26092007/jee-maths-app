import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import { Row } from "./db";
import { host } from "./studio";
const {
  LIVEKIT_URL: url,
  LIVEKIT_API_KEY: key,
  LIVEKIT_API_SECRET: secret,
} = process.env;
export const conference = !!(url && key && secret);
const sources = (speak: boolean, teacher = false) => [
  TrackSource.CAMERA,
  ...(speak ? [TrackSource.MICROPHONE] : []),
  ...(teacher ? [TrackSource.SCREEN_SHARE] : []),
];
export async function ticket(r: Row, u: Row) {
  if (!conference) return {};
  const token = new AccessToken(key, secret, {
    identity: u.id,
    name: u.name,
    ttl: 60,
  });
  token.addGrant({
    roomJoin: true,
    room: r.id,
    canSubscribe: true,
    canPublish: true,
    canPublishData: false,
    canPublishSources: sources(r.members[u.id].speak, host(r, u)),
  });
  return { url, token: await token.toJwt() };
}
export async function moderate(r: Row, b: Row) {
  if (!conference) return;
  const service = new RoomServiceClient(
    url.replace(/^ws/, "http"),
    key,
    secret,
  );
  try {
    if (b.act === "end") await service.deleteRoom(r.id);
    if (b.act === "remove" || b.act === "unenroll")
      await service.removeParticipant(r.id, b.target);
    if (b.act === "mute" || b.act === "speak") {
      const people = await service.listParticipants(r.id);
      await Promise.all(
        people
          .filter(
            (x) =>
              x.identity !== r.owner &&
              (b.act === "mute" || x.identity === b.target),
          )
          .map((x) =>
            service.updateParticipant(r.id, x.identity, {
              permission: {
                canSubscribe: true,
                canPublish: true,
                canPublishData: false,
                canPublishSources: sources(b.act === "speak" && !!b.value),
              },
            }),
          ),
      );
    }
  } catch (e) {
    if (e?.code !== "not_found")
      return "Check LiveKit moderation. The media server did not confirm this change.";
  }
}
