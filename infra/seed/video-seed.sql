-- Data for recording the feature video (docs/video/plan.md). Run after dev-seed.sql: it keeps the companies and
-- technicians and replaces the 30 random drafts with a short list of believable jobs, so the dispatcher's list looks
-- like a real week at Meghna Bank. The video's own job (the Gulshan vault camera) is created on camera, not here.
-- Jobs already past assignment go to other technicians, so Rahim's phone starts with no jobs.
--
-- Run:  docker compose -f infra/compose/docker-compose.yml exec -T postgres \
--         psql -U dispatch -d dispatch -v ON_ERROR_STOP=1 < infra/seed/video-seed.sql

BEGIN;

TRUNCATE work_order CASCADE;

CREATE TEMP TABLE video_job (
  title TEXT, description TEXT, status TEXT, tenant TEXT, site TEXT, lat DOUBLE PRECISION, lon DOUBLE PRECISION,
  skill TEXT, days_ago INT, budget BIGINT
) ON COMMIT DROP;

INSERT INTO video_job VALUES
  ('ATM cash dispenser jams on BDT 1,000 notes', 'The Banani booth ATM rejects every withdrawal over 5,000 since Sunday. Cassette 2 looks misaligned.',
   'PAID', 'meghna-bank', 'ATM booth, Road 11, Banani, Dhaka', 23.7937, 90.4066, 'atm', 9, 350000),
  ('Server room AC leaking onto the floor', 'Water is dripping from the indoor unit above the rack. Please check the drain pipe and gas.',
   'PAID', 'meghna-bank', 'Head office, Motijheel C/A, Dhaka', 23.7330, 90.4172, 'ac-repair', 8, 400000),
  ('Generator fails the weekly changeover test', 'The changeover switch does not move to generator power. Branch is open Saturday.',
   'PAID', 'meghna-bank', 'Uttara branch, Sector 7, Dhaka', 23.8740, 90.3984, 'generator', 6, 450000),
  ('Staff door card reader is dead', 'The reader at the back staff entrance shows no light. Staff are using the front door.',
   'APPROVED', 'meghna-bank', 'Mirpur 10 branch, Dhaka', 23.8069, 90.3687, 'access-control', 4, 200000),
  ('Teller printers print faded receipts', 'Both teller receipt printers print very light. New paper rolls did not help.',
   'IN_PROGRESS', 'meghna-bank', 'Dhanmondi branch, Road 27, Dhaka', 23.7516, 90.3740, 'printer', 2, 150000),
  ('Branch Wi-Fi drops every hour', 'The staff Wi-Fi disconnects about once an hour and the card machines lose their link.',
   'ASSIGNED', 'meghna-bank', 'Bashundhara branch, Dhaka', 23.8151, 90.4255, 'networking', 1, 250000),
  ('Install solar backup for the ATM booth', 'Quote and install a small solar backup so the Savar ATM keeps running in load-shedding.',
   'DRAFT', 'meghna-bank', 'ATM booth, Savar bazar, Dhaka', 23.8583, 90.2667, 'solar', 1, 900000),
  ('Replace the cracked lobby camera dome', 'The dome over the lobby camera is cracked. Camera still records.',
   'CANCELLED', 'meghna-bank', 'Gulshan 1 branch, Dhaka', 23.7806, 90.4163, 'cctv', 5, 150000),
  -- Another company, for chapter 6: none of this shows to Meghna Bank's staff.
  ('Freezer alarm panel keeps beeping', 'The alarm panel for the frozen section beeps all night. Reset does not help.',
   'IN_PROGRESS', 'shwapno-retail', 'Shwapno, Kawran Bazar, Dhaka', 23.7509, 90.3935, 'electrical', 2, 300000),
  ('POS terminal 3 cannot read chip cards', 'Tap works, chip cards fail with error 05 on terminal 3 only.',
   'DRAFT', 'shwapno-retail', 'Shwapno, Mohammadpur, Dhaka', 23.7662, 90.3589, 'pos-terminal', 1, 150000);

CREATE TEMP TABLE seeded ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, j.*, c.id AS tenant_id,
       -- someone near the site with the right skill, never Rahim (his phone must start empty)
       CASE WHEN j.status IN ('ASSIGNED', 'IN_PROGRESS', 'APPROVED', 'PAID') THEN
         (SELECT t.id FROM technician t
          WHERE j.skill = ANY (t.skills) AND t.status = 'VERIFIED' AND t.id <> '01930000-0000-7000-8000-0000000000a1'
          ORDER BY (t.home_latitude - j.lat) ^ 2 + (t.home_longitude - j.lon) ^ 2 LIMIT 1)
       END AS technician_id
FROM video_job j JOIN company c ON c.slug = j.tenant;

INSERT INTO work_order (id, tenant_id, title, description, status, site_address, site_latitude, site_longitude,
                        required_skills, window_starts_at, window_ends_at, budget_minor, budget_currency,
                        technician_id, created_at, published_at, funded_at)
SELECT id, tenant_id, title, description, status, site, lat, lon, ARRAY[skill],
       date_trunc('day', now()) - make_interval(days => days_ago - 1) + INTERVAL '4 hours',  -- 10:00 Dhaka time
       date_trunc('day', now()) - make_interval(days => days_ago - 1) + INTERVAL '8 hours',
       budget, 'BDT', technician_id,
       now() - make_interval(days => days_ago, hours => 3),
       CASE WHEN status NOT IN ('DRAFT') THEN now() - make_interval(days => days_ago, hours => 2) END,
       CASE WHEN status IN ('IN_PROGRESS', 'APPROVED', 'PAID') THEN now() - make_interval(days => days_ago, hours => 1) END
FROM seeded;

INSERT INTO checklist_item (id, work_order_id, position, description)
SELECT gen_random_uuid(), s.id, p.position, p.description
FROM seeded s
CROSS JOIN (VALUES (0, 'Photo of the fault before starting'),
                   (1, 'Fix tested with the branch staff'),
                   (2, 'Photo of the working equipment')) AS p (position, description);

-- Four weeks of Meghna Bank's AI calls before today, for the AI usage page (chapter 6): on a working day the
-- dispatchers describe a few jobs, ask for skills, and every finished job gets a photo check. Sizes and prices are
-- those of real calls; a handful failed or were held back, as happens.
SELECT setseed(0.15);
INSERT INTO ai_call (tenant_id, feature, prompt_version, model, outcome, input_redacted, output, error,
                     input_tokens, output_tokens, latency_ms, cost_usd, created_at)
SELECT c.id, f.feature, f.version, 'gemini-flash-lite-latest', o.outcome, '(video seed)',
       CASE WHEN o.outcome = 'OK' THEN '{}' END,
       CASE o.outcome WHEN 'ERROR' THEN 'Provider returned 503' END,
       CASE WHEN o.outcome <> 'RATE_LIMITED' THEN round(f.tokens_in * (0.7 + random() * 0.6))::INT END,
       CASE WHEN o.outcome = 'OK' THEN round(f.tokens_out * (0.7 + random() * 0.6))::INT END,
       CASE WHEN o.outcome = 'RATE_LIMITED' THEN 0 ELSE 900 + (random() * 3500)::INT END,
       CASE WHEN o.outcome = 'OK' THEN round((f.cost * (0.7 + random() * 0.6))::NUMERIC, 8) END,
       date_trunc('day', now()) - make_interval(days => d.n) + make_interval(hours => 3 + (random() * 9)::INT, mins => (random() * 59)::INT)
FROM company c
CROSS JOIN generate_series(1, 28) AS d (n)
CROSS JOIN (VALUES ('intake', 'v3', 1043, 137, 0.00015910, 3),
                   ('skill-suggestions', 'v1', 387, 19, 0.00004630, 2),
                   ('completion-audit', 'v2', 2400, 122, 0.00028600, 4)) AS f (feature, version, tokens_in, tokens_out, cost, per_day)
CROSS JOIN LATERAL generate_series(1, f.per_day + (random() * 3)::INT - CASE WHEN extract(isodow FROM now() - make_interval(days => d.n)) = 5 THEN f.per_day ELSE 0 END) AS k
CROSS JOIN LATERAL (SELECT CASE WHEN random() < 0.015 THEN 'ERROR' WHEN random() < 0.01 THEN 'RATE_LIMITED' ELSE 'OK' END AS outcome
                    WHERE k > 0) AS o
WHERE c.slug = 'meghna-bank';

-- Chapter 7 raises the auto-approval experiment from 20% to 50%: start every take from 20%, without the earlier
-- takes' changes in its history. (The app re-reads flags every few seconds.)
DELETE FROM feature_flag_change WHERE flag_key = 'ai.auto-approve' AND reason LIKE 'Week 2 of the experiment%';
UPDATE feature_flag SET rollout_percent = 20, enabled = true WHERE key = 'ai.auto-approve';

COMMIT;

SELECT c.name, w.status, w.title FROM work_order w JOIN company c ON c.id = w.tenant_id ORDER BY c.name, w.created_at;
