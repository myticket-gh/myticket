import { submitLimitRequest } from "@/lib/sales/limits";

export async function POST(request: Request) {
  const form = await request.formData();
  await submitLimitRequest(form);
}
