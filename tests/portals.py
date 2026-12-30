"""Run after bun run build with Python Playwright and Chromium installed."""

import os, re, secrets, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

password = secrets.token_urlsafe(18)


def check_banner(page, label):
    link = page.locator(".study-link").get_by_role("link", name=label)
    expect(link).to_have_attribute("href", "/learn")

    def luminance(color):
        # Require an opaque surface so the banner gradient cannot reduce contrast.
        assert color.startswith("rgb("), color
        rgb = [int(x) / 255 for x in re.findall(r"\d+", color)]
        linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
        return sum(v * w for v, w in zip(linear, (0.2126, 0.7152, 0.0722)))

    def check_contrast():
        link.evaluate("el => Promise.all(el.getAnimations().map(a => a.finished))")
        colors = link.evaluate("""el => {
            const s = getComputedStyle(el);
            return [s.color, s.backgroundColor];
        }""")
        dark, light = sorted(map(luminance, colors))
        ratio = (light + 0.05) / (dark + 0.05)
        assert ratio >= 4.5, (label, colors, ratio)

    original = page.viewport_size
    for width in (1280, 320):
        page.set_viewport_size({"width": width, "height": 850})
        page.mouse.move(0, 0)
        check_contrast()
        box = link.bounding_box()
        assert box["height"] >= 44 and 0 <= box["x"] <= width - box["width"]
        link.hover()
        check_contrast()
        page.mouse.move(0, 0)
        link.focus()
        page.keyboard.press("Tab")
        page.keyboard.press("Shift+Tab")
        expect(link).to_be_focused()
        assert link.evaluate("el => parseFloat(getComputedStyle(el).outlineWidth) >= 2")
        check_contrast()
    page.set_viewport_size(original)


def run(b):
    def page():
        p = b.new_page(base_url=root)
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
    for name in ["student", "other", "teacher", "parent"]:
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
    p = login("parent")
    s = login("student")
    o = login("other")
    expect(p.locator("h2").first).to_have_text("Student QA")
    check_banner(s, "Open learning centre")
    check_banner(p, "View reports")

    def answer(tab, num):
        tab.goto("/practice")
        tab.fill("[name=answer]", str(num))
        tab.click("button")
        tab.wait_for_selector("text=Next question")

    answer(o, 2)
    answer(s, -100)
    expect(o.locator("main strong")).to_contain_text("Correct")
    expect(s.locator("main b").first).to_have_text("Quadratics")
    s.click("text=Next question")
    s.fill("[name=answer]", "8")
    s.click("button")
    expect(s.locator("main strong")).to_contain_text("Correct")
    for tab in [p, f, a]:
        expect(tab.locator("#activity")).to_contain_text(
            "Solved Trigonometry", timeout=18000
        )
    expect(p.locator(".grid3")).to_contain_text("1 mistake · 1 card")
    expect(p.locator(".grid3")).to_contain_text("Clear today's practice mistakes")
    expect(p.locator("#activity")).not_to_contain_text("Other QA")
    s.goto("/revise")
    s.click("button[value=good]")
    s.click("text=Reviewed")
    s.goto("/planner")
    s.fill("[name=title]", "Read vectors")
    s.click("text=Add task")
    s.locator(".card").filter(has_text="Read vectors").locator("button").click()
    s.goto("/tests")
    s.click("text=Start mock test")
    fields = s.locator("[type=number]")
    n = 2 + int(fields.first.get_attribute("name")) // 6
    fields.first.fill(str(n**3 - 3 * n if n % 2 == 0 else n + 1))
    fields.nth(1).fill("-50")
    s.click("text=Save progress")
    expect(fields.nth(1)).to_have_value("-50")
    s.click("text=Submit paper")
    expect(s.locator("main")).to_contain_text("Score · 3 / 48")
    expect(s.locator('a[href="/revise#mistakes"]')).to_have_text("1 mistake")
    expect(s.locator('a[href="/revise#flashcards"]')).to_have_text("1 new card")
    assert "Mock graded · 1 mistake<" in s.request.get("/notifications").text()
    assert "Review 1 mock mistake<" in s.request.get("/planner").text()
    assert o.request.get(s.url).status == 404
    s.goto("/student")
    for tab in [s, p, f, a]:
        feed = tab.locator("#activity")
        expect(feed).to_contain_text("Mock score 3/48", timeout=18000)
        for text in [
            "Incorrect answer · Quadratics",
            "Solved Trigonometry",
            "Reviewed mistake · Quadratics",
            "Reviewed flashcard · Quadratics",
            "Added task · Read vectors",
            "Completed task · Read vectors",
            "Started mixed mock test",
        ]:
            expect(feed).to_contain_text(text)
        if tab in [s, p, f]:
            expect(feed).not_to_contain_text("Other QA")
        if tab in [s, p]:
            expect(tab.locator(".grid3")).to_contain_text("2 / 15")
            expect(tab.locator(".grid3")).to_contain_text("1 mistake · 1 card")
            expect(tab.locator("main")).to_contain_text("50 XP")
        else:
            if tab == a:
                expect(feed).to_contain_text("Other QA")
            else:
                assert "Other QA" not in tab.request.get("/notifications").text()
                assert "Other QA" not in tab.request.get("/live").text()
                assert "Other QA" not in tab.request.get("/api/learn").text()
            expect(feed).not_to_contain_text("Teacher QA")
            assert "Mock score 3/48" in tab.request.get("/notifications").text()
    assert s.locator("#activity").inner_text() == p.locator("#activity").inner_text()
    for t in [s, p, f]:
        assert t.request.get("/admin", max_redirects=0).status == 307
    f.goto("/teacher/toolkit?tab=Announcement")
    f.fill("[name=title]", "Revision session")
    f.click("button")
    s.goto("/announcements")
    expect(s.locator("main")).to_contain_text("Revision session")
    assert "Revision session" not in o.request.get("/announcements").text()
    for t in [s, p, f, a]:
        t.goto("/profile")
        t.click("text=Log out")
        assert t.request.get("/dashboard", max_redirects=0).status == 307
        assert t.request.get("/api/live").status == 401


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
                DATABASE_URL="",
                POSTGRES_URL="",
                VERCEL="",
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
                run(w.chromium.launch(executable_path=shutil.which("chromium")))
            print("All four portal checks passed")
        finally:
            server.terminate()
            server.wait(timeout=10)
