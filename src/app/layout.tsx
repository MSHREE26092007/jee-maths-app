import { Register } from "@/components/learn/Device";
import "./globals.css";
import "katex/dist/katex.min.css";
import "./night.css";
import "./studio.css";
import "./learn.css";
import "./pyq.css";
export const metadata = {
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apex-192.png" },
  title: "ApexJEE Maths · JEE Main & Advanced",
  description:
    "Mathematics courses, practice and revision for Classes 11 and 12.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Register />
        {children}
      </body>
    </html>
  );
}
