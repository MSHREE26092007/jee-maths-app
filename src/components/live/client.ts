export type Member = {
  id: string;
  name: string;
  first?: number;
  seen?: number;
  seconds: number;
  visits: number;
  present: boolean;
  waiting: boolean;
  removed: boolean;
  draw: boolean;
  speak: boolean;
};
export type Recording = {
  chapters?: { seconds: number; title: string }[];
  id: string;
  started: number;
  done?: number;
  updated: number;
  size: number;
};
export type Poll = {
  id: string;
  title: string;
  chapter: string;
  options: string[];
  until: number;
  answer?: number;
  choice?: number;
  total: number;
  counts?: number[];
};
export type Message = {
  id: string;
  name: string;
  text: string;
  teacher?: boolean;
};
export type State = {
  groups?: { id: string; title: string }[];
  parent?: string;
  pulse?: string;
  counts?: number[];
  joined: boolean;
  ended?: number;
  started?: number;
  locked: boolean;
  waiting: boolean;
  removed: boolean;
  replaced: boolean;
  recording: boolean;
  serverTime: number;
  seconds: number;
  canSpeak: boolean;
  canDraw: boolean;
  speakers: string[];
  conference: boolean;
  people?: Member[];
  notes: string;
  page: number;
  pages: number;
  records: Recording[];
  lines?: Message[];
  reactions: { at: number; name: string; text: string }[];
  doubts: {
    id: string;
    name: string;
    text: string;
    image?: string;
    private: boolean;
    reply?: string;
    seconds?: number;
    record?: string;
    anonymous?: boolean;
  }[];
  polls: Poll[];
  leaders: { name: string; score: number }[];
  warning?: string;
};
export type Act = (act: string, extra?: object) => Promise<boolean>;
export type Session = {
  room: string;
  teacher: boolean;
  userId: string;
  tab: string;
  title: string;
  state: State;
  act: Act;
  warn: (s: string) => void;
};
export const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, Math.floor(n % 60)]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export const date = (ms: number) =>
  new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }) + " IST";
export const endpoint = (room: string) =>
  "/api/studio?room=" + encodeURIComponent(room);
export const file = (room: string, id: string) =>
  endpoint(room) + "&file=" + encodeURIComponent(id);
export async function request(room: string, params = "", data?: object) {
  const res = await fetch(endpoint(room) + params, {
    cache: "no-store",
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          keepalive: true,
        }
      : {}),
  });
  const out = await res.json();
  if (!res.ok) throw Error(out.error || "Could not connect");
  return out;
}
export async function upload(s: Session, blob: Blob, params: string) {
  const res = await fetch(endpoint(s.room) + "&tab=" + s.tab + params, {
    method: "POST",
    headers: {
      "Content-Type":
        blob.type === "image/jpeg" ? "image/jpeg" : "application/octet-stream",
    },
    body: blob,
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Upload failed");
  return result.id;
}
export async function imageBlob(
  source: CanvasImageSource,
  width: number,
  height: number,
) {
  const c = document.createElement("canvas"),
    scale = Math.min(1, 1600 / Math.max(width, height));
  c.width = width * scale;
  c.height = height * scale;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) =>
        b && b.size < 2000000 ? resolve(b) : reject(Error("Image too large")),
      "image/jpeg",
      0.84,
    ),
  );
}
export async function photo(f: File) {
  if (!f || f.size > 16000000) throw Error("Choose an image below 16 MB");
  const bitmap = await createImageBitmap(f);
  try {
    return await imageBlob(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
export function download(name: string, value: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
