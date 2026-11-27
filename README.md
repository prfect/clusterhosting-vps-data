# ClusterHosting VPS catalogue

This is an official, provider-maintained dataset of ClusterHosting's standard KVM VPS plans in Frankfurt, Germany. It is not an independent review, benchmark, or comparison of competing hosting providers.

## Data

- [Latest pricing and availability report](REPORT.md)
- [Latest JSON snapshot](data/latest.json)
- [Latest CSV snapshot](data/latest.csv)
- [Daily historical observations](data/history/)
- [Live JSON feed](https://clusterhosting.cloud/api/vps-feed)
- [Live CSV feed](https://clusterhosting.cloud/api/vps-feed?format=csv)

Prices are in EUR per prepaid 30-day term for the base VPS. Final costs and availability must be checked at checkout. Only the standard VPS catalogue is included, not annual or seasonal deals, dedicated servers or game servers.

## Methodology

The synchronization script retrieves the public feed, validates its schema and freshness, selects an explicit set of public fields, sorts the plans by listed price and writes a JSON and CSV snapshot. It keeps the first successful observation per UTC day in data/history. It also generates a price and advertised resource-allocation report.

Availability is not continuous monitoring. Each historical file records one observation, not the availability throughout that day. Unknown, stale or failed stock responses never become confirmed available. Failed catalogue requests do not overwrite existing snapshots. Historical records are not backfilled. See the observation timestamp and live feed before ordering.

The repository uses a daily GitHub Actions schedule; scheduled runs may be delayed or skipped. There are no API keys or private infrastructure dependencies. Run node test.mjs and node sync.mjs locally with Node.js 22 or later.

Data is published by ClusterHosting; no independent endorsement is implied.

Official website: https://clusterhosting.cloud/
