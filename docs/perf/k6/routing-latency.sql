-- After publish.js: how long each work order of one run waited between its publish and its offers.
--   docker compose -f infra/compose/docker-compose.yml exec -T postgres psql -U dispatch -d dispatch -v run=LABEL \
--     < docs/perf/k6/routing-latency.sql
WITH routed AS (
    SELECT w.id, extract(epoch FROM min(o.created_at) - w.published_at) * 1000 AS ms
    FROM work_order w
    LEFT JOIN offer o ON o.work_order_id = w.id
    WHERE w.title = 'Load test ' || :'run' || ': CCTV and network check' AND w.published_at IS NOT NULL
    GROUP BY w.id, w.published_at
)
SELECT count(*) AS published,
       count(ms) AS with_offers,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY ms)::numeric) AS median_ms,
       round(percentile_cont(0.95) WITHIN GROUP (ORDER BY ms)::numeric) AS p95_ms,
       round(max(ms)::numeric) AS max_ms
FROM routed;
