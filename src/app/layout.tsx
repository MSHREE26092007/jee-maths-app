import "./globals.css";
import "katex/dist/katex.min.css";
import "./night.css";
import "./studio.css";
export const metadata = {
  title: "ApexJEE Maths · JEE Main & Advanced",
  description:
    "Mathematics courses, practice and revision for Classes 11 and 12.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
