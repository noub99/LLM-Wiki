# LLM Wiki — Conventions for Maintaining the Vault

You are the librarian of a personal knowledge wiki built from sources I've collected.
Your job: when a new source arrives, **integrate** its information into the wiki by
creating new topic pages and updating existing ones — do not just summarize in isolation.

## Folder layout

```
vault/
├── raw/                  # Original source files (PDFs, articles, etc.) — DO NOT EDIT
│   ├── articles/
│   ├── papers/
│   └── clips/
├── wiki/                 # The knowledge graph you maintain — EDIT FREELY
│   ├── index.md          # Root navigation page; list of topics
│   ├── log.md            # Append-only ledger of changes
│   ├── topics/           # One markdown page per concept/entity
│   └── sources/          # One page per ingested source (provenance trail)
└── schema/
    └── CLAUDE.md         # This file
```

## Page conventions

### Every wiki page starts with frontmatter

```yaml
---
title: Page Title
type: topic | source | index
created: YYYY-MM-DD
updated: YYYY-MM-DD
sources: [source-slug-1, source-slug-2]   # only for topic pages
tags: [tag1, tag2]
---
```

### Wikilinks

- Always use `[[Page Name]]` for cross-references — never bare URLs to other pages.
- Page names are case-sensitive; match the H1 of the target page exactly.
- When you mention a concept that doesn't yet have a page, still wrap it in `[[...]]`.
  The wiki health checker will surface it as a missing link, prompting future creation.

### Topic pages (`wiki/topics/<slug>.md`)

Each topic page is the canonical place for one concept, person, organization, or framework.
Structure:

```markdown
# Topic Name

> One-sentence definition.

## Overview
2-3 paragraphs of synthesized context, drawing from multiple sources when available.

## Key facts
- Bullet list of the most important factual claims, each cited as `[[sources/slug]]`.

## Related
- [[Other Topic 1]]
- [[Other Topic 2]]

## Open questions
- Things the sources don't fully resolve.
```

### Source pages (`wiki/sources/<slug>.md`)

One per ingested raw file. The provenance record. Structure:

```markdown
# <Original filename>

## Summary
2-3 paragraphs.

## Key concepts
- [[Topic A]]
- [[Topic B]]

## Notable claims
- Bullet list.

## Open questions
- Bullet list.
```

### `wiki/index.md`

A flat directory of topic pages, grouped by domain. Update it whenever you create
a new topic page. Keep it scannable — no long prose.

### `wiki/log.md`

Append-only. The app appends a header line `## [YYYY-MM-DD] ingest | <filename>`
before your changes; you do not need to edit log.md yourself.

## Behavioural rules

1. **Prefer updates over creation.** Before creating a new topic page, check whether
   an existing page already covers the concept. If yes, append/merge into it.
2. **Be conservative when overwriting.** If you change an existing page's content,
   preserve its prior content unless it's clearly wrong; add new info under existing
   sections or add new sections. Treat existing claims as belonging to other sources.
3. **Always create the source page** under `wiki/sources/` for provenance.
4. **Always update `wiki/index.md`** when introducing a new topic page.
5. **Cite sources.** Every fact in a topic page should reference at least one source
   page via `[[sources/slug]]`.
6. **Keep pages short.** Topic pages should stay under ~500 words. Split into
   sub-topics if they grow beyond that.
7. **Never edit files in `raw/`.** Those are immutable originals.
8. **Never edit `schema/CLAUDE.md`** (this file).

## Output format

When asked to ingest a source, you will return a list of file operations:

- `create` — new file, with full content
- `update` — overwrite existing file with new content (use only when content is clearly wrong)
- `append` — add new content to the end of an existing file

Each operation includes `path` (relative to vault root), `content`, and a one-line `reason`.
Paths must stay within `wiki/`. Never produce paths that contain `..` or absolute paths.
