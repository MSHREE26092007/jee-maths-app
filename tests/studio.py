"""Run after bun run build with Python Playwright and Firefox installed."""

import csv, os, secrets, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

password = secrets.token_urlsafe(18)
# Use only a loopback server in development mode. Never join a real classroom.
local_livekit = os.getenv("STUDIO_LOCAL_LIVEKIT") == "1"


def run(b):
    def page():
        p = b.new_context(base_url=root).new_page()
        p.add_init_script("""navigator.mediaDevices.getDisplayMedia=async function() {
          const canvas=document.createElement('canvas')
          canvas.width=800; canvas.height=450
          const context=canvas.getContext('2d')
          let i=0
          window.changeTestSlide=color=>context.fillStyle=color
          changeTestSlide('red')
          const draw=()=>{context.fillRect(0,0,800,450);context.clearRect(i++%800,0,1,4)}
          draw()
          window.slideInterval=setInterval(draw,100)
          return canvas.captureStream(10)
        }""")
        p.add_init_script("""window.pcs=[];
        window.RTCPeerConnection=class extends RTCPeerConnection{
         constructor(config){
          super(sessionStorage.getItem("testNoRoute")?{iceTransportPolicy:"relay",iceServers:[]}:config)
          window.pcs.push(this)
          this.issues=[];this.types=[];
          this.addEventListener("icecandidateerror",e=>this.issues.push(e.errorCode))
          this.addEventListener("icecandidate",e=>this.types.push(e.candidate?.type||"done"))
         }
        }""")
        p.set_default_timeout(35000)
        return p

    a,f,s,outside=[page() for _ in range(4)]
    def action(p,**body):
        response=p.request.post("/api/study", data=body)
        assert response.ok,response.status
        return response.json()
    action(a,action="login",email="admin@test.local",password=password)
    for name,p in [("student",s),("teacher",f),("other",outside)]:
        action(p,action="enroll",email=name+"@test.local",name=name.capitalize()+" QA",password=password)
    a.goto("/admin")
    card=a.locator(".card").filter(has=a.locator("select")).filter(has_text="teacher@test.local")
    action(a,action="role",role="teacher",id=card.locator("[name=id]").input_value())
    student=a.locator(".card").filter(has_text="student@test.local").first
    action(a,action="assignStudents",id=card.locator("[name=id]").input_value(),ids=[student.locator("[name=id]").input_value()])
    action(f,action="login",email="teacher@test.local",password=password)
    a.close()
    def click(p,name):
        print("Checking",name)
        p.get_by_role("button",name=name,exact=True).click()
    for p in (s,f):
        p.on("pageerror", lambda e: print("JS error",e))
        p.on("response",lambda r:print("failed",r.status,r.url.split("?")[0]) if r.status>=400 else None)
        p.on("dialog",lambda d:d.accept())
    f.goto("/teacher/toolkit?tab=Class")
    f.fill("[name=title]", "Applications of derivatives")
    f.get_by_text("Student QA · student@test.local").click()
    click(f,"Publish Class")
    f.wait_for_url("**/live")
    f.click("text=Applications of derivatives")
    room=f.url.split("/")[-1]
    api="/api/studio?room="+room
    assert outside.request.get(api).status==403
    assert f.request.get(api).json()["conference"] is local_livekit
    assert s.request.get("/api/live?room="+room).status==404
    click(f,"Test camera")
    f.wait_for_function("document.querySelector('main video').videoWidth>0")
    click(f,"Start class")
    s.goto("/live/"+room)
    click(s,"Join class")
    click(f,"Admit")
    expect(s.locator(".chip")).to_have_text("Live",timeout=12500)
    print("roster, preview, waiting and admission OK")
    click(s,"Raise hand")
    click(f,"Acknowledge")
    click(f,"Invite to speak")
    click(f,"Allow drawing")
    for p in (s,f):
        click(p,"Unmute")
        click(p,"Camera on")
    for p in (s,f):
        p.wait_for_function("""async()=>{
          const connected=pcs.filter(p=>p.connectionState==='connected')
          if(!connected.length)return false
          // LiveKit separates subscribed and published tracks across connections.
          const stats=await Promise.all(connected.map(async pc=>[...(await pc.getStats()).values()]))
          const reports=stats.flat().filter(r=>r.type==='inbound-rtp')
          return reports.some(r=>r.kind==='audio'&&r.totalAudioEnergy>0&&r.packetsReceived>5)&&reports.some(r=>r.kind==='video'&&r.framesDecoded>6)
        }""")
    print("two-way audio and video OK")
    click(f,"Mute all")
    expect(s.get_by_role("button",name="Unmute",exact=True)).to_be_disabled(timeout=8000)
    click(f,"Chat")
    s.fill("[name=text]","Can I solve this?")
    click(s,"Send")
    expect(f.locator("[role=log]")).to_contain_text("Can I solve this?")
    canvas="canvas[aria-label='Shared whiteboard']"
    s.locator(canvas).click(position={"x":80,"y":55})
    f.wait_for_function("document.querySelector('canvas').getContext('2d').getImageData(0,0,900,500).data.some(x=>x)")
    click(f,"Undo")
    f.wait_for_function("!document.querySelector('canvas').getContext('2d').getImageData(0,0,900,500).data.some(x=>x)")
    click(f,"Redo")
    click(f,"New page")
    expect(s.locator(".paper")).to_contain_text("2 / 2",timeout=6000)
    f.get_by_label("Drawing tool").select_option("Equation")
    f.fill("[aria-label='LaTeX equation']","f'(x) = 2x + 3")
    f.locator(canvas).click(position={"x":80,"y":55})
    s.wait_for_function("document.querySelector('canvas').getContext('2d').getImageData(0,0,900,500).data.some(x=>x)")
    with f.expect_download() as event:
        click(f,"Download notes")
    pdf = event.value.path()
    assert pdf.read_bytes().startswith(b"%PDF")
    f.get_by_label("Drawing tool").select_option("Slide")
    f.locator(".paper [type=file]").set_input_files({"name":"notes.pdf","mimeType":"application/pdf","buffer":pdf.read_bytes()})
    click(f,"Place on board")
    expect(f.get_by_label("Drawing tool")).to_have_value("Pen",timeout=12000)
    print("chat, board permissions, undo, equation, notes and PDF import OK")
    click(f,"Record")
    f.wait_for_selector("text=Stop recording")
    click(f,"Share screen")
    s.wait_for_function("""document.querySelector('video[aria-label="Shared screen"]')?.videoWidth>0""")
    s.wait_for_timeout(3200)
    click(f,"Stop sharing")
    f.get_by_text("Stop recording").click()
    click(f,"Recap")
    f.wait_for_selector("video[aria-label='Lesson replay']",timeout=12500)
    url=f.locator("[aria-label='Lesson replay']").get_attribute("src")
    assert outside.request.get(url).status==403
    assert s.request.get(url,headers={"Range":"bytes=0-24"}).status==206
    data=s.request.get(url).body()
    assert len(data)>10000
    if shutil.which("ffprobe"):
        details=subprocess.run(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","csv=p=0","pipe:0"],input=data,capture_output=True,check=True)
        assert b"video" in details.stdout and b"audio" in details.stdout

    print("recording OK",len(data))
    click(f,"Quiz")
    f.fill("[name=prompt]","Derivative of x² at x = 3?")
    for i,x in enumerate(["6","9","3","0"]):
        f.locator("[name=option]").nth(i).fill(x)
    click(f,"Start poll")
    click(s,"9")
    expect(f.locator("aside")).to_contain_text("1 answer",timeout=6000)
    click(f,"Close poll")
    click(s,"Doubts")
    s.fill("[name=question]","Where did the exponent go?")
    click(s,"Ask question")
    click(f,"Doubts")
    f.fill("[name=reply]","The power rule reduces it by one.")
    click(f,"Resolve")
    expect(s.locator("aside")).to_contain_text("power rule",timeout=6000)
    s.set_viewport_size({"width":375,"height":812})
    assert s.evaluate("document.documentElement.scrollWidth<=375")
    if os.getenv("STUDIO_SCREENSHOTS"):
        s.screenshot(path=os.path.join(os.environ["STUDIO_SCREENSHOTS"],"mobile.png"),full_page=True)
        f.screenshot(path=os.path.join(os.environ["STUDIO_SCREENSHOTS"],"desktop.png"),full_page=True)
    click(f,"People")
    with f.expect_download() as event:
        click(f,"CSV")
    with event.value.path().open(newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 1 and rows[0]["Name"] == "Student QA"
    assert int(rows[0]["Visits"]) == 1 and int(rows[0]["Seconds"]) > 0
    click(f,"End class")
    expect(s.locator("main")).to_contain_text("Class recap",timeout=8000)
    s.locator("video").evaluate("(el)=>el.play()")
    s.wait_for_function("document.querySelector('video').currentTime>0.25")
    assert s.request.get("/api/live?room="+room).status==404
    s.goto("/revise")
    expect(s.locator("main")).to_contain_text("Live quiz")
    s.goto("/tests")
    click(s,"Start Advanced")
    s.wait_for_selector("[role=timer]")
    s.locator("[name=choice]").first.check()
    click(s,"Submit timed test")
    expect(s.locator("main h2").first).to_contain_text("Score",timeout=10000)
    s.goto("/tests/archive?year=2024&chapter=Probability")
    click(s,"Practise selected questions")
    s.locator("[name=choice]").nth(2).check()
    click(s,"Submit timed test")
    expect(s.locator("main h2").first).to_contain_text("4 / 4",timeout=10000)
    print("timed test and official archive grading OK")
    print("quiz, doubt, mobile, attendance export, replay playback and revision OK")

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
                LIVEKIT_URL="ws://127.0.0.1:7880" if local_livekit else "",
                LIVEKIT_API_KEY="devkey" if local_livekit else "",
                LIVEKIT_API_SECRET="secret" if local_livekit else "",
                DATABASE_URL="",
                POSTGRES_URL="",
                VERCEL="",
                STUN_URL="",
                ADMIN_EMAIL="admin@test.local",
                ADMIN_PASSWORD=password,
            ),
        )
        try:
            for _ in range(400):
                if server.poll() is not None:
                    raise RuntimeError("Test server failed")
                with socket.socket() as probe:
                    if not probe.connect_ex(("127.0.0.1", port)):
                        break
                time.sleep(0.1)
            with sync_playwright() as w:
                run(
                    w.firefox.launch(firefox_user_prefs={
                       'media.navigator.streams.fake':True,
                       'media.navigator.permission.disabled':True,
                       'media.autoplay.default':0,
                    })
                )
            print("Classroom check finished")
        finally:
            server.terminate()
            server.wait(timeout=10)
