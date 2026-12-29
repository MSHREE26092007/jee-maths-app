"""Run after bun run build with Python Playwright and Chromium installed."""

import os, secrets, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

password = secrets.token_urlsafe(18)


def run(b):
    def page():
        p = b.new_context(base_url=root).new_page()
        p.context.grant_permissions(["camera", "microphone"], origin=root)
        p.add_init_script("""window.pcs=[];
        window.RTCPeerConnection=class extends RTCPeerConnection{
         constructor(config){
          super(sessionStorage.getItem("testNoRoute")?{iceTransportPolicy:"relay",iceServers:[]}:config)
          window.pcs.push(this)
         }
        }""")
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
                .filter(has=a.locator("p").filter(has_text=name + "@test.local"))
            )
            card.locator("select").select_option(name)
            if name == "parent":
                card.locator("[name=email]").fill("student@test.local")
            card.locator("button").click()
            a.wait_for_load_state()
    a.reload()
    roster = a.locator(".card").filter(has_text="teacher@test.local")
    roster.get_by_label("Student QA", exact=False).check()
    roster.get_by_role("button", name="Save assignments").click()
    a.wait_for_url("**/admin?assigned=1")
    f = login("teacher")
    s = login("student")
    f.goto("/teacher/toolkit?tab=Class")
    f.fill("[name=title]", "Live QA")
    f.check("[name=roster]")
    f.select_option("[name=waiting]","open")
    f.click("button")
    f.wait_for_url("**/live")
    s.goto("/live")
    for tab in [f, s]:
        tab.click("text=Live QA")
        tab.get_by_role("button", name="Start class" if tab==f else "Join class",exact=True).click()
        tab.wait_for_selector("canvas")
        tab.on("pageerror", lambda error: print("JS error", error))
        expect(tab.locator(".chip")).to_have_text("Live")
    f.get_by_text("People",exact=True).click()
    f.get_by_text("Invite to speak",exact=True).click()
    f.get_by_text("Allow drawing",exact=True).click()
    f.get_by_text("Chat",exact=True).click()
    s.get_by_label("Drawing tool").wait_for()
    assert s.url == f.url
    room = s.url.split("/")[-1]
    expect(s.get_by_role("button", name="Share screen")).to_have_count(0)
    for kind in ["clear", "frame", "media", "signal"]:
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
        receiver.get_by_role("button",name="Enter studio" if receiver==f else "Join class",exact=True).click()
        receiver.wait_for_function(ink)
        f.click("button[aria-label=Clear]")
        for tab in [s, f]:
            tab.wait_for_function(ink.replace("=> document", "=> !document"))

    def click(tab, name):
        tab.get_by_role("button", name=name, exact=True).click()

    def media(tab):
        tab.wait_for_function("""async()=>{
          const pc=pcs.find(p=>p.connectionState==='connected')
          if(!pc)return false
          const reports=[...(await pc.getStats()).values()].filter(r=>r.type==='inbound-rtp')
          return reports.some(r=>r.kind==='audio'&&r.totalAudioEnergy>0&&r.packetsReceived>5)&&reports.some(r=>r.kind==='video'&&r.framesDecoded>6)
        }""")
        tab.wait_for_function("""()=>{
          const v=document.querySelector('video[aria-label$="QA camera"]')
          const a=document.querySelector('video[aria-label$="QA audio"]')
          return v?.videoWidth>0&&!v.paused&&a&&!a.muted&&!a.paused&&a.currentTime>0
        }""")

    # Force an unroutable connection, restore the real configuration and retry.
    s.evaluate("sessionStorage.setItem('testNoRoute','1')")
    s.reload()
    s.get_by_role("button",name="Join class",exact=True).click()
    expect(s.get_by_text("Retry connection")).to_be_visible(timeout=18000)
    expect(s.locator(".call [role=alert]")).to_contain_text("No media connection is available")
    expect(s.locator(".call [role=alert]")).to_contain_text("TURN relay")
    s.evaluate("sessionStorage.removeItem('testNoRoute')")
    click(s, "Retry connection")
    print("Retry after unavailable media route")
    for tab in [f, s]:
        expect(tab.locator(".tiles")).to_contain_text("Muted", timeout=12000)
        assert tab.locator("video").count() == 0
    for tab in [f, s]:
        click(tab, "Unmute")
        click(tab, "Camera on")
    for tab in [s, f]:
        media(tab)
    print("Bidirectional audio energy, camera decoding and playback verified")
    for sender, receiver in [(s, f), (f, s)]:
        click(sender, "Mute")
        click(sender, "Camera off")
        expect(
            receiver.locator(
                'video[aria-label$="QA audio"],video[aria-label$="QA camera"]'
            )
        ).to_have_count(0)
        assert sender.evaluate(
            "pcs.filter(p=>p.connectionState==='connected').every(p=>p.getSenders().every(s=>!s.track||s.track.readyState==='ended'))"
        )
        click(sender, "Unmute")
        click(sender, "Camera on")
        media(receiver)
    print("Both directions stopped and resumed")
    source = f.context.new_page()
    source.set_content("<title>ApexCaptureQA</title><body style='background:red'>")
    f.bring_to_front()

    def color(idx):
        s.wait_for_function(
            """idx=>{
            const i=document.querySelector('video[aria-label="Shared screen"]')
            if(!i?.videoWidth)return false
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
    image = s.locator('video[aria-label="Shared screen"]')
    source.evaluate(
        """()=>{let i=0;setInterval(()=>{document.body.style.background='hsl('+ ++i*8 +' 100% 50%)'},25)}"""
    )
    source.bring_to_front()
    start_frames = image.evaluate("v=>v.getVideoPlaybackQuality().totalVideoFrames")
    s.wait_for_timeout(3000)
    fps = (
        image.evaluate("v=>v.getVideoPlaybackQuality().totalVideoFrames") - start_frames
    ) / 3
    print("Student screen fps", fps)
    assert fps > 8
    media(s)
    media(f)
    source.set_content("<title>ApexCaptureQA</title><body style='background:blue'>")
    f.bring_to_front()
    f.click("text=Stop sharing")
    expect(image).to_have_count(0)
    f.click("text=Share screen")
    color(2)
    # Rejoin while sharing and send a chat alongside the stream.
    s.reload()
    s.get_by_role("button",name="Join class",exact=True).click()
    color(2)
    media(s)
    expect(s.get_by_role("log")).to_contain_text("Go ahead")
    s.fill("[name=text]", "Screen visible")
    s.click("text=Send")
    expect(f.get_by_role("log")).to_contain_text("Screen visible")
    assert "peers" not in s.request.get("/api/live?room=board").json()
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
    s.get_by_role("button",name="Join class",exact=True).click()
    expect(s.locator(".chip")).to_have_text("Live")
    expect(image).to_have_count(0)
    expect(s.get_by_role("button", name="Unmute", exact=True)).to_be_enabled()
    with s.expect_request(
        lambda r: r.method == "POST"
        and r.url.endswith("/api/live")
        and r.post_data_json.get("kind") == "leave"
    ) as departure:
        s.get_by_role("link", name="Leave", exact=True).click()
    assert departure.value.post_data_json["room"] == room
    assert departure.value.post_data_json["from"]
    s.wait_for_url("**/live")
    saved = (cwd / ".data/db.json").read_text()
    assert all(k not in saved for k in ["data:image/jpeg", "a=ice-ufrag", "candidate:"])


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
                os.environ,
                LIVEKIT_URL="",
                DATABASE_URL="",
                POSTGRES_URL="",
                VERCEL="",
                STUN_URL="",
                ADMIN_EMAIL="admin@test.local",
                ADMIN_PASSWORD=password,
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
                            "--use-fake-device-for-media-stream",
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
