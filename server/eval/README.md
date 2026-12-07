# Accuracy test

Measures how often text reading gets each field right on prescriptions where you
know the answer. Run it before relying on AI reading, and again after changing the
model or prompt.

## 1. Collect cases

20–50 photos is a useful start: mixed handwriting, printed forms, poor lighting,
multi-page. For each, write the correct values in a JSON file (see
`example-cases/README.md`).

## 2. Check the files (free)

```sh
node server/eval/run-eval.js path/to/cases --dry-run
```

This uses a stand-in reader, so no API call is made. It checks that every case
loads and shows what the report looks like.

## 3. Real run (billed)

Sign in on this computer first:

```sh
ant auth login        # or set ANTHROPIC_API_KEY
```

If Claude Code warns that its own `/login` is expiring or has ended, run `/login`
there before going on.

```sh
node server/eval/run-eval.js path/to/cases --yes
```

Without `--yes` it only counts the images and stops. It uses `claude-opus-5-5`
(override with `AI_MODEL`) with server-side fallbacks on, two cases at a time.

## Reading the report

- **Field accuracy**: share of fields that match after ignoring case, punctuation and
  spacing ("500mg" = "500 mg").
- **Confidence ≥ 80 vs below 80**: if low-confidence fields are wrong much more often,
  the app's "check this field" highlights are doing their job.
- The CSV lists every field, expected and got, so you can see the misses.
