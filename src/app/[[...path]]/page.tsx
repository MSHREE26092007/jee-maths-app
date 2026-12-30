import SenderSetup from "@/components/SenderSetup";
import { usingAgentMail } from "@/lib/account-mail";
import AccountForm from "@/components/AccountForm";
import { verifyAccounts, studentTransition } from "@/lib/db";
import { canReadPost, canReadNotice, canTeach } from "@/lib/permissions";
import PastPapers from "@/components/learn/PastPapers";
import Hub,{Invite} from "@/components/learn/Hub";
import { Exam } from "@/components/Exam";
import { Progress, Formulas } from "@/components/Progress";
import { archive, archiveURL } from "@/lib/exams";
import Lobby, { Listings, Roster } from "@/components/live/Lobby";
import { host, invited } from "@/lib/studio";
import Classroom from "@/components/lab/Board";
import { unconfigured } from "@/lib/storage";
import { redirect, notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Nav, Home, Courses, Books, Cover } from "@/components/Site";
import { Practice, Pricing, Refresh, Board } from "@/components/Study";
import MathRenderer from "@/components/MathRenderer";
import { courses, chapters, plans, day, question } from "@/data/jeeData";
import {
  getBook,
  filterLibrary,
  relatedBooks,
  ACCESS,
  SUBJECT_ACCENT,
} from "@/lib/library";
import { pageSession, staff, computeStreak, userXp, Row } from "@/lib/db";
export const dynamic = "force-dynamic";
const titles = {
  learn: "Learning centre", invitation: "Join your batch",
  "": "Home",
  classroom: "AI classroom",
  courses: "Courses",
  books: "Free library",
  subscription: "Choose a plan",
  enroll: "Enrol in ApexJEE",
  login: "Welcome back",
  recover: "Set your password",
  practice: "Daily practice",
  tests: "Mock tests",
  pyq: "JEE Maths question bank",
  revise: "Revision notebook",
  planner: "Study planner",
  resources: "Resources",
  whiteboard: "Personal whiteboard",
  live: "Live classroom",
  announcements: "Announcements",
  notifications: "Notifications",
  bookmarks: "Bookmarks",
  settings: "Settings",
  profile: "Your profile",
  student: "Student dashboard",
  parent: "Parent dashboard",
  teacher: "Faculty dashboard",
  admin: "Administration",
  portal: "Portal",
  dashboard: "Dashboard",
};
function link(url: string, label: string, className: "accent" | "btn" = "accent") {
  return (
    <a className={className} href={"/" + url}>
      {label} <ArrowRight size={16} />
    </a>
  );
}
function empty(arr: Row[], msg = "Nothing here yet.") {
  return !arr.length && <p>{msg}</p>;
}
function options(list: string[]) {
  return list.map((x) => <option key={x}>{x}</option>);
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const path = (await params).path || [],
    [p = "", slug, mode, id] = path,
    s = await searchParams;
  const { db, me } = await pageSession(),
    u = me || {},
    role = u.role;
  if (
    path.some((segment) => !/^[a-z0-9-]+$/.test(segment)) ||
    !Object.hasOwn(titles, p) ||
    (path.length > 1 &&
      !["courses", "books", "tests", "live", "teacher"].includes(p))
  )
    notFound();
  if (
    !me &&
    ![
      "",
      "classroom",
      "courses",
      "pyq",
      "books",
      "subscription",
      "login",
      "recover",
      "enroll",
      "invitation",
      "resources",
      "portal",
    ].includes(p)
  )
    redirect("/login");
  if (
    ["admin", "parent", "student", "teacher", "dashboard", "portal"].includes(
      p,
    ) &&
    me &&
    role !== p &&
    !(role === "admin" && p === "teacher")
  )
    redirect("/" + role);
  if (
    ["practice", "revise", "tests", "planner"].includes(p) &&
    role !== "student"
  )
    redirect("/" + role);
  const back = "/" + path.join("/");
  function form(
    action: string,
    children: React.ReactNode,
    key = "",
    cls = "stack",
  ) {
    return (
      <form
        method="post"
        action="/api/study"
        encType={action === "post" ? "multipart/form-data" : undefined}
        className={cls}
      >
        <input type="hidden" name="action" value={action} />
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="id" value={key} />
        {children}
      </form>
    );
  }
  const students = staff(u)
    ? db.users
        .filter((x) => canTeach(u,x) && (!verifyAccounts || x.verifiedAt))
        .map(({ id, name, email }) => ({ id, name, email }))
    : [];
  const child = db.users.find((x) => x.id === u.child && x.role === "student");
  const mine = (x: Row) => x.userId === (role === "parent" ? child?.id : u.id);
  const events = db.events.filter(mine),
    mistakes = db.mistakes.filter(
      (x) => mine(x) && x.status !== "mastered" && x.dueAt <= day(),
    ),
    cards = db.cards.filter((x) => mine(x) && x.dueAt <= day()),
    tasks = db.tasks.filter(mine).sort((a, b) => a.date.localeCompare(b.date));
  const count = events.filter(
    (x) => x.date === day() && x.kind === "practice",
  ).length;
  const activity = (items: Row[]) => (
    <div id="activity" className="card">
      <h3>Recent activity</h3>
      {empty(items, "Activity will appear after the first study session.")}
      {items.slice(0, 25).map((x, i) => (
        <p key={i}>
          <small>
            {x.date} · {db.users.find((t) => t.id === x.userId)?.name}
          </small>
          <br />
          {x.text}
        </p>
      ))}
    </div>
  );
  const stats = (
    <p>
      {computeStreak(events)} day streak · {userXp(events)} XP · {count}{" "}
      {count === 1 ? "question" : "questions"} today
    </p>
  );
  const materials = (kind: string) => {
    const posts = db.posts.filter((x) => x.kind === kind && canReadPost(x,u));
    return (
      <>
        <h2>{kind}</h2>
        {empty(posts)}
        {posts.map((x) => (
          <div key={x.id} className="card">
            <small>{x.date}</small>
            <h3>{x.title}</h3>
            <p>{x.text}</p>
            {x.file && link("api/files/" + x.file, "Open attachment")}
          </div>
        ))}
      </>
    );
  };
  function content() {
    switch (p) {
      case "recover": return studentTransition ?
        <div className="card stack account-form"><h2>Email service pending</h2>
        <p>Password setup and recovery will open once the school connects its email service. You can keep practising as a guest.</p>
        {link("pyq","Browse the question bank")}{link("login","Back to sign in")}</div> :
        <AccountForm kind="recover" codeReady={s.code === "1"}/>;
      case "invitation": return verifyAccounts ? <AccountForm kind="invite"/> : <Invite/>;
      case "learn": return <Hub tab={s.tab||""} archive={archive.map(({id,number,year,chapter})=>({id,number,year,chapter}))}/>;
      case "courses": {
        if (!slug) return <Courses />;
        const i = courses.findIndex((c) => c[0] === slug);
        if (i < 0) notFound();
        return (
          <>
            <h2>
              {courses[i][1]} · {courses[i][3]}
            </h2>
            <p>
              {courses[i][2]}. Work through numerical questions, review the
              solutions and take a mixed mock.
            </p>
            <a
              className="btn"
              href={
                me
                  ? "/practice?chapter=" + chapters[i === 1 ? 3 : 0]
                  : "/enroll?course=" + slug
              }
            >
              {me ? "Start practice" : "Enrol now"}
            </a>
            <div className="grid3">
              {chapters
                .filter((_, j) => i === 2 || Math.floor(j / 3) === i)
                .map((x) => (
                  <a className="card" key={x} href={"/practice?chapter=" + x}>
                    {x}
                  </a>
                ))}
            </div>
          </>
        );
      }
      case "books": {
        if (slug) {
          const b = getBook(slug);
          if (!b) notFound();
          return (
            <>
              <div className="split">
                <Cover b={b} eager />
                <div>
                  <span className="chip">{b.subject}</span>
                  <h2>{b.title}</h2>
                  <p>
                    {b.author} · {b.access}
                  </p>
                  <a className="btn" href={b.url}>
                    {b.author === "OpenStax"
                      ? "Read on OpenStax"
                      : "Find editions"}
                  </a>
                  <p>
                    Availability and borrowing terms depend on the provider.
                  </p>
                  {me &&
                    form(
                      "bookmark",
                      <>
                        <input type="hidden" name="title" value={slug} />
                        <button className="btn-ghost">
                          {db.bookmarks.some(
                            (x) => x.userId === u.id && x.title === slug,
                          )
                            ? "Remove bookmark"
                            : "Bookmark"}
                        </button>
                      </>,
                    )}
                </div>
              </div>
              <h2>Related reading</h2>
              <Books books={relatedBooks(b)} />
            </>
          );
        }
        return (
          <>
            <p>
              31 titles across four subjects. Explore open textbooks, historic
              editions and catalogue listings.
            </p>
            <form className="row">
              <input
                defaultValue={s.q}
                name="q"
                placeholder="Search title or author"
              />
              <select name="subject" defaultValue={s.subject}>
                <option value="">All subjects</option>
                {options(Object.keys(SUBJECT_ACCENT))}
              </select>
              <select name="access" defaultValue={s.access}>
                <option value="">All access types</option>
                {options(ACCESS)}
              </select>
              <button>Filter</button>
              <a href="/books">Reset</a>
            </form>
            <Books books={filterLibrary(s.subject, s.q, s.access)} />
          </>
        );
      }
      case "resources":
        return (
          <>
            <div className="grid3">
              {Object.keys(SUBJECT_ACCENT).map((x) => (
                <a className="card" key={x} href={"/books?subject=" + x}>
                  {x} reading
                </a>
              ))}
            </div>
            {me ? (
              <>
                {materials("Lecture")}
                {materials("Material")}
                {materials("Assignment")}
              </>
            ) : (
              link("login", "Log in for teaching materials")
            )}
          </>
        );
      case "subscription":
        return <Pricing signed={!!me} />;
      case "portal":
        return (
          <div className="grid3">
            {["Student", "Faculty", "Parent", "Admin"].map((x) => (
              <a className="card" href="/login" key={x}>
                {x} sign in
              </a>
            ))}
          </div>
        );
      case "login":
      case "enroll": {
        const join = p === "enroll";
        if (join && verifyAccounts && !studentTransition) return <AccountForm kind="signup" course={s.course} plan={s.plan}/>;
        return (
          <div className="card" style={{ maxWidth: 510 }}>
            {join && studentTransition && <p>Self-study registration is open. Email verification and password recovery are pending. Verification will be required to link a parent or join a teacher’s roster.</p>}
            {s.verified === "1" && <p role="status">Your email is verified. Sign in with your new password.</p>}
            {form(
              p,
              <>
                {s.tutor === "1" && (
                  <input type="hidden" name="tutor" value="1" />
                )}
                {join && (
                  <>
                    <input required name="name" placeholder="Full name" />
                    <select name="course" defaultValue={s.course}>
                      {courses.map((c) => (
                        <option value={c[0]} key={c[0]}>
                          {c[1]}
                        </option>
                      ))}
                    </select>
                    <select name="plan" defaultValue={s.plan}>
                      {options(plans)}
                    </select>
                  </>
                )}
                <input
                  required
                  type="email"
                  name="email"
                  placeholder="Email address"
                />
                <input
                  type="password"
                  name="password"
                  minLength={8}
                  required
                  placeholder="Password (8+ characters)"
                />
                <button>{join ? "Create student account" : "Log in"}</button>
                {!join && link("recover", "Forgot password?")}
                {join
                  ? link(s.tutor === "1" ? "login?tutor=1" : "login", "Already enrolled? Log in")
                  : link(s.tutor === "1" ? "enroll?tutor=1" : "enroll", "Create a student account")}
              </>,
            )}
          </div>
        );
      }
      case "profile":
      case "settings":
        return (
          <div className="split">
            <div className="card">
              <h3>{u.name}</h3>
              <p>
                {u.email} · {role} {u.verifiedAt ? "· Email verified" : ""}
              </p>
              {form(
                "profile",
                <>
                  <input name="title" defaultValue={u.name} />
                  <select name="plan" defaultValue={s.plan || u.plan}>
                    {options(plans)}
                  </select>
                  <button>Save profile</button>
                  {link(role, "Dashboard")}
                  {link("recover", "Reset password")}
                  {link("notifications", "Notifications")}
                </>,
              )}
              <br />
              {form("logout", <button className="btn-ghost">Log out</button>)}
            </div>
            {role === "student" && (
              <div>
                {stats}
                <Progress
                  db={db}
                  id={role === "parent" ? child?.id : u.id}
                  parent={role === "parent"}
                />
                {activity(events)}
              </div>
            )}
          </div>
        );
      case "student":
      case "parent": {
        const next =
          tasks.find((t) => !t.done && t.date === day()) ||
          tasks.find((t) => !t.done && t.date === day(1));
        return (
          <>
            <Refresh />
            <h2>
              {role === "parent"
                ? child?.name || "No child linked"
                : "Hello, " + u.name}
            </h2>
            {stats}
            <div className="study-link">
              <div>
                <b>
                  {role === "parent" ? "Weekly learning reports" : "Learning centre"}
                </b>
                <p>
                  {role === "parent"
                    ? "Review attendance, accuracy and topics to revisit."
                    : "Explore 31 chapters, practise with a friend and check homework."}
                </p>
              </div>
              {link(
                "learn",
                role === "parent" ? "View reports" : "Open learning centre",
                "btn",
              )}
            </div>
            <div className="grid3">
              {[
                ["practice", "Daily practice", count + " / 15"],
                [
                  "revise",
                  "Revision due today",
                  `${mistakes.length} mistake${mistakes.length === 1 ? "" : "s"} · ${cards.length} card${cards.length === 1 ? "" : "s"}`,
                ],
                [
                  "planner",
                  "Planner",
                  next ? next.date + " · " + next.title : "No tasks queued",
                ],
              ].map(([href, label, value]) => (
                <a
                  key={href}
                  className="card"
                  href={role === "student" ? "/" + href : "#activity"}
                >
                  <b>{label}</b>
                  <h3>{value}</h3>
                </a>
              ))}
            </div>
            <div className="row">
              {role === "student" && link("classroom?mode=doubt", "Ask the AI tutor")}
              {role === "student" && link("tests", "Mock tests")}
              {link("live", "Live classes")}
              {link("resources", "Materials")}
              {link("announcements", "Announcements")}
            </div>
            {activity(events)}
          </>
        );
      }
      case "admin":
      case "teacher": {
        if (slug === "toolkit") {
          const tabs = [
              "Lecture",
              "Material",
              "Assignment",
              "Announcement",
              "Class",
            ],
            kind = tabs.includes(s.tab) ? s.tab : tabs[0];
          return (
            <>
              <div className="row">
                {tabs.map((x) => (
                  <a
                    key={x}
                    className={"btn " + (x === kind ? "" : "btn-ghost")}
                    href={"?tab=" + x}
                  >
                    {x}
                  </a>
                ))}
              </div>
              <div className="card">
                {form(
                  "post",
                  <>
                    <input type="hidden" name="kind" value={kind} />
                    <input
                      required
                      name="title"
                      placeholder={kind + " title"}
                    />
                    <textarea
                      name="text"
                      placeholder="Description or instructions"
                    />
                    {["Lecture", "Material", "Assignment"].includes(kind) && (
                      <input
                        name="file"
                        type="file"
                        accept="video/mp4,application/pdf"
                      />
                    )}
                    {kind === "Class" && <Roster students={students} />}
                    <button>Publish {kind}</button>
                  </>,
                )}
              </div>
              {kind === "Class"
                ? link("live", "View classes")
                : materials(kind)}
            </>
          );
        }
        return (
          <>
            <Refresh />
            {p === "admin" && u.verifiedAt && usingAgentMail() && <SenderSetup/>}
            <div className="row">
              {link("learn", "Batches & grading")} {link("teacher/toolkit", "Faculty toolkit")}
              {link("live", "Live classes")}
              {link("whiteboard", "Whiteboard")}
            </div>
            {p === "teacher" && <div className="card">
              <h2>Assigned students · {students.length}</h2>
              {students.length === 0 && <p>The owner can assign students from Administration.</p>}
              {students.map(t => <p key={t.id}>{t.name} · {t.email}</p>)}
            </div>}
            {p === "admin" && (
              <>
                <div className="card owner-account">
                  <small>PLATFORM OWNER</small>
                  <h2>{u.name}</h2>
                  <p>{u.email} {u.verifiedAt && "· Verified"}</p>
                  {link("recover","Reset my password")}
                </div>
                <h2>Manage accounts</h2>
                <p>Choose a role for each verified user. To link a parent, enter their student’s email. Faculty see only the students you assign.</p>
                {!db.users.some(x=>x.role!=="admin" && (!verifyAccounts || x.verifiedAt)) && <p>Verified accounts will appear here after enrolment.</p>}
                {s.assigned === "1" && <p role="status">Assignments saved. The teacher can sign in again to see the updated roster.</p>}
                {db.users
                  .filter((x) => x.role !== "admin" && (!verifyAccounts || x.verifiedAt))
                  .map((x) => (
                    <div key={x.id} className="card">
                      <p>
                        {x.name} · {x.email} · {x.verifiedAt ? "Verified" : "Unverified"}
                      </p>
                      {form(
                        "role",
                        <>
                          <select name="role" defaultValue={x.role}>
                            {options(["teacher", "student", "parent"])}
                          </select>
                          <input
                            name="email"
                            defaultValue={
                              db.users.find(
                                (t) => t.id === x.child && t.role === "student",
                              )?.email || ""
                            }
                            placeholder="Child email for parent"
                          />
                          <button>Update access</button>
                        </>,
                        x.id,
                        "row",
                      )}
                      {x.role === "teacher" && form("assignStudents", <>
                        <fieldset className="assigned-list">
                          <legend>Assigned students · {x.studentIds?.length || 0}</legend>
                          {students.length === 0 && <p>No student accounts yet.</p>}
                          {students.map(t => <label key={t.id}><input name="ids" type="checkbox" value={t.id} defaultChecked={x.studentIds?.includes(t.id)} />{t.name} · {t.email}</label>)}
                        </fieldset>
                        <button>Save assignments</button>
                      </>, x.id)}
                    </div>
                  ))}
              </>
            )}
            {activity(
              db.events.filter((e) =>
                db.users.some((t) => t.id === e.userId && canTeach(u,t)),
              ),
            )}
          </>
        );
      }
      case "pyq":return <PastPapers owner={me?.id || "guest"} />;
      case "practice":
        return (
          <>
            {link("learn?tab=syllabus", "All chapters & daily sets")}<Practice start={count} chapter={s.chapter || ""} />
            <Formulas />
            {link("pyq", "Previous-year questions")}
          </>
        );
      case "tests": {
        const attempts = db.attempts.filter(mine);
        if (slug === "archive") {
          const list = archive.filter(
            (x) =>
              (!s.year || x.year === +s.year) &&
              (!s.chapter || x.chapter === s.chapter) &&
              (!s.level || x.level === s.level),
          );
          return (
            <div className="stack">
              {link("pyq","Full Main & Advanced question bank")}
              <h2>JEE Advanced · Timed sampler</h2>
              <p>
                Adapted from the official English Paper 1. Difficulty ratings
                are estimates. Each selected question adds four minutes.
              </p>
              <form className="row">
                {["year", "chapter", "level"].map((k) => (
                  <select key={k} name={k} defaultValue={s[k]} aria-label={k}>
                    <option value="">All {k}s</option>
                    {options([...new Set(archive.map((x) => String(x[k])))])}
                  </select>
                ))}
                <button>Filter</button>
              </form>
              {list.length ? (
                form(
                  "new-exam",
                  <>
                    <input name="mode" type="hidden" value="archive" />
                    {list.map((q) => (
                      <div key={q.id} className="card stack">
                        <label>
                          <input
                            type="checkbox"
                            name="ids"
                            value={q.id}
                            defaultChecked
                          />{" "}
                          {q.year} · Q{q.number} · {q.chapter} · {q.level}
                        </label>
                        <MathRenderer content={q.front} />
                        <a
                          className="accent"
                          target="_blank"
                          rel="noreferrer"
                          href={archiveURL(q.year)}
                        >
                          Official paper
                        </a>
                      </div>
                    ))}
                    <button>Practise selected questions</button>
                  </>,
                )
              ) : (
                <p>No questions match these filters.</p>
              )}
              <a href="https://jeeadv.ac.in/archive.html" className="accent">
                All original papers
              </a>
            </div>
          );
        }
        if (slug === "timed") {
          const t = attempts.find((x) => x.mode && x.id === mode);
          if (!t) notFound();
          if (!t.result)
            return (
              <Exam
                id={t.id}
                now={Date.now()}
                deadline={t.deadline}
                answers={t.answers}
                questions={t.items.map(
                  ({ id, front, options, multiple, chapter }: Row) => ({
                    id,
                    front,
                    options,
                    multiple,
                    chapter,
                  }),
                )}
              />
            );
          return (
            <div className="stack">
              <h2>
                Score · {t.result.score} / {4 * t.items.length}
              </h2>
              {t.result.expired && (
                <p>Time expired. Saved answers were graded.</p>
              )}
              {link("revise", "Review mistakes")}
              {t.items.map((q: Row, i: number) => (
                <div key={q.id} className="card stack">
                  <b>
                    Q{i + 1} · {q.chapter}
                  </b>
                  <MathRenderer content={q.front} />
                  {q.options?.map((v: string, j: number) => (
                    <span key={j}>
                      {"ABCD"[j]} · {v}
                    </span>
                  ))}
                  <strong>
                    Your answer · {t.answers[q.id] || "Skipped"} · Correct ·{" "}
                    {q.answer}
                  </strong>
                  <MathRenderer content={q.solution} />
                </div>
              ))}
            </div>
          );
        }
        if (!slug)
          return (
            <>
              <div className="card">
                <h2>Mixed mathematics</h2>
                <p>
                  12 numerical questions · 48 marks · +4 correct, −1 incorrect,
                  0 blank
                </p>
                {form("start", <button>Start mock test</button>)}
              </div>
              <div className="grid3">
                {["main", "advanced"].map((mode) => (
                  <div key={mode} className="card stack">
                    <h3>JEE {mode === "main" ? "Main" : "Advanced"}</h3>
                    <p>
                      Maths practice · 60 minutes ·{" "}
                      {mode === "main"
                        ? "20 single-choice and 5 numerical"
                        : "4 single-choice, 6 multiple-correct and 8 numerical"}{" "}
                      questions. +4 correct, −1 incorrect, −2 incorrect
                      multiple, 0 blank. Exact answers only.
                    </p>
                    {form(
                      "new-exam",
                      <>
                        <input type="hidden" name="mode" value={mode} />
                        <button>
                          Start {mode === "main" ? "Main" : "Advanced"}
                        </button>
                      </>,
                    )}
                  </div>
                ))}
                <div className="card stack">
                  <h3>Previous years</h3>
                  <p>
                    Work through Main and Advanced maths questions by chapter, year and shift.
                  </p>
                  {link("pyq", "Open question bank")}
                  {link("tests/archive", "Timed Advanced sampler")}
                </div>
              </div>
              {attempts
                .filter((x) => x.mode)
                .map((x) => (
                  <div className="card" key={x.id}>
                    {link(
                      "tests/timed/" + x.id,
                      x.mode +
                        " · " +
                        (x.result
                          ? "Score " + x.result.score + "/" + 4 * x.items.length
                          : "Continue test"),
                    )}
                  </div>
                ))}
              {attempts
                .filter((x) => !x.mode)
                .map((x) => (
                  <div className="card" key={x.id}>
                    {link(
                      "tests/mixed/" +
                        (x.result ? "result" : "attempt") +
                        "/" +
                        x.id,
                      x.result
                        ? "View result · " + x.result.score + "/48"
                        : "Continue attempt",
                    )}
                  </div>
                ))}
            </>
          );
        const t = attempts.find((x) => !x.mode && x.id === id);
        if (!t) notFound();
        const r = t.result,
          qs = Array.from({ length: 12 }, (_, i) => question(t.base + i));
        if (!r)
          return form(
            "paper",
            <>
              {qs.map((q, i) => (
                <div key={q.id} className="card stack">
                  <b>
                    {i + 1} · {q.chapter}
                  </b>
                  <MathRenderer content={q.front} />
                  <input
                    name={String(q.id)}
                    type="number"
                    step="any"
                    defaultValue={t.answers[q.id]}
                    placeholder="Answer"
                  />
                </div>
              ))}
              <div className="row">
                <button name="paperAction" value="submit">
                  Submit paper
                </button>
                <button className="btn-ghost" name="paperAction" value="save">
                  Save progress
                </button>
              </div>
            </>,
            id,
          );
        const weak = chapters
          .slice()
          .sort(
            (a, b) =>
              r.wrong.filter((x) => x === b).length -
              r.wrong.filter((x) => x === a).length,
          )[0];
        return (
          <>
            <h2>Score · {r.score} / 48</h2>
            <div className="card no-print">
              <h3>Paper review</h3>
              <div className="row">
                {link(
                  "revise#mistakes",
                  `${r.wrong.length} mistake${r.wrong.length === 1 ? "" : "s"}`,
                )}
                {link(
                  "revise#flashcards",
                  `${r.followUp.cards} new card${r.followUp.cards === 1 ? "" : "s"}`,
                )}
                {r.followUp.task && link("planner", "Revision block")}
              </div>
              <br />
              <div className="row">
                <a className="btn" href="/revise">
                  Start revision now
                </a>
                {r.wrong.length > 0 &&
                  link("practice?chapter=" + weak, "Practise " + weak)}
              </div>
            </div>
            {qs.map((q) => (
              <div className="card" key={q.id}>
                <MathRenderer content={q.front} />
                <p>
                  Your answer · {t.answers[q.id] || "Skipped"} · Correct answer
                  · {q.answer}
                </p>
                <MathRenderer content={q.solution} />
              </div>
            ))}
          </>
        );
      }
      case "revise":
        return (
          <>
            <Formulas />
            <div className="split">
              {[mistakes, cards].map((list, i) => (
                <div id={i ? "flashcards" : "mistakes"} key={i}>
                  <h2>{i ? "Flashcards" : "Mistakes"}</h2>
                  {empty(list, "Nothing due today.")}
                  {list.map((m) => (
                    <div key={m.id} className="card stack">
                      {link("practice?chapter=" + m.chapter, m.chapter)}
                      <small>{m.source}</small>
                      <MathRenderer content={m.front} />
                      <details>
                        <summary>Show solution</summary>
                        <p>Answer · {m.answer}</p>
                        <MathRenderer content={m.solution} />
                      </details>
                      {i
                        ? form("card", <button>Reviewed</button>, m.id)
                        : form(
                            "mistake-grade",
                            <>
                              {["again", "hard", "good", "easy"].map((g) => (
                                <button
                                  key={g}
                                  name="grade"
                                  value={g}
                                  className="btn-ghost"
                                >
                                  {g}
                                </button>
                              ))}
                            </>,
                            m.id,
                            "row",
                          )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        );
      case "planner":
        return (
          <>
            <div className="card">
              {form(
                "task",
                <>
                  <input required name="title" placeholder="Task" />
                  <input
                    required
                    type="date"
                    name="date"
                    defaultValue={day()}
                  />
                  <input
                    type="number"
                    name="minutes"
                    aria-label="Minutes"
                    defaultValue={20}
                    min={1}
                  />
                  <button>Add task</button>
                </>,
                "",
                "row",
              )}
            </div>
            {tasks.map((t) => (
              <div className="card" key={t.id}>
                <small>
                  {t.date} · {t.minutes} min
                </small>
                <p>
                  {t.done ? "Completed · " : ""}
                  {t.title}
                </p>
                {form(
                  "done",
                  <button>{t.done ? "Reopen" : "Mark complete"}</button>,
                  t.id,
                )}
              </div>
            ))}
          </>
        );
      case "whiteboard":
        return role === "parent" ? (
          redirect("/parent")
        ) : (
          <Board room="board" teacher={staff(u)} userId={u.id} />
        );
      case "live": {
        const rooms = db.rooms.filter((r) => invited(r, u));
        if (slug) {
          const r = rooms.find((x) => x.id === slug);
          if (!r || mode) notFound();
          return (
            <Lobby
              room={slug}
              userId={u.id}
              teacher={host(r, u)}
              title={r.title}
              starts={r.starts || Date.parse(r.date)}
            />
          );
        }
        if (role === "parent") return redirect("/parent");
        return (
          <Listings
            students={students}
            teacher={staff(u)}
            items={rooms
              .map((r) => ({
                id: r.id,
                title: r.title,
                text: r.text,
                starts: r.starts || Date.parse(r.date),
                started: r.started,
                ended: r.ended,
                private: r.private,
                minutes: r.minutes || 60,
                count: r.roster?.length || 0,
                roster: staff(u) ? r.roster || [] : [],
                seconds: Math.floor((r.members?.[u.id]?.ms || 0) / 1000),
                replays: r.records?.filter((x: Row) => x.done).length || 0,
              }))
              .sort(
                (a, b) =>
                  Number(!!a.ended) - Number(!!b.ended) ||
                  (a.ended ? b.ended - a.ended : a.starts - b.starts),
              )}
          />
        );
      }
      case "announcements":
        return materials("Announcement");
      case "notifications":
        return (
          <>
            <Refresh />
            {empty(db.notifications.filter((x) => canReadNotice(x,u)))}
            {db.notifications
              .filter((x) => canReadNotice(x,u))
              .map((x, i) => (
                <p key={i}>
                  {x.date} · {x.text}
                </p>
              ))}
          </>
        );
      case "bookmarks":
        return (
          <Books
            books={db.bookmarks
              .filter((x) => x.userId === u.id)
              .map((x) => getBook(x.title))
              .filter(Boolean)}
          />
        );
    }
  }
  return (
    <>
      <div className={!p || p === "classroom" ? "night" : undefined}>
        <Nav page={p} role={role} />
        {!p ? (
          <Home progress={role === "student" ? stats : null} />
        ) : p === "classroom" ? (
          <Classroom
            signed={!!me}
            facultyAI={staff(u) && !!process.env.GEMINI_API_KEY?.trim()}
            doubt={s.mode === "doubt"}
            initial={/^[0-7]$/.test(s.topic) ? Number(s.topic) : 0}
          />
        ) : (
          <main
            className={
              p === "live" && slug ? "container-x live-room" : "container-x"
            }
          >
            <div className="eyebrow">ApexJEE Maths</div>
            <h1>{slug === "toolkit" ? "Faculty toolkit" : titles[p]}</h1>
            {s.error && <p role="alert">{s.error}</p>}
            {p==="tests"&&!slug&&link("learn?tab=exams","Exam simulator & timings")}
            {unconfigured && ["login", "enroll"].includes(p) ? (
              <p>
                Account access is waiting for database setup. Courses and the
                library are available.
              </p>
            ) : (
              content()
            )}
          </main>
        )}
        {role&&!["classroom","live","whiteboard","tests"].includes(p)&&<div className="study-dock"><a href={"/"+role}>Dashboard</a><a href="/learn">Learn</a>{role==="student"&&<a href="/classroom?mode=doubt">Tutor</a>}<a href={role==="parent"?"/notifications":"/live"}>{role==="parent"?"Updates":"Classes"}</a></div>}
        <footer>
          <div className="container-x between">
            <b>ApexJEE Maths</b>
            {link("courses", "Courses")}
            {link("resources", "Resources")}
            {link("portal", "Portal")}
          </div>
        </footer>
      </div>
    </>
  );
}
