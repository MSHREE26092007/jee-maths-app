import {
  ArrowRight,
  ChevronDown,
  Menu,
  LayoutDashboard,
  Bell,
  BookOpen,
  GraduationCap,
} from "lucide-react";
import Diagram from "./Diagram";
import { courses } from "@/data/jeeData";
import { LIBRARY, SUBJECT_ACCENT } from "@/lib/library";
export function Nav({ page, role }: { page: string; role?: string }) {
  const links = [
    "Home",
    "Courses",
    "Library",
    "Subscription",
    "Practice",
    "Tests",
    "Revise",
    "Planner",
    "Resources",
    "Whiteboard",
    "Live",
    "Announcements",
    "Bookmarks",
    "Settings",
    "Portal",
  ];
  function link(x: string) {
    const path =
      x === "Library" ? "books" : x === "Home" ? "" : x.toLowerCase();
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
          {links.slice(0, 4).map(link)}
          <details>
            <summary>
              More <ChevronDown size={15} />
            </summary>
            <div className="menu">{links.slice(4).map(link)}</div>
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
export function Home() {
  return (
    <>
      <div className="hero">
        <div className="container-x">
          <div>
            <div className="eyebrow">JEE Main &amp; Advanced</div>
            <h1>
              Master maths.
              <br />
              <em>Ace the JEE.</em>
            </h1>
            <p>
              Live classes, focused practice and personalised revision for Class
              11 and 12. All in one place.
            </p>
            <div className="row">
              <a href="/courses" className="btn">
                Explore courses <ArrowRight size={19} />
              </a>
              <a href="/books" className="btn btn-ghost">
                <BookOpen size={19} /> Free library
              </a>
            </div>
          </div>
          <Diagram />
        </div>
      </div>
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
    </>
  );
}
