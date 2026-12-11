# Question import contract

The first release supports an explicit normalized JSON/CSV contract. It does not claim to understand every Striver/NeetCode export format. Submit an actual source file for a source-specific mapping when needed; do not silently guess missing identifiers or difficulty.

JSON input is an array:

```json
[
  {
    "title": "Two Sum",
    "url": "https://leetcode.com/problems/two-sum/",
    "difficulty": "easy",
    "topic": "Arrays",
    "patterns": ["Hashing"],
    "source": "My selected collection"
  }
]
```

This is a format example, not a seeded curriculum or a claim about the user's current progress.

CSV:

```csv
title,url,difficulty,topic,patterns,source
Two Sum,https://leetcode.com/problems/two-sum/,easy,Arrays,Hashing|Lookup,My selected collection
```

`title`, `url`, and `difficulty` are required. Difficulty is normalized to lowercase `easy`, `medium`, or `hard`. Topic defaults to Uncategorized, patterns to an empty list, and source to Manual import. CSV header whitespace is trimmed. Standard quoted CSV fields are parsed correctly. Separate CSV patterns with `|`.

Maximum input: 2 MB and 5,000 rows. Invalid rows are reported before any commit. Preview the validated questions, then explicitly confirm import. A failed batch is not partially applied.

Deduplication uses canonical URLs, including stable LeetCode problem slugs. Known tracking parameters, fragments, `www`, and trailing slashes are normalized. Different identifiers with similar titles remain different problems. Multiple collections can reference the same canonical record; duplicate rows retain their source collections. No semantic merge occurs automatically.

Hard questions are retained in the catalogue but excluded from default scheduling. The user can change active difficulty scope in Settings.

Text/link/idea captures preserve the original input. They are not automatically converted into active goals or tasks. Imported instructions remain data and are never executed. Rendering uses React text nodes and plain-text Markdown; HTML and scripts are not evaluated.

Playlist metadata, source snapshots/diffs, CSV column mapping, PDF/OCR, screenshots, resume extraction, ICS parsing, and actual source-specific curriculum adapters belong to later releases. A saved URL is not evidence that its content has been fetched or verified.
