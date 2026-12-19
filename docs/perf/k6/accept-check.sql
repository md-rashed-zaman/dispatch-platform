-- After accept.js: every job of the run has exactly one winner, and the work order names that same technician.
--   docker compose -f infra/compose/docker-compose.yml exec -T postgres psql -U dispatch -d dispatch -v run=RUN \
--     < docs/perf/k6/accept-check.sql
SELECT count(*) AS jobs,
       count(*) FILTER (WHERE winners = 1 AND w_tech = o_tech) AS one_consistent_winner,
       count(*) FILTER (WHERE winners > 1) AS double_assigned,
       count(*) FILTER (WHERE winners = 0) AS unassigned
FROM (
    SELECT w.id, w.technician_id AS w_tech,
           count(*) FILTER (WHERE o.status = 'ACCEPTED') AS winners,
           max(o.technician_id::text) FILTER (WHERE o.status = 'ACCEPTED')::uuid AS o_tech
    FROM work_order w JOIN offer o ON o.work_order_id = w.id
    WHERE w.title = 'Load test ' || :'run' || ': CCTV and network check'
    GROUP BY w.id, w.technician_id
) per_job;
