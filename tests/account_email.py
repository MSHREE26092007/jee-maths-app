"""Production build, disposable local state and a fake inbox. No external mail."""
import json, os, secrets, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

repo = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(dir=repo.parent) as tmp:
    cwd = Path(tmp)
    shutil.copytree(repo / ".next", cwd / ".next", ignore=shutil.ignore_patterns("cache"))
    for name in ["node_modules", "public", "next.config.js", "package.json"]:
        (cwd / name).symlink_to(repo / name)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    root = f"http://127.0.0.1:{port}"
    (cwd / "inbox.cjs").write_text("""
const realFetch = global.fetch;
let verified = false;
global.fetch = async (url, options) => {
  if (!String(url.url || url).startsWith("https://api.agentmail.to/")) return realFetch(url,options);
  const path=new URL(url.url || url).pathname;
  if (path==="/v0/organizations") return Response.json({
    organization_id: require("fs").existsSync("switched") ? "other" : "test-org",
    authentication_type:"agent"
  });
  if (path.endsWith("/messages/test")) return Response.json({labels:["sent","delivered"]});
  const body=JSON.parse(options?.body || await url.text());
  if(path==="/v0/agent/verify"){
    verified=body.otp_code==="135789";
    return Response.json({verified});
  }
  if(path==="/v0/agent/human"){
    if(body.human_email!=="owner@example.test") throw Error("Unexpected owner");
    return Response.json({ok:true});
  }
  if(!verified && body.to[0]!=="owner@example.test") throw Error("Sender unverified");
  if (!body.to[0].endsWith("@example.test")) throw Error("Unexpected recipient");
  if (body.to[0]==="owner@example.test" &&
      !body.html?.includes('href="https://apexjee-maths.vercel.app/recover?code=1#setup=' + body.text.match(/#setup=([A-Za-z0-9_-]{43})/)[1] + '"'))
    throw Error("Missing owner action link");
  require("fs").writeFileSync("delivery.json",JSON.stringify({to:body.to[0],code:body.text.match(/code is ([0-9]{8})/)[1],setup:body.text.match(/#setup=([A-Za-z0-9_-]{43})/)?.[1]}),{mode:0o600});
  return Response.json({message_id:"test"});
}
""")
    env = dict(os.environ, DATABASE_URL="", POSTGRES_URL="", VERCEL="",
        ADMIN_EMAIL="owner@example.test", ADMIN_PASSWORD=secrets.token_urlsafe(24),
        APEX_VERIFY_EMAIL="1", AGENTMAIL_API_KEY="fake", AGENTMAIL_INBOX_ID="fake")
    server = subprocess.Popen(["node", "--require", "./inbox.cjs",
        "node_modules/next/dist/bin/next", "start", "-H","127.0.0.1","-p",str(port)],cwd=cwd,env=env)
    def delivery(address,field="code"):
        for _ in range(100):
            path = cwd / "delivery.json"
            if path.exists():
                data=json.loads(path.read_text())
                path.unlink()
                assert data["to"] == address
                return data[field]
            time.sleep(.1)
        raise RuntimeError("Missing local delivery")
    try:
        for _ in range(150):
            with socket.socket() as sock:
                if not sock.connect_ex(("127.0.0.1", port)):
                    break
            time.sleep(.1)
        with sync_playwright() as w:
            browser = w.firefox.launch()
            p = browser.new_page(base_url=root,viewport={"width":390,"height":844})
            p.set_default_timeout(22000)
            def finish(email, role, password):
                p.fill("[name=email]",email)
                p.get_by_role("button",name="Send code",exact=True).click()
                p.locator("[name=code]").wait_for()
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                code = delivery(email)
                assert code not in p.url
                p.fill("[name=code]",code)
                p.fill("[name=password]",password)
                p.locator(".account-form button").first.click()
                p.wait_for_url("**/login?verified=1")
                p.fill("[name=email]",email)
                p.fill("[name=password]",password)
                p.get_by_role("button",name="Log in",exact=True).click()
                p.wait_for_url("**/"+role)
                return code
            old=secrets.token_urlsafe(22)
            assert not p.request.post("/api/study",data=dict(action="enroll",name="QA",email="qa@example.test",password=old)).ok
            assert p.request.get("/api/account/sender").status == 403
            assert p.request.post("/api/account",data=dict(action="request",kind="signup",email="qa@example.test")).status == 503
            p.goto("/recover")
            p.fill("[name=email]", "nobody@example.test")
            p.get_by_role("button",name="Send code",exact=True).click()
            expect(p.get_by_text("Student recovery is paused")).to_be_visible()
            assert not (cwd / "delivery.json").exists()
            owner_request=p.request.post("/api/account", data=dict(action="request", kind="recover", email="owner@example.test"))
            assert owner_request.ok and owner_request.json()==dict(ok=True, ownerOnly=True)
            setup = delivery("owner@example.test", "setup")
            p.goto("/recover?code=1#setup="+setup)
            save = p.get_by_role("button", name="Save password and sign in")
            expect(save).to_be_visible()
            assert setup not in p.url and p.locator("[name=email], [name=code]").count()==0
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            submission=dict(action="finishOwnerSetup",setup=setup,password=secrets.token_urlsafe(22))
            assert p.request.post("/api/account",headers={"Origin":"https://other.example.test"},data=submission).status == 403
            p.fill("[name=password]",submission["password"])
            save.click()
            p.wait_for_url("**/admin")
            assert p.request.post("/api/account",headers={"Origin":root},data=submission).status == 400
            expect(p.get_by_text("Manage accounts",exact=True)).to_be_visible()
            print("Owner setup, verification and admin login passed")
            p.get_by_role("button", name="Request a sender code").click()
            expect(p.get_by_text("Check the owner inbox.",exact=False)).to_be_visible()
            p.fill("[name=senderCode]", "135788")
            p.get_by_role("button",name="Enable student emails").click()
            expect(p.get_by_text("AgentMail couldn’t confirm", exact=False)).to_be_visible()
            assert p.request.get("/api/account/sender").json()["pending"]
            p.fill("[name=senderCode]", "135789")
            p.get_by_role("button",name="Enable student emails").click()
            expect(p.get_by_text("AgentMail is active", exact=False)).to_be_visible()
            assert not p.request.get("/api/account/sender").json()["pending"]
            (cwd/"switched").touch()
            assert p.request.get("/api/account/sender").json()["pending"]
            (cwd/"switched").unlink()
            assert not p.request.get("/api/account/sender").json()["pending"]
            print("Sender confirmation persists only for the verified organization")
            print("Owner-only confirmation and delivery activation passed")
            p = browser.new_page(base_url=root,viewport={"width":390,"height":844})
            p.goto("/enroll")
            p.fill("[name=name]","Learner QA")
            finish("qa@example.test","student",old)
            assert p.request.get("/api/account/sender").status == 403
            assert p.request.post("/api/account/sender",headers={"Origin":root},data=dict(action="resend")).status == 403
            print("Verified student registration, mobile layout and login passed")
            other=browser.new_page(base_url=root)
            assert other.request.post("/api/study",data=dict(action="login",email="qa@example.test",password=old)).ok
            p.goto("/login")
            p.locator('a[href="/recover"]').first.click()
            db=cwd/".data/db.json"
            data=json.loads(db.read_text())
            data["mailLog"]=[]
            db.write_text(json.dumps(data))
            code=finish("qa@example.test","student",secrets.token_urlsafe(22))
            assert other.request.get("/api/learn").status==401
            assert not other.request.post("/api/study",data=dict(action="login",email="qa@example.test",password=old)).ok
            assert not other.request.post("/api/account",data=dict(action="finish",kind="recover",email="qa@example.test",password=old,code=code)).ok
            print("Password reset, old password, old sessions and code replay checks passed")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=12)
