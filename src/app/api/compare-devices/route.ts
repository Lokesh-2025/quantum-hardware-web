import { NextRequest, NextResponse } from "next/server";
import { callQuantumApi, quantumApiErrorResponse, forwardIbmToken } from "@/lib/quantumApi";

export async function GET(request: NextRequest) {
  const sortBy = request.nextUrl.searchParams.get("sort_by") ?? "cx_error";
  try {
    const data = await callQuantumApi(
      `/api/compare_devices?sort_by=${encodeURIComponent(sortBy)}`,
      { headers: forwardIbmToken(request) }
    );
    return NextResponse.json(data);
  } catch (error) {
    return quantumApiErrorResponse(error);
  }
}
