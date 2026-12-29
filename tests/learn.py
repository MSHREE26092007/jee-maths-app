"""Production-build smoke test using only disposable accounts and local storage."""

import os, sys, secrets, tempfile, threading, shutil, socket, subprocess, time
from http.server import ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo))
from api.compute import handler

password = secrets.token_urlsafe(20)
expect.set_options(timeout=25000)


def run(browser, base):
    def page(width=1260):
        p = browser.new_context(
            base_url=base, viewport={"width": width, "height": 875}
        ).new_page()
        p.on("pageerror", lambda error: print("PAGE ERROR", str(error)[:160]))
        p.set_default_timeout(30000)
        return p

    def post(p, route="/api/study", **data):
        r = p.request.post(route, data=data)
        assert r.ok, (r.status, r.text()[:160])
        return r.json()

    def button(p, label):
        p.get_by_role("button", name=label, exact=True).first.click()

    def shot(p, name):
        if os.environ.get("EDU_SCREENSHOTS"):
            p.screenshot(
                path=os.path.join(os.environ["EDU_SCREENSHOTS"], name + ".png")
            )

    archive = page(390)
    archive.goto("/pyq")
    expect(archive.locator(".pq-chapter")).to_have_count(33)
    archive.locator(".pq-info summary").click()
    expect(archive.locator(".pq-info")).to_contain_text("22 of 30 questions available")
    archive.locator(".pq-info summary").click()
    shot(archive, "archive")
    archive.get_by_role("combobox", name="Progress").select_option("Review only")
    expect(archive.locator(".pq-bar")).to_contain_text("38 questions")
    archive.locator(".pq-chapter").first.click()
    expect(archive.get_by_role("button", name="Check answer")).to_have_count(0)
    button(archive, "Full solution")
    expect(archive.locator(".pq-decision")).to_be_visible()
    archive.goto("/pyq?q=1l5vz59za")
    archive.locator(".pq-options button").nth(1).click()
    button(archive, "Check answer")
    expect(archive.locator(".pq-good")).to_be_visible()
    button(archive, "Full solution")
    expect(archive.locator(".pq-check")).to_be_visible()
    archive.goto("/pyq")
    expect(archive.locator(".pq-chapter")).to_have_count(33)
    assert archive.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    button(archive, "JEE Main")
    archive.get_by_role("combobox",name="Year").select_option("2025")
    archive.get_by_label("Chapter or topic").fill("3D")
    archive.locator(".pq-chapter").first.click()
    expect(archive.locator(".pq-meta")).to_contain_text("2025")
    expect(archive.locator(".pq-meta")).to_contain_text("Main")
    button(archive,"Save question")
    button(archive,"Next question")
    button(archive,"All chapters")
    archive.get_by_role("combobox",name="Progress").select_option("Saved")
    expect(archive.locator(".pq-chapter")).to_have_count(1)
    archive.goto("/pyq?q=FxrHLpBJBnUdwvlp1iuzC")
    expect(archive.locator(".pq-figure")).to_have_count(0)
    archive.locator(".pq-options button").nth(2).click()
    button(archive,"Check answer")
    expect(archive.locator(".pq-good")).to_be_visible()
    button(archive,"Show first step")
    archive.wait_for_function("document.querySelector('.pq-figure img')?.naturalWidth > 0")
    assert archive.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    shot(archive, "figure")
    archive.goto("/pyq?q=jm20150411s1q89")
    archive.locator(".pq-options button").nth(3).click()
    button(archive,"Check answer")
    expect(archive.locator(".pq-good")).to_be_visible()
    archive.goto("/pyq?q=mp9u5cn0")
    expect(archive.locator(".pq-options button")).to_have_count(4)
    for i in [3,0]:
        archive.locator(".pq-options button").nth(i).click()
    button(archive,"Check answer")
    expect(archive.locator(".pq-good")).to_be_visible()
    button(archive,"Show first step")
    expect(archive.locator(".pq-step")).to_have_count(1)
    button(archive,"Full solution")
    expect(archive.locator(".pq-step")).to_have_count(9)
    assert archive.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    shot(archive,"worked")
    archive.set_viewport_size({"width":1320,"height":960})
    archive.goto("/pyq?q=mp9uchft")
    archive.get_by_label("Numerical answer",exact=True).fill("5")
    button(archive,"Check answer")
    expect(archive.locator(".pq-good")).to_be_visible()
    archive.goto("/pyq?q=ml8t8kya")
    expect(archive.get_by_text("Unscored · review only",exact=False)).to_be_visible()
    assert archive.get_by_role("button",name="Check answer").count()==0
    archive.goto("/pyq")
    expect(archive.locator(".pq-chapter")).to_have_count(33)
    shot(archive,"archive-wide")
    print("Guest chapter filters, saved questions, multiple answers, step reveal and numerical checks passed")

    a, t, s, g = page(), page(), page(390), page()
    post(a, action="login", email="admin@test.local", password=password)
    for p, name in [(t, "teacher"), (s, "student"), (g, "guardian")]:
        post(
            p,
            action="enroll",
            name=name.title(),
            email=name + "@test.local",
            password=password,
        )
    a.goto("/admin")
    for p, name, role in [(t, "teacher", "teacher"), (g, "guardian", "parent")]:
        panel = (
            a.locator(".card")
            .filter(has=a.locator("select"))
            .filter(has=a.locator("p").filter(has_text=name + "@test.local"))
        )
        post(
            a,
            action="role",
            role=role,
            id=panel.locator("[name=id]").input_value(),
            email="student@test.local",
        )
        if role == "teacher":
            student = a.locator(".card").filter(has_text="student@test.local").first
            post(a, action="assignStudents", id=panel.locator("[name=id]").input_value(),
                 ids=[student.locator("[name=id]").input_value()])
        post(p, action="login", email=name + "@test.local", password=password)
    print("Isolated accounts ready")
    s.goto("/learn")
    expect(s.get_by_text("Your next five questions")).to_be_visible()
    shot(s, "mobile")
    assert s.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    s.set_viewport_size(dict(width=1300, height=920))
    shot(s, "desktop")
    button(s, "Generate a new set")
    expect(s.get_by_text("Question palette")).to_be_visible()
    s.get_by_placeholder("Enter an integer or decimal").fill("15")
    button(s, "Save & next")
    expect(s.get_by_text("Question 2", exact=False)).to_be_visible()
    s.once("dialog", lambda d: d.accept())
    button(s, "Submit paper")
    expect(s.get_by_text("marks ＋", exact=False)).to_be_visible()
    s.goto("/learn?tab=formula-cards")
    button(s, "Show formula")
    button(s, "Review tomorrow")
    expect(s.get_by_text("30 cards due")).to_be_visible()
    print("Graded practice, question navigation and formula recall ready")
    t.goto("/learn")
    t.get_by_placeholder("e.g. Weekend calculus").fill("Morning maths")
    button(t, "Create batch")
    t.get_by_label("Student name").fill("Student")
    t.get_by_label("Student email").fill("student@test.local")
    button(t, "Add assigned student")
    t.get_by_label("assign title").fill("Class work")
    t.get_by_placeholder("Instructions or questions").fill("Solve 2x = 8")
    t.locator("[name=due]").fill("2099-01-01")
    button(t, "Publish assignment")
    expect(t.get_by_text("Homework published.")).to_be_visible()
    s.goto("/learn?tab=homework")
    s.get_by_label("Solution and working").fill("x=4")
    button(s, "Submit homework")
    expect(s.get_by_text("Submitted ", exact=False)).to_be_visible()
    t.goto("/learn?tab=homework")
    t.get_by_text("Pending grade", exact=False).click()
    t.get_by_label("Score out of 100").fill("98")
    button(t, "Return grade")
    expect(t.get_by_text("98/100", exact=False)).to_be_visible()
    s.reload()
    expect(s.get_by_text("Grade · 98/100")).to_be_visible()
    g.goto("/learn")
    expect(g.get_by_text("Student", exact=True)).to_be_visible()
    assert (
        g.request.post(
            "/api/learn", data={"action": "paper", "unit": -1, "count": 2}
        ).status
        == 400
    )
    print("Batch assignment, submission, grading and scoped parent report ready")
    s.goto("/classroom?mode=doubt")
    box = s.get_by_label("Maths question")
    import base64
    photo = s.evaluate("""()=>{const c=document.createElement('canvas'); c.width=850;c.height=150;const g=c.getContext("2d");g.fillStyle="white";g.fillRect(0,0,850,150);g.fillStyle="black";g.font="52px Arial";g.fillText("Solve 2x + 3 = 11",45,96);return c.toDataURL().split(",")[1]}""")
    s.get_by_label("Upload image",exact=True).set_input_files(
        {"name":"problem.png","mimeType":"image/png","buffer":base64.b64decode(photo)})
    scan=s.get_by_label("Correct scanned text")
    expect(scan).to_be_enabled(timeout=50000)
    assert "Solve" in scan.input_value(),scan.input_value()[:50]
    scan.fill("Solve 2x+3=11")
    button(s,"Use reviewed text")
    expect(box).to_have_value("Solve 2x+3=11")
    print("Local maths scan, review and correction passed")

    s.get_by_label("Tutor mode").select_option("Hints")
    box.fill("Solve 2x+3=11")
    button(s, "Ask")
    expect(s.get_by_text("Next hint")).to_be_visible()
    assert s.locator(".tutor .result").count() == 0
    button(s, "Next hint")
    button(s, "Reveal solution")
    expect(s.locator(".tutor .result")).to_be_visible()
    s.get_by_text("Try a similar question").click()
    button(s, "Generate question")
    expect(s.get_by_text("Check practice answer")).to_be_visible()
    button(s, "New question")
    s.get_by_label("Tutor mode").select_option("Check my work")
    s.get_by_label("Explanation language").select_option("Hindi")
    s.get_by_label("Your steps").fill("2x=8\nx=5")
    box.fill("Solve 2x+3=11")
    s.get_by_text("Saved questions", exact=True).click()
    s.locator(".tutor-consent input").check()
    s.wait_for_timeout(2150)
    button(s, "Ask")
    expect(s.get_by_text("Line 2 · The equation changed", exact=False)).to_be_visible()
    expect(s.get_by_text("एक चर वाला रैखिक समीकरण")).to_be_visible()
    history = s.request.get("/api/learn?history=1").json()["items"]
    assert len(history) == 1 and history[0]["question"] == "Solve 2x+3=11"
    print("Hints, related exercises, Hindi, checking work and private history ready")
    s.goto("/learn?tab=offline")
    s.get_by_label("Save my notebook offline").check()
    s.get_by_label("New note").fill("Test revision")
    button(s, "Save note")
    expect(s.get_by_text("Test revision", exact=True)).to_be_visible()
    s.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    s.goto("/offline.html")
    expect(s.get_by_text("Test revision", exact=True)).to_be_visible()
    expect(s.locator("main details")).to_have_count(31)
    s.context.set_offline(True)
    s.reload()
    expect(s.locator("main details")).to_have_count(31)
    s.locator("textarea").fill("While offline")
    button(s, "Save on this device")
    expect(s.get_by_text("While offline", exact=False)).to_be_visible()
    s.context.set_offline(False)
    s.evaluate("syncNotes()")
    assert any(
        n["text"] == "While offline"
        for n in s.request.get("/api/learn").json()["notes"]
    )
    print("Offline formula sheet, saved notes and reconnect sync ready")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=repo.parent) as tmp:
        cwd = Path(tmp)
        shutil.copytree(
            repo / ".next", cwd / ".next", ignore=shutil.ignore_patterns("cache")
        )
        for name in [
            "node_modules",
            "public",
            "next.config.js",
            "package.json",
            ".tutor",
        ]:
            (cwd / name).symlink_to(repo / name)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        os.environ["TUTOR_COMPUTE_KEY"] = secrets.token_hex(32)
        worker = ThreadingHTTPServer(("127.0.0.1", 3291), handler)
        threading.Thread(target=worker.serve_forever, daemon=True).start()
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
                DATABASE_URL="",
                POSTGRES_URL="",
                VERCEL="",
                GEMINI_API_KEY="",
                ADMIN_EMAIL="admin@test.local",
                ADMIN_PASSWORD=password,
            ),
        )
        try:
            for _ in range(300):
                with socket.socket() as probe:
                    if not probe.connect_ex(("127.0.0.1", port)):
                        break
                time.sleep(0.1)
            with sync_playwright() as w:
                run(w.firefox.launch(), f"http://127.0.0.1:{port}")
        finally:
            worker.shutdown()
            worker.server_close()
            server.terminate()
            server.wait(timeout=10)
