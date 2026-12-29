import { publicBank } from "@/lib/public-bank";

const hashes = JSON.parse(process.env.APEXJEE_BANK_HASHES);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ part: string }> },
) {
  const { part } = await params;
  return publicBank(
    part,
    hashes,
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
  );
}
