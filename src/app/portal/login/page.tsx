import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Salon login" };

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  if (await getSessionUser()) redirect("/portal");
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">Salon portal</h1>
      <p className="mt-1 mb-6 text-sm text-muted">For salon managers, front-desk staff and the Book my Service owner.</p>
      <LoginForm linkError={sp.error === "link"} />
    </div>
  );
}
