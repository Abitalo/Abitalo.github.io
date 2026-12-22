# Solution to AI

The site at [www.solution2.ai](http://www.solution2.ai). The home page is a room with a small lit house in it, and water that comes in.

GitHub Pages builds it with Jekyll from this branch. Nothing is loaded from other sites: the fonts, scripts, models and textures are all in `assets/`.

## The room

The room follows the visitor's own clock. Water is low at night and high in the morning, and the opening faces east, so the sun rises in it and the moon does too. If a visitor stays, time quickens until it is morning, and then it stays morning. Touching the water makes ripples.

- `assets/js/house/clock.js`: the sky, light and water level for each hour, and how time passes.
- `assets/js/house/shaders.js`: the light, water, sky and ripples.
- `assets/js/house/main.js`: loads the scene, moves the house and draws each frame.
- `assets/house/`: the model, its textures, and a still shown when a browser cannot run the scene.
- `_tools/`: the Blender scripts that made `assets/house/`. After `pip install bpy pillow`, run `house.py`, `window.py`, then `pack.py`, and copy the numbers `pack.py` prints into `SCALE` in `main.js`. `house.py` takes about ten minutes.
- `assets/vendor/three.min.js`: the parts of three.js 0.188.0 used here, packed with esbuild from `_tools/three-entry.js`.

To see any hour, add it to the address, such as `/?hour=6.2`. Add `&still` for a single frame. Visitors who ask their device for less motion get a still room at their own hour.

## Add a note

Put Markdown in `_posts/YYYY-MM-DD-Title.md`. Write maths between `$$` marks, both inline and on its own lines.

## Preview

```sh
gem install github-pages
JEKYLL_NO_BUNDLER_REQUIRE=true jekyll serve
```
