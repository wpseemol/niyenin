import { NextResponse, type NextRequest } from "next/server";
import { endSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ message: "Signed out" });
  await endSession(request, response);
  return response;
}
