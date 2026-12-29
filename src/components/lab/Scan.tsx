"use client";
import { useEffect, useState } from "react";

export async function recognize(data: string, rotation: number) {
  const image = new Image();
  image.src = data;
  await image.decode();
  const canvas = document.createElement("canvas");
  const swap = rotation % 180 !== 0;
  const scale = Math.min(2, 2000 / Math.max(image.width, image.height));
  canvas.width = Math.round(scale * (swap ? image.height : image.width));
  canvas.height = Math.round(scale * (swap ? image.width : image.height));
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.filter = "grayscale(1) contrast(1.55)";
  ctx.drawImage(
    image,
    (-image.width * scale) / 2,
    (-image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  );
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const base = location.origin + "/ocr/";
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base,
    workerBlobURL: false,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const first = (await worker.recognize(canvas)).data;
    let best = first;
    if (first.confidence < 80 || !first.text.trim()) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const other = (await worker.recognize(canvas)).data;
      if (
        other.confidence > first.confidence &&
        other.text.trim().length >= first.text.trim().length * 0.6
      )
        best = other;
    }
    return {
      text: best.text
        .trim()
        .replace(/\n{2,}/g, "\n")
        .replace(/[−–]/g, "-")
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/²/g, "^2")
        .replace(/³/g, "^3"),
      weak: best.confidence < 80,
    };
  } finally {
    await worker.terminate();
  }
}
export default function Scan({
  photo,
  working,
  limit,
  accept,
  close,
}: {
  photo: string;
  working: boolean;
  limit: number;
  accept: (text: string) => void;
  close: () => void;
}) {
  const [text, write] = useState(""),
    [rotation, rotate] = useState(0),
    [busy, wait] = useState(true),
    [weak, caution] = useState(false),
    [fail, error] = useState(false);
  useEffect(() => {
    let active = true;
    wait(true);
    error(false);
    recognize(photo, rotation)
      .then((r) => {
        if (active) {
          write(r.text);
          caution(r.weak);
        }
      })
      .catch(() => {
        if (active) error(true);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [rotation, photo]);
  return (
    <div className="scan-review stack">
      <b>Review scanned {working ? "working" : "question"}</b>
      <div
        style={{
          display: "grid",
          placeItems: "center",
          overflow: "hidden",
          background: "white",
          borderRadius: 8,
          height: 234,
        }}
      >
        <img
          alt="Scan preview"
          src={photo}
          style={{
            transform: "rotate(" + rotation + "deg)",
            maxHeight: 225,
            maxWidth: rotation % 180 ? "min(220px,100%)" : "100%",
            objectFit: "contain",
          }}
        />
      </div>
      <small role="status">
        {busy
          ? "Reading on this device…"
          : fail
            ? "Couldn’t read the image. Type what you see below."
            : weak || !text.trim()
              ? "Low confidence. Check each line against the photo."
              : "Check exponents, brackets and signs before using this text."}
      </small>
      <textarea
        aria-label="Correct scanned text"
        rows={5}
        value={text}
        disabled={busy}
        onChange={(e) => write(e.target.value)}
      />
      {text.length > limit && (
        <small>Shorten the text to {limit} characters or fewer.</small>
      )}
      <div className="row">
        <button
          type="button"
          disabled={busy || !text.trim() || text.length > limit}
          onClick={() => accept(text.trim())}
        >
          Use reviewed text
        </button>
        <button
          type="button"
          disabled={busy}
          className="glass"
          onClick={() => rotate((rotation + 90) % 360)}
        >
          Rotate & rescan
        </button>
        <button className="glass" type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </div>
  );
}
