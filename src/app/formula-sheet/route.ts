import { syllabus } from "@/lib/learn/topics";
export const dynamic = "force-static";
export function GET() {
  return Response.json(
    syllabus.map(([year, title, , question, formula]) => ({
      year,
      title,
      question,
      formula,
    })),
  );
}
