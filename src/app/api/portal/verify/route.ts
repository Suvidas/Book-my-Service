import { NextResponse } from "next/server";
import { consumeLoginToken, createSession } from "@/lib/auth";
import { originOf } from "@/lib/http";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const user = token ? await consumeLoginToken(token) : null;
  const origin = originOf(req);
  if (!user) return NextResponse.redirect(`${origin}/portal/login?error=link`);
  await createSession(user);
  return NextResponse.redirect(`${origin}/portal${user.passwordHash ? "" : "/account?welcome=1"}`);
}
