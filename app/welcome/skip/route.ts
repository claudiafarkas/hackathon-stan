import { NextResponse } from "next/server";
import { WELCOME_COOKIE, welcomeCookie } from "@/lib/welcome";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const url = new URL("/", request.url);
  const response = NextResponse.redirect(url);
  response.cookies.set(WELCOME_COOKIE, "1", welcomeCookie);
  return response;
}
