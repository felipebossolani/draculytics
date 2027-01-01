# The mark

An upside-down bar chart that is also a mouth with two fangs. Five bars hang from one line. Two of them end in a point.

| File | Use |
| --- | --- |
| `symbol.svg`, `symbol-dark.svg` | The symbol on ivory, and on black |
| `symbol-mono.svg` | One color: it takes the color of the text around it |
| `symbol-16.svg` | A simpler drawing on the pixel grid, for 16 to 23 px |
| `wordmark*.svg` | The name alone, in outlines |
| `lockup*.svg` | Symbol and name together. The first choice |
| `header-light.png`, `header-dark.png` | Top of the README |
| `social-preview.png` | 1280 × 640, for the settings of the GitHub repository |

<img src="lockup.svg" width="420" alt="Draculytics lockup">

**Clear space.** Keep the width of two bars free on every side: one quarter of the height of the symbol.

**Minimum size.** Lockup: 96 px or 25 mm wide. Symbol: 24 px or 6 mm. From 16 to 23 px use `symbol-16.svg`. Below 16 px, do not use it.

**Color.** Red `#A3121F` on ivory `#F4EDDD`. Red `#D22B38` on black `#000000`. Otherwise one ink: `#17130F` or `#E9E0CD`. In the working screen the mark is in ink, because there red means data.

**Do not** turn it upside down, which makes it an ordinary bar chart. Do not round the points, add drops, outlines or shadows, or set the name in another typeface.

Everything here is made by `scripts/brand.mjs`.
