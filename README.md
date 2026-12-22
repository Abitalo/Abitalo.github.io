# solution2.ai

The source of [www.solution2.ai](https://www.solution2.ai): a playable version of a 2019 note on
*Identity Mappings in Deep Residual Networks*, plus the notes themselves.

- `index.html`: the playable page
- `assets/js/network.js`: the network, computed in the browser (forward and backward pass)
- `assets/js/play.js`: the controls, pictures and chart
- `_posts/`: the notes, in Markdown. Write math as `$$...$$`, with blank lines around it for a display equation.

GitHub Pages builds the site from `master`. To preview it locally:

    bundle install
    bundle exec jekyll serve

The page loads nothing from other sites. The font (Cabin) and KaTeX are in `assets/`, with their licences.
