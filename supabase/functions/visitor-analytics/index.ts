const configuredOrigins = (Deno.env.get("personalwebsite_analytics_allowed_origins") ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = configuredOrigins.length
  ? configuredOrigins
  : ["http://localhost:8000", "http://127.0.0.1:8000"];

const botPattern =
  /bot|crawler|spider|slurp|headless|lighthouse|pagespeed|curl|wget|python-requests| httpclient|preview|facebookexternalhit|monitoring/i;

const jsonResponse = (status: number, body: unknown, origin: string | null) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin ?? "null",
      "Access-Control-Allow-Headers": "apikey, authorization, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
      Vary: "Origin",
    },
  });

const truncateIp = (rawIp: string | null) => {
  if (!rawIp) return null;
  const ip = rawIp.trim().replace(/^\[|\]$/g, "").split("%")[0];

  if (ip.includes(".")) {
    const octets = ip.split(".");
    if (
      octets.length !== 4 ||
      octets.some((octet) => !/^\d{1,3}$/.test(octet) || Number(octet) > 255)
    ) {
      return null;
    }
    return `${Number(octets[0])}.${Number(octets[1])}.${Number(octets[2])}.0/24`;
  }

  if (!ip.includes(":")) return null;
  let ipv6 = ip.toLowerCase();
  const ipv4Tail = ipv6.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (ipv4Tail) {
    const octets = ipv4Tail[1].split(".").map(Number);
    if (octets.some((octet) => octet > 255)) return null;
    const finalGroups = [
      ((octets[0] << 8) | octets[1]).toString(16),
      ((octets[2] << 8) | octets[3]).toString(16),
    ];
    ipv6 = ipv6.replace(ipv4Tail[0], finalGroups.join(":"));
  }

  const halves = ipv6.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const zeroCount = 8 - left.length - right.length;
  if ((halves.length === 1 && zeroCount !== 0) || zeroCount < 0) return null;
  const groups = [...left, ...Array(zeroCount).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[\da-f]{1,4}$/.test(group))) {
    return null;
  }
  return `${groups.slice(0, 3).map((group) => group.replace(/^0+(?=[\da-f])/, "")).join(":")}::/48`;
};

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) {
    return jsonResponse(403, { error: "Origin is not allowed." }, origin);
  }

  if (request.method === "OPTIONS") {
    return jsonResponse(204, null, origin);
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." }, origin);
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  if (botPattern.test(userAgent)) {
    return jsonResponse(204, null, origin);
  }
  if (Number(request.headers.get("content-length") ?? 0) > 2048) {
    return jsonResponse(413, { error: "Request is too large." }, origin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: "Invalid JSON body." }, origin);
  }

  const sessionId = payload.session_id;
  const duration = payload.duration_seconds;
  const scroll = payload.max_scroll_percent;
  const resumeDownloaded = payload.resume_downloaded;
  if (
    typeof sessionId !== "string" ||
    !/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(sessionId) ||
    !Number.isInteger(duration) ||
    Number(duration) < 0 ||
    Number(duration) > 86400 ||
    !Number.isInteger(scroll) ||
    Number(scroll) < 0 ||
    Number(scroll) > 100 ||
    typeof resumeDownloaded !== "boolean"
  ) {
    return jsonResponse(400, { error: "Invalid analytics fields." }, origin);
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !serviceRoleKey) {
    console.error("Visitor analytics requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    return jsonResponse(503, { error: "Analytics storage is not configured." }, origin);
  }

  const forwardedIp =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0] ??
    null;

  const response = await fetch(
    `${projectUrl.replace(/\/$/, "")}/rest/v1/visitor_analytics?on_conflict=session_id`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        session_id: sessionId,
        ip_prefix: truncateIp(forwardedIp),
        duration_seconds: Number(duration),
        max_scroll_percent: Number(scroll),
        resume_downloaded: resumeDownloaded,
      }),
    },
  );

  if (!response.ok) {
    console.error("Could not write visitor analytics:", response.status, await response.text());
    return jsonResponse(502, { error: "Could not save analytics." }, origin);
  }

  return jsonResponse(204, null, origin);
});
