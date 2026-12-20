"""Run after bun run build with Python Playwright and Chromium installed."""

import os, secrets, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

password = secrets.token_urlsafe(18)


def run(b):
    def page():
        p = b.new_context(base_url=root).new_page()
        p.set_default_timeout(12000)
        return p

    def login(role):
        p = page()
        p.goto("/login")
        p.fill("[name=email]", role + "@test.local")
        p.fill("[name=password]", password)
        p.click("button")
        p.wait_for_url("**/" + ("student" if role == "other" else role))
        return p

    a = login("admin")
    for name in ["student", "teacher"]:
        p = page()
        p.goto("/enroll")
        p.fill("[name=name]", name.capitalize() + " QA")
        p.fill("[name=email]", name + "@test.local")
        p.fill("[name=password]", password)
        p.click("button")
        p.wait_for_url("**/student")
        p.close()
        if name in ["teacher", "parent"]:
            a.reload()
            card = (
                a.locator(".card")
                .filter(has=a.locator("select"))
                .filter(has_text=name + "@test.local")
            )
            card.locator("select").select_option(name)
            if name == "parent":
                card.locator("[name=email]").fill("student@test.local")
            card.locator("button").click()
            a.wait_for_load_state()
    f = login("teacher")
    s = login("student")
    f.goto("/teacher/toolkit?tab=Class")
    f.fill("[name=title]", "Live QA")
    f.click("button")
    f.wait_for_url("**/live")
    s.goto("/live")
    for tab in [s, f]:
        tab.click("text=Live QA")
        tab.wait_for_selector("canvas")
        tab.on("pageerror", lambda error: print("JS error", error))
        expect(tab.locator(".chip")).to_have_text("Live")
    assert s.url == f.url
    room = s.url.split("/")[-1]
    for kind in ["clear", "frame"]:
        assert not s.request.post(
            "/api/live",
            data=dict(
                action="message", room=room, kind=kind, text="x", shareId="student"
            ),
        ).ok
    for sender, receiver, text in [(s, f, "Can I try?"), (f, s, "Go ahead")]:
        start = time.monotonic()
        sender.fill("[name=text]", text)
        sender.click("text=Send")
        expect(receiver.locator("main")).to_contain_text(text)
        print("chat", round(time.monotonic() - start, 2))
    s.click("text=Raise hand")
    expect(f.locator("main")).to_contain_text("Raised hands (1)")
    f.click("text=Acknowledge")
    expect(s.get_by_role("button", name="Raise hand")).to_be_visible()
    s.click("text=Raise hand")
    expect(f.locator("main")).to_contain_text("Raised hands (1)")
    s.click("text=Lower hand")
    expect(f.locator("main")).not_to_contain_text("Raised hands")
    print("hand raised, acknowledged and lowered")
    ink = "() => document.querySelector('canvas').getContext('2d').getImageData(0,0,900,500).data.some(x=>x)"
    for sender, receiver in [(f, s), (s, f)]:
        rect = sender.locator("canvas").bounding_box()
        sender.mouse.move(rect["x"] + 15, rect["y"] + 40)
        start = time.monotonic()
        sender.mouse.down()
        sender.mouse.move(rect["x"] + 180, rect["y"] + 40, steps=6)
        receiver.wait_for_function(ink, timeout=2000)
        print("stroke before release", round(time.monotonic() - start, 2))
        sender.mouse.up()
        sender.wait_for_timeout(180)
        receiver.reload()
        receiver.wait_for_function(ink)
        f.click("button[aria-label=Clear]")
        for tab in [s, f]:
            tab.wait_for_function(ink.replace("=> document", "=> !document"))
    source = f.context.new_page()
    source.set_content("<title>ApexCaptureQA</title><body style='background:red'>")
    f.bring_to_front()

    def color(idx):
        s.wait_for_function(
            """idx=>{
            const i=document.querySelector('img[alt="Shared screen"]')
            if(!i?.naturalWidth)return false
            const c=document.createElement('canvas').getContext('2d')
            c.drawImage(i,0,0,1,1)
            const p=c.getImageData(0,0,1,1).data
            return p[idx]>220 && p[1]<40
        }""",
            arg=idx,
            timeout=7500,
        )

    f.click("text=Share screen")
    color(0)
    start = time.monotonic()
    source.evaluate("document.body.style.background='blue'")
    color(2)
    print("screen colour change", round(time.monotonic() - start, 2))
    image = s.get_by_alt_text("Shared screen")
    f.click("text=Stop sharing")
    expect(image).to_have_count(0)
    f.click("text=Share screen")
    color(2)
    # Rejoin while sharing and send a chat alongside the stream.
    s.reload()
    color(2)
    expect(s.get_by_role("log")).to_contain_text("Go ahead")
    s.fill("[name=text]", "Screen visible")
    s.click("text=Send")
    expect(f.get_by_role("log")).to_contain_text("Screen visible")
    assert not s.request.get("/api/live?room=board").json()["frame"]
    source.close()
    expect(image).to_have_count(0, timeout=6000)
    expect(f.get_by_role("button", name="Share screen")).to_be_visible()
    source = f.context.new_page()
    source.set_content("<title>ApexCaptureQA</title><body style='background:red'>")
    f.bring_to_front()
    f.click("text=Share screen")
    color(0)
    f.close()
    expect(image).to_have_count(0, timeout=6000)
    print("stop, restart and close passed")
    s.reload()
    expect(s.locator(".chip")).to_have_text("Live")
    expect(image).to_have_count(0)
    assert "data:image/jpeg" not in (cwd / ".data/db.json").read_text()


if __name__ == "__main__":
    repo = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(dir=repo.parent) as tmp:
        cwd = Path(tmp)
        shutil.copytree(
            repo / ".next", cwd / ".next", ignore=shutil.ignore_patterns("cache")
        )
        for name in ["node_modules", "public", "next.config.js", "package.json"]:
            (cwd / name).symlink_to(repo / name)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        root = f"http://127.0.0.1:{port}"
        server = subprocess.Popen(
            [
                "node",
                "node_modules/next/dist/bin/next",
                "start",
                "-H",
                "127.0.0.1",
                "-p",
                str(port),
            ],
            cwd=cwd,
            env=dict(
                os.environ, ADMIN_EMAIL="admin@test.local", ADMIN_PASSWORD=password
            ),
        )
        try:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError("Test server failed")
                with socket.socket() as probe:
                    if not probe.connect_ex(("127.0.0.1", port)):
                        break
                time.sleep(0.1)
            with sync_playwright() as w:
                run(
                    w.chromium.launch(
                        executable_path=shutil.which("chromium"),
                        args=[
                            "--auto-select-tab-capture-source-by-title=ApexCaptureQA",
                            "--enable-usermedia-screen-capturing",
                            "--disable-background-timer-throttling",
                        ],
                    )
                )
            print("Classroom check finished")
        finally:
            server.terminate()
            server.wait(timeout=10)
