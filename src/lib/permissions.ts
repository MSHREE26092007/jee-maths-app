import type { DB, Row } from "./db";

// Only owners assign students. A batch, an invitation or a past class
// by itself must never grant a teacher access to a learner.
export function assigned(actor: Row, id: string) {
  return (
    actor.role === "admin" ||
    (actor.role === "teacher" &&
      Array.isArray(actor.studentIds) &&
      actor.studentIds.includes(id))
  );
}

export function canTeach(actor: Row, learner: Row) {
  return learner.role === "student" && assigned(actor, learner.id);
}

export function setStudents(db: DB, owner: Row, teacher: Row, ids: unknown) {
  if (
    owner.role !== "admin" ||
    teacher?.role !== "teacher" ||
    !Array.isArray(ids) ||
    ids.some((id) => !db.users.some((x) => x.id === id && x.role === "student"))
  )
    return false;
  teacher.studentIds = Array.from(new Set(ids));
  // Terminate old sessions so long-lived classroom clients re-authorize.
  db.sessions = db.sessions.filter((s) => s.userId !== teacher.id);
  return true;
}

export function canReadPost(post: Row, viewer: Row) {
  if (!post.audience || post.author === viewer.id || viewer.role === "admin")
    return true;
  const learner = viewer.role === "parent" ? viewer.child : viewer.id;
  return post.audience.includes(learner);
}

export function canReadNotice(n: Row, viewer: Row) {
  if (n.userId !== viewer.id) return false;
  if (viewer.role !== "teacher") return true;
  // Untagged legacy notifications may contain names and marks.
  return n.general || (n.learner && assigned(viewer, n.learner));
}
