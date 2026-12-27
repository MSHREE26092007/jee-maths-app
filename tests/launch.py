"""Interactive ApexJEE launch check. Sign in personally in the four browser windows."""

import argparse
import re
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ORIGIN = "https://apexjee-maths.vercel.app"
ROLES = ("student", "parent", "teacher", "admin")


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def check_portals(pages):
    for role, page in pages.items():
        page.locator("#activity").wait_for()
        check(page.url == ORIGIN + "/" + role, "Wrong portal for " + role)
        if role != "admin":
            result = page.request.get(ORIGIN + "/admin", max_redirects=0)
            check(
                result.status == 307
                and urlsplit(result.headers.get("location", "")).path == "/" + role,
                "Unexpected admin redirect for " + role,
            )
        print("Dashboard passed:", role)
    student = pages["student"]
    parent = pages["parent"]
    child = student.locator("main h2").first.inner_text().removeprefix("Hello, ")
    check(parent.locator("main h2").first.inner_text() == child, "Check parent link")
    check(
        student.locator("#activity").inner_text()
        == parent.locator("#activity").inner_text(),
        "Student and parent activities differ",
    )
    pages["teacher"].locator('a[href="/teacher/toolkit"]').first.wait_for()
    pages["admin"].get_by_text("Manage accounts", exact=True).wait_for()
    print("Parent and student activity match. Faculty and admin controls found.")


def check_media(pages, room):
    # Only allow direct peer connections in this check. Do not use paid relays.
    # Synthetic screen content avoids capturing a device desktop or login window.
    script = """
      window.checkPeers = [];
      window.RTCPeerConnection = class extends RTCPeerConnection {
        constructor(config) {
          const iceServers = (config.iceServers || []).filter(server =>
            [server.urls].flat().every(url => /^stuns?:/.test(url)));
          super({...config, iceServers});
          window.checkPeers.push(this);
        }
      };
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width=640; canvas.height=360;
        const ctx = canvas.getContext("2d");
        let frame=0;
        setInterval(()=>{
          ctx.fillStyle = frame++ % 2 ? "red" : "blue";
          ctx.fillRect(0,0,640,360);
        },200);
        return canvas.captureStream(10);
      };
    """
    faculty, student = pages["teacher"], pages["student"]
    for page in (faculty, student):
        page.add_init_script(script)
        page.goto(ORIGIN + room)
        if page==faculty:
            page.get_by_role("button",name=re.compile("^(Start class|Enter studio)$")).click()
        else:
            page.get_by_role("button",name="Join class",exact=True).click()
            faculty.get_by_role("button",name=re.compile("^People")).click()
            if not page.locator("canvas").count():
                try:
                    faculty.get_by_role("button",name="Admit",exact=True).click(timeout=7500)
                except Exception:
                    if not page.locator("canvas").count():
                        raise
            faculty.get_by_role("button",name="Invite to speak",exact=True).click()
        page.locator("canvas").wait_for()
        page.locator("main .chip").filter(has_text=re.compile("^Live$")).first.wait_for()
    for page in (faculty, student):
        page.wait_for_function(
            "checkPeers.length === 1 && checkPeers[0].connectionState === 'connected'"
        )
        check(page.locator(".tiles figure").count() == 1, "Unexpected attendance")
        for action in ("Unmute", "Camera on"):
            page.get_by_role("button", name=action, exact=True).click()
    check(
        not student.get_by_role("button", name="Share screen").count(),
        "Unexpected student sharing control",
    )
    faculty.get_by_role("button", name="Share screen", exact=True).click()
    student.locator('video[aria-label="Shared screen"]').wait_for()
    for page, videos in ((faculty, 1), (student, 2)):
        page.wait_for_function(
            """async count=>{
              if(checkPeers.length !== 1) return false;
              const stats = [...(await checkPeers[0].getStats()).values()]
                  .filter(r=>r.type==="inbound-rtp");
              return stats.some(r=>r.kind==="audio" && r.totalAudioEnergy>0) &&
                stats.filter(r=>r.kind==="video" && r.framesDecoded>5).length>=count;
            }""",
            arg=videos,
        )
    print("Both directions received audio and video. Synthetic screen decoded.")


def run(browser, room):
    pages = {}
    try:
        for role in ROLES:
            page = browser.new_context(service_workers="block").new_page()
            pages[role] = page
            page.set_default_timeout(20000)
            page.goto(ORIGIN + "/login")
            print("Sign in in the new browser window as", role, flush=True)
            page.wait_for_url(
                re.compile(re.escape(ORIGIN) + r"/(student|parent|teacher|admin)$"),
                timeout=300000,
            )
            check(page.url == ORIGIN + "/" + role, "Wrong account for " + role)
        check_portals(pages)
        if room:
            check_media(pages, room)
    finally:
        for role, page in pages.items():
            try:
                if page.url != ORIGIN + "/login":
                    page.goto(ORIGIN + "/profile")
                    page.get_by_role("button", name="Log out", exact=True).click()
                    page.wait_for_url(ORIGIN + "/")
                    print("Logged out:", role)
            except Exception:
                print("Could not confirm logout for", role)
            finally:
                page.context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--room", help="Optional existing empty test room path, /live/<id>"
    )
    args = parser.parse_args()
    if args.room and not re.fullmatch(r"/live/[a-z0-9-]+", args.room):
        parser.error("Use only a test room path, /live/<id>")
    print("Production login/logout writes sessions and can prune expired sessions.")
    if args.room:
        print("This also writes temporary attendance and media events. Use an empty test room.")
    if input("Type TEST to proceed: ").strip() != "TEST":
        return
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=False,
            args=[
                "--use-fake-device-for-media-stream",
                "--use-fake-ui-for-media-stream",
                "--autoplay-policy=no-user-gesture-required",
            ] if args.room else [],
        )
        try:
            run(browser, args.room)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
