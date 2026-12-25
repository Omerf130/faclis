import { getOptionalCurrentUser } from "@/lib/auth/current-user";
import { REPORTING_MONTH_PARAM } from "@/lib/dates/reporting-month";
import { getReportTransactions } from "@/lib/reports/report-transactions";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const user = await getOptionalCurrentUser();
    if (!user) return new Response(null, { status: 401, headers });

    const params = new URL(request.url).searchParams;
    // The app proxy requires a reporting month; only explicit dates filter the report.
    params.delete(REPORTING_MONTH_PARAM);
    const input = Object.fromEntries(params);
    if (Object.keys(input).length !== params.size) {
      return new Response(null, { status: 400, headers });
    }

    const result = await getReportTransactions(user.householdId, input);
    if (!result.ok) return new Response(null, { status: result.status, headers });
    return Response.json(result.page, { headers });
  } catch {
    return new Response(null, { status: 500, headers });
  }
}
