import { test, expect, spyOn } from "bun:test";
import * as db from "../src/lib/db";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/tutor/route";

test("tutor enforces access, rejects invalid media, and validates provider output", async () => {
  const session = spyOn(db, "pageSession").mockResolvedValue({ me: null });
  const account = { id: "student", role: "student" };
  const write = spyOn(db, "mutateDb").mockImplementation((fn) =>
    fn({
      users: [account],
      sessions: [{ id: "token", userId: "student", until: Date.now() + 60000 }],
    }),
  );
  const key = process.env.GEMINI_API_KEY;
  const computeKey = process.env.TUTOR_COMPUTE_KEY;
  const fetcher = spyOn(globalThis, "fetch").mockRejectedValue(
    Error("must not contact external service"),
  );
  const send = (data = { question: "test" }) => {
    const body = JSON.stringify({ adultConfirmed: true, ...data });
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
    delete process.env.GEMINI_API_KEY;
    const first = await send({
      question: "Differentiate x² + 3x + 4 at x=5",
      adultConfirmed: false,
    });
    expect(first.status).toBe(200);
    expect((await first.json()).answer).toContain("13");
    account.tutorTimes = [Date.now()];
    expect((await send()).status).toBe(429);
    account.tutorTimes = [];
    process.env.GEMINI_API_KEY = "unit-test";
    const student = await send({
      question: "Solve x²-5x+6=0",
      adultConfirmed: true,
    });
    expect(student.status).toBe(200);
    expect((await student.json()).answer).toContain("x=3");
    expect(
      (await send({ image: "data:image/jpeg;base64,/9j/AAAA" })).status,
    ).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    account.tutorTimes = [];
    account.role = "teacher";
    expect(
      (await send({ adultConfirmed: false, question: "test" })).status,
    ).toBe(403);
    expect((await send({ image: "https://invalid.example" })).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    const reply = (lesson) =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                { thought: true, text: "ignore" },
                { text: JSON.stringify(lesson) },
              ],
            },
          },
        ],
      });
    fetcher.mockResolvedValueOnce(reply({ steps: [] }));
    expect((await send()).status).toBe(502);
    account.tutorTimes = [];
    expect(
      JSON.parse(fetcher.mock.calls[0][1].body).contents[0].parts,
    ).toHaveLength(1);
    for (const [result, expected] of [
      [new Response("unit-test", { status: 429 }), 429],
      [new Response("unit-test", { status: 403 }), 502],
      [Response.json({ promptFeedback: { blockReason: "SAFETY" } }), 422],
      [Response.json({ candidates: [{ finishReason: "MAX_TOKENS" }] }), 502],
    ]) {
      fetcher.mockResolvedValueOnce(result);
      const res = await send();
      expect(res.status).toBe(expected);
      expect(await res.text()).not.toContain("unit-test");
      account.tutorTimes = [];
    }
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
    const [url, options] = fetcher.mock.calls.at(-1);
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(options.headers["x-goog-api-key"]).toBe("unit-test");
    expect(options.body).not.toContain("unit-test");
    const payload = JSON.parse(options.body);
    expect(payload.contents[0].parts[0].inlineData).toEqual({
      mimeType: "image/jpeg",
      data: "/9j/AAAA",
    });
    expect(JSON.parse(payload.contents[0].parts[1].text)).toEqual({
      history: ["earlier turn"],
      question: "test",
    });
    expect(payload.generationConfig.responseMimeType).toBe("application/json");
    expect(payload.generationConfig.responseJsonSchema.required.sort()).toEqual(
      Object.keys(fixture).sort(),
    );
    expect((await send()).status).toBe(429);

    account.role = "student";
    account.tutorTimes = [];
    process.env.TUTOR_COMPUTE_KEY = "private-worker-key";
    const generated = {
      ...fixture,
      source: "generated",
      steps: ["First calculation", "Check the result"],
    };
    const question = "A right triangle has legs 8 and 15. Find its hypotenuse.";
    fetcher
      .mockResolvedValueOnce(Response.json(null, { status: 422 }))
      .mockResolvedValueOnce(Response.json(generated));
    const studentAnswer = await send({ question });
    expect(studentAnswer.status).toBe(200);
    expect(await studentAnswer.json()).toEqual(generated);
    const [symbolic, model] = fetcher.mock.calls.slice(-2);
    expect(symbolic[0]).toEndWith("/api/compute");
    expect(model[0]).toEndWith("/api/explain");
    expect(model[1].headers.authorization).toBe("Bearer private-worker-key");
    expect(model[1].redirect).toBe("error");
    expect(JSON.parse(model[1].body)).toEqual({ question });
    account.tutorTimes = [];
    fetcher
      .mockResolvedValueOnce(Response.json(null, { status: 422 }))
      .mockResolvedValueOnce(Response.json({ ...generated, steps: [] }));
    expect((await send({ question })).status).toBe(503);
  } finally {
    if (computeKey === undefined) delete process.env.TUTOR_COMPUTE_KEY;
    else process.env.TUTOR_COMPUTE_KEY = computeKey;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    session.mockRestore();
    write.mockRestore();
    fetcher.mockRestore();
  }
}, 30000);
