import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 200,
  duration: "30s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

const SUPABASE_URL = __ENV.SUPABASE_URL || "https://example.supabase.co";
const ANON_KEY = __ENV.SUPABASE_ANON_KEY || "";
const AUCTION_ID = __ENV.AUCTION_ID || "00000000-0000-0000-0000-000000000000";

export default function () {
  const res = http.get(
    `${SUPABASE_URL}/rest/v1/auctions?id=eq.${AUCTION_ID}&select=id,current_price,bid_count,ends_at`,
    {
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ANON_KEY}`,
      },
    },
  );
  check(res, {
    "status is 200": (r) => r.status === 200,
  });
  sleep(0.5);
}
