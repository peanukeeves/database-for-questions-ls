# Parliament Questions Repository (static site)

Searchable repository of every Lok Sabha question and answer in the project's question file (150,629 questions, July 2015 to April 2026), by ministry, scheme, party and year.

- `index.html`, `style.css`, `app.js`: the site (no build step, no server code). Open through any static web server, e.g. `python3 -m http.server` in this folder, then http://localhost:8000.
- `data/meta.json`: ministries, scheme list, counts. `data/idx/<ministry>.json.gz`: one light row per question (search and filters). `data/q/<ministry>-<k>.json.gz`: question text and answer, 200 questions per file, fetched when a question is opened.
- Built by `../code/P6_build_repository_data.py` using `../code/schemes_dictionary.py` (curated scheme list, 154 entries). Build report: `../output/repository/build_report.csv`, log `../tmp/P6_build.log`.
- Ministry names are merged to the current ministry (see `MERGE` in P6); the original label is kept on every question.
- Search covers subject, asker, party, scheme tags, the first 120 characters of the question and up to 40 proper nouns from the full question; it does not search answer text.
- Rajya Sabha is not included yet; the shard format has a `house` field for adding it.
- Hash links (`#ministry=...&scheme=...&q=...`) reproduce a filtered view; add `&open=1` to open the first result.

- Friendlier UI (10 Dec 2026): landing page with ministry tiles, popular schemes and example searches; active-filter chips; search-term highlighting; CSV download of the current list; per-question links (`#ministry=...&ref=<lok>-<session>-<type>-<qno>`); collapsible filters on phones.

- Hosting (10 Dec 2026): Cloudflare Pages, project `parliament-questions`, https://parliament-questions.pages.dev (no bandwidth cap, global CDN, cache rules in `_headers`). Deploy with `../code/deploy_site.sh` (direct upload; run it from `Lok_Sabha_Questions/`). The GitHub repo `pzaware19/parliament-questions` holds the source and its GitHub Pages copy is a backup.
- Rajya Sabha (10 Dec 2026): second data set under `data/rs/` (built by `../code/P7_build_repository_data_rs.py`), switched with the House tabs; `#house=rs` in links. 67% of its questions have text; no PDF links; party only for members elected from 2014.
