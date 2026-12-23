# Solution to AI

The site at [www.solution2.ai](http://www.solution2.ai). The home page is one piece: thousands of dots that a machine keeps sorting by colour. Where a visitor stays, the dots go back to being a painting. Once a painting has been seen whole and is sorted again, the next one is waiting.

Cloudflare Pages serves the site from an uploaded folder. Nothing is loaded from other sites.

## The dots

- `assets/js/dots/paintings.js`: the list of paintings, their order, and how each is cropped. To add one, put a JPEG of about 1000 pixels in `assets/paintings/` and add a line.
- `assets/js/dots/main.js`: moves and draws the dots.
- `assets/paintings/still.jpg`: shown when a browser cannot run the dots.
- `_tools/afternoon.py`: makes "An afternoon" with Blender. After `pip install bpy`, run `BIG=1 python afternoon.py 2`.

Add `?painting=3` to the address to start with the third painting. Otherwise each visit opens with a random one, never the same twice in a row. Names are not shown on the page; screen readers get them. Visitors who ask their device for less motion see a whole painting and can switch between them.

The seven historical pictures come from Wikimedia Commons, which marks them all as public domain. For Hopper's *Nighthawks* (1942) that rests on United States law: he died in 1967, so some other countries may still protect it. To take it out, delete its line in `assets/js/dots/paintings.js` and its file in `assets/paintings/`.

## Add a note

Put Markdown in `_posts/YYYY-MM-DD-Title.md`. Write maths between `$$` marks, both inline and on its own lines.

## Publish

Build, leave out `CNAME`, zip the contents of `_site`, and upload the zip as a new deployment of the Cloudflare Pages project `solution2-ai`.

## Preview

```sh
gem install github-pages
JEKYLL_NO_BUNDLER_REQUIRE=true jekyll serve
```
