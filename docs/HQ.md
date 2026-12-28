# HQ Control

Route `/hq`. Source: an activity log in the browser (last 1,000 events). Periods 7, 30 and 90 days, each compared with the previous one. Export as JSON or CSV.

| Block | Content | Calculation |
|---|---|---|
| KPIs | Analyses run, files imported, findings reviewed, reports exported, errors | count of events in the period |
| Daily activity | Actions and errors per day | |
| Time value calculator (closed by default) | Hours and euros, what-if | tasks x minutes / 60 x hourly rate, minus running cost (0) |
| Quality | Findings by review outcome, data quality score, feedback linked, rejected rows | |
| Reliability | Errors grouped by reason; analysis time p50 and p95 | quoted values and numbers are removed from messages |
| Support | Bug and suggestion reports with screenshot (2 MB), status, response | |

Defaults: EUR 25 per hour; 240 minutes per manual analysis, 60 per brief, 15 per review. **These are assumptions, not measurements**; say so whenever the figure is shown. Build and support costs are excluded.

Single user only: there is no per-organisation or platform-owner view, because there are no accounts.
