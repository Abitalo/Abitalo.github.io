# Solution 2

The site at [www.solution2.ai](http://www.solution2.ai). Each page takes one problem and shows the obvious answer, then a better one.

GitHub Pages builds it with Jekyll from this branch. Nothing is loaded from other sites: the font, the maths renderer and the scripts are all in `assets/`.

## Add a problem

Create `_entries/<name>.html`. It is published at `/<name>/` and listed on the home page.

```yaml
---
title: The problem, as a question
description: One sentence for search results.
obvious: The obvious answer.
better: The better one.
problem: A short paragraph that sets the problem up.
---
```

Below that, write a `<section class="solution one">` and a `<section class="solution two">`. `_entries/resnet.html` shows the full pattern.

## Add a note

Put Markdown in `_posts/YYYY-MM-DD-Title.md`. Write maths between `$$` marks, both inline and on its own lines.

## Preview

```sh
gem install github-pages
JEKYLL_NO_BUNDLER_REQUIRE=true jekyll serve
```
