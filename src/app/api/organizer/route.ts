import { handleOrganiserForm } from "@/lib/organizer/actions";

export async function POST(request: Request) {
  const form = await request.formData();
  await handleOrganiserForm(form);
}
