# Solution to AI

The site at [www.solution2.ai](http://www.solution2.ai). It asks where people should stand as AI grows, and sets out the answers others have given.

GitHub Pages builds it with Jekyll from this branch. Nothing is loaded from other sites: the font, the maths renderer and the scripts are all in `assets/`.

## Change a position, or answer one

The six positions are in `_data/positions.yml`. To add your own answer to one, give it a `mine:` field, in Markdown. It shows on the page in yellow, under "My answer". Positions without the field show nothing extra.

A new position also needs a drawing: add a function with its `id` to `places` in `assets/js/stage.js`.

## Add a note

Put Markdown in `_posts/YYYY-MM-DD-Title.md`. Write maths between `$$` marks, both inline and on its own lines.

## Preview

```sh
gem install github-pages
JEKYLL_NO_BUNDLER_REQUIRE=true jekyll serve
```
