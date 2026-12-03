# MIT portfolio

The published copy of Xyh Tamura's MIT portfolio page, served at
<https://xyhtamura.github.io/mit/>. The page is unlisted (`noindex`).

Do not edit files here. The working folder is `F:\xyh\mitportfolio`, which also
holds the recordings and render scripts. To update this copy, run the following
from `F:\xyh`, then commit here:

```powershell
python mitportfolio/scripts/publish_mit.py
```

The script copies only the files the page loads, about 480 MB, and lists any
file here that the page no longer uses. It also makes two changes to
`index.html`: it adds the `noindex` tag, and it points the side gallery at
`https://xyhtamura.github.io/` for its pictures.

This is its own repository, not a folder in `xyhtamura.github.io`, because the
site repository is already 803 MB and GitHub Pages does not publish a site over
1 GB.

The page embeds other works by root path (`/tabota/roll/?demo=measure`,
`/gliese/`, `/hindcasts/metachamber/`, `/sgueltch/pixel-lesions/`,
`/of-another-shore/theworld/`). Each comes from its own repository on the same
origin, so the published version of each one is what appears here.
