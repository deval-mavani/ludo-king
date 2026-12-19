export async function GET() {
  return Response.json({
    ok: true,
    redisConfigured: Boolean(
      (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL) &&
        (process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN)
    ),
    timestamp: Date.now(),
  });
}
