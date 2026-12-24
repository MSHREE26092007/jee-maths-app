import { test, expect, spyOn } from "bun:test";
import * as db from "../src/lib/db";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/tutor/route";

test("tutor enforces access, rejects invalid media, and validates provider output", async () => {
  const session = spyOn(db, "pageSession").mockResolvedValue({ me: null });
  const account = { id: "student" };
  const write = spyOn(db, "mutateDb").mockImplementation((fn) =>
    fn({
      users: [account],
      sessions: [{ id: "token", userId: "student", until: Date.now() + 60000 }],
    }),
  );
  const key = process.env.OPENAI_API_KEY;
  const fetcher = spyOn(globalThis, "fetch").mockRejectedValue(
    Error("must not contact external service"),
  );
  const send = (data = { question: "test" }) => {
    const body = JSON.stringify(data);
    return POST(
      new NextRequest("http://localhost/api/tutor", {
        method: "POST",
        headers: {
          cookie: "session=token",
          "content-type": "application/json",
          "content-length": String(body.length),
        },
        body,
      }),
    );
  };
  try {
    expect((await send()).status).toBe(401);
    session.mockResolvedValue({ me: account });
    delete process.env.OPENAI_API_KEY;
    expect((await send()).status).toBe(503);
    process.env.OPENAI_API_KEY = "unit-test";
    expect((await send({ image: "https://invalid.example" })).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    const reply = (lesson) =>
      Response.json({
        choices: [{ message: { content: JSON.stringify(lesson) } }],
      });
    fetcher.mockResolvedValueOnce(reply({ steps: [] }));
    expect((await send()).status).toBe(502);
    account.tutorTimes = [];
    const fixture = {
      concept: "test",
      formula: "test",
      steps: ["test"],
      answer: "test",
      topic: "None",
      a: 1,
      b: 0,
      c: 0,
    };
    fetcher.mockResolvedValueOnce(reply(fixture));
    const response = await send({
      image: "data:image/jpeg;base64,/9j/AAAA",
      question: "test",
      history: ["earlier turn"],
    });
    expect(await response.json()).toEqual(fixture);
    const payload = JSON.parse(fetcher.mock.calls.at(-1)[1].body);
    expect(payload.messages[1].content[0].text).toContain("earlier turn");
    expect(payload.messages[1].content[1].type).toBe("image_url");
    expect((await send()).status).toBe(429);
  } finally {
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    session.mockRestore();
    write.mockRestore();
    fetcher.mockRestore();
  }
});
