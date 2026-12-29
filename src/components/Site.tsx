import {
  ArrowRight,
  ChevronDown,
  Menu,
  LayoutDashboard,
  Bell,
  BookOpen,
  GraduationCap,
} from "lucide-react";
import Ring from "./lab/Ring";
import { topics } from "@/lib/tutor";
import {
  Sparkles,
  Box,
  MessageCircleQuestion,
  ArrowUpRight,
  Camera,
  Target,
} from "lucide-react";
import { courses } from "@/data/jeeData";
import { LIBRARY, SUBJECT_ACCENT } from "@/lib/library";
export function Nav({ page, role }: { page: string; role?: string }) {
  const links = [
    "Home",
    "Live classes",
    "Maths lab",
    "PYQs",
    ...(role ? ["Learn"] : []),
    "Courses",
    "Library",
    "Subscription",
    "Practice",
    "Tests",
    "Revise",
    "Planner",
    "Resources",
    "Whiteboard",
    "Announcements",
    "Bookmarks",
    "Settings",
    "Portal",
  ];
  function link(x: string) {
    const path =
      x === "PYQs" ? "pyq" : x === "Live classes"
        ? "live"
        : x === "Maths lab"
          ? "classroom"
          : x === "Library"
            ? "books"
            : x === "Home"
              ? ""
              : x.toLowerCase();
    return (
      <a key={x} href={"/" + path} className={path === page ? "active" : ""}>
        {x}
      </a>
    );
  }
  return (
    <header>
      <nav className="container-x">
        <a className="logo" href="/">
          <svg width="38" height="38" viewBox="0 0 40 40" fill="#6041db">
            <path d="M1 36L19 3h5l-3 11L9 36ZM15 36l10-19 14 19h-9l-5-8-4 8Z" />
            <circle fill="#fc8751" cx="32" cy="9" r="4" />
          </svg>
          <div>
            ApexJEE<span> Maths</span>
          </div>
        </a>
        <div className="links row">
          {links.slice(0, 5).map(link)}
          <details>
            <summary>
              More <ChevronDown size={15} />
            </summary>
            <div className="menu">{links.slice(5).map(link)}</div>
          </details>
        </div>
        <div className="row">
          {role ? (
            <>
              <a aria-label="Dashboard" href={"/" + role}>
                <LayoutDashboard size={20} />
              </a>
              <a
                className="hideSmall"
                aria-label="Notifications"
                href="/notifications"
              >
                <Bell size={20} />
              </a>
              <a className="btn" href="/profile">
                Profile
              </a>
            </>
          ) : (
            <>
              <a className="hideSmall" href="/login">
                Log in
              </a>
              <a className="btn" href="/enroll">
                Enrol now <ArrowRight size={16} />
              </a>
            </>
          )}
          <details className="mobile">
            <summary aria-label="Menu">
              <Menu />
            </summary>
            <div
              className="menu"
              style={{ maxHeight: "76vh", overflow: "auto" }}
            >
              {[role ? "Notifications" : "Login", ...links].map(link)}
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
export function Courses() {
  return (
    <div className="grid3">
      {courses.map(([id, name, subjects, tag], i) => (
        <a key={id} href={"/courses/" + id} className="course card">
          <span className="chip">
            {["Class 11", "Class 12", "Main + Advanced"][i]}
          </span>
          <svg
            className="art"
            viewBox="0 0 120 120"
            fill="none"
            stroke={["#795ae2", "#25947f", "#e3813c"][i]}
            strokeWidth="1.1"
          >
            {Array.from({ length: 14 }, (_, j) =>
              i === 0 ? (
                <path
                  key={j}
                  d="M60 9L106 91H14Z"
                  transform={"rotate(" + j * 3 + " 60 60)"}
                />
              ) : i === 1 ? (
                <ellipse
                  key={j}
                  cx="60"
                  cy="60"
                  rx="49"
                  ry="19"
                  transform={"rotate(" + j * 13 + " 60 60)"}
                />
              ) : (
                <rect
                  key={j}
                  x={19 + j}
                  y={19 + j}
                  width={82 - j * 2}
                  height={82 - j * 2}
                  transform={"rotate(" + j * 5 + " 60 60)"}
                />
              ),
            )}
          </svg>
          <h3>{["Foundation", "Advanced", "Revision"][i]}</h3>
          <p>{subjects}</p>
          <b>
            View course <ArrowRight size={17} />
          </b>
        </a>
      ))}
    </div>
  );
}
export function Cover({ b, eager = false }: { b: any; eager?: boolean }) {
  return b.cover ? (
    <img src={b.cover} alt={b.title} loading={eager ? "eager" : "lazy"} />
  ) : (
    <div
      className="cover"
      style={{ "--book": SUBJECT_ACCENT[b.subject] } as React.CSSProperties}
    >
      <small>{b.subject}</small>
      <h3>{b.title}</h3>
      <small>{b.author}</small>
    </div>
  );
}
export function Books({ books }: { books: typeof LIBRARY }) {
  return (
    <div className="books">
      {books.length
        ? books.map((b, i) => (
            <a key={b.id} href={"/books/" + b.id}>
              <Cover b={b} eager={i < 4} />
              <small>{b.access}</small>
            </a>
          ))
        : "No matching titles."}
    </div>
  );
}
export function Home({ progress }: { progress?: React.ReactNode }) {
  return (
    <main>
      <div className="sky">
        <div className="container-x stage">
          <div>
            <div className="badge">
              <Sparkles size={15} /> JEE MAIN &amp; ADVANCED
            </div>
            <h1>
              Your Personal
              <br />
              <span>AI Mathematics</span>
              <br />
              Teacher.
            </h1>
            <p>Learn smarter. Solve faster. Master JEE.</p>
            <div className="row">
              <a href="/classroom" className="btn">
                Start AI Learning <ArrowRight size={18} />
              </a>
              <a className="btn glass" href="/classroom?mode=doubt">
                <MessageCircleQuestion size={18} />
                Solve My Doubt
              </a>
            </div>
            <a className="explore" href="/classroom?topic=0">
              <Box size={19} />
              Explore 3D Mathematics <ArrowRight size={16} />
            </a>
          </div>
          <Ring />
        </div>
      </div>
      <section className="container-x">
        <div className="between">
          <h2>Interactive mathematics</h2>
          <a href="/classroom" className="accent">
            Open classroom <ArrowRight size={16} />
          </a>
        </div>
        <div className="topics">
          {topics.map((name, i) => (
            <a key={name} href={"/classroom?topic=" + i}>
              <svg
                viewBox="0 0 140 90"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.15"
                aria-hidden
              >
                {Array.from({ length: 13 }, (_, j) => (
                  <g key={j} opacity={0.38 + 0.045 * j}>
                    {i === 0 ? (
                      <ellipse
                        cx="70"
                        cy="45"
                        rx="43"
                        ry="20"
                        transform={"rotate(" + j * 13 + " 70 45)"}
                      />
                    ) : i === 1 ? (
                      <path
                        d={
                          "M12 " +
                          (76 - j * 3) +
                          " Q60 " +
                          (-48 + j * 9) +
                          " 130 " +
                          (75 - j * 4)
                        }
                      />
                    ) : i === 2 ? (
                      <path
                        d={
                          "M" +
                          (12 + j * 9) +
                          " 78v-" +
                          (12 + 48 * Math.sin(j / 4))
                        }
                        strokeWidth="5"
                      />
                    ) : i === 3 ? (
                      <path
                        d="M22 73L105 35l-8 12m8-12l-15 -1"
                        transform={"rotate(" + (j * 4 - 20) + " 22 73)"}
                      />
                    ) : i === 4 ? (
                      <rect
                        x={23 + j * 3}
                        y="14"
                        width="56"
                        height="60"
                        transform="skewX(13)"
                      />
                    ) : i === 5 ? (
                      <path
                        d={"M10 44Q44 " + (-45 + j * 6) + " 70 44T130 44"}
                      />
                    ) : i === 6 ? (
                      <circle cx={35 + j * 6} cy="45" r="26" />
                    ) : (
                      <path
                        d={
                          "M" +
                          (16 + j * 9) +
                          " 80v-" +
                          65 * Math.exp(-((j - 6) ** 2) / 9)
                        }
                        strokeWidth="6"
                      />
                    )}
                  </g>
                ))}
              </svg>
              <b>{name}</b>
              <ArrowUpRight size={17} />
            </a>
          ))}
        </div>
      </section>
      <section className="container-x grid3">
        <a className="card" href="/classroom?mode=doubt">
          <Camera />
          <h3>Instant doubts</h3>
          <p>Photograph a question, review each step and ask a follow-up.</p>Ask
          Apex AI →
        </a>
        <a className="card" href="/practice">
          <Target />
          <h3>JEE Main</h3>
          <p>Build speed with daily numerical questions and revision.</p>Daily
          practice →
        </a>
        <a className="card" href="/courses/12">
          <GraduationCap />
          <h3>JEE Advanced</h3>
          <p>Study calculus, vectors and probability in the Class 12 course.</p>
          Explore course →
        </a>
      </section>
      <section className="container-x between">
        <div>
          <h2>Student performance</h2>
          {progress || (
            <p>
              Sign in as a student to see your streak, XP and practice progress.
            </p>
          )}
        </div>
        <a href="/dashboard" className="btn">
          Dashboard <ArrowRight size={17} />
        </a>
      </section>
      <section className="container-x">
        <div className="eyebrow">Our courses</div>
        <div className="between">
          <h2>Choose your path</h2>
          <a className="accent" href="/courses">
            All courses <ArrowRight size={18} />
          </a>
        </div>
        <Courses />
      </section>
      <section className="container-x">
        <div className="eyebrow">Free reading</div>
        <div className="between">
          <h2>From the library</h2>
          <a className="accent" href="/books">
            All 31 titles <ArrowRight size={18} />
          </a>
        </div>
        <Books books={[LIBRARY[0], LIBRARY[12], LIBRARY[19], LIBRARY[24]]} />
      </section>
    </main>
  );
}
