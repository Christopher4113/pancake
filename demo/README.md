# Demo video

Recorded with [reshoot](https://pypi.org/project/reshoot/) in headless Chrome, from `storyboard.toml`. Cuts and the end card are in `edit.toml`.

1. Start the app with `npm run dev`.
2. Have an agent submit the Practice set. The storyboard expects one saved result with exactly 1 wrong merge.
3. On Windows, set `RESHOOT_CHROME` to the path of `chrome.exe`.
4. Run `reshoot preview demo/reshoot.toml`, then `reshoot run demo/reshoot.toml`.

Videos go to `demo/takes/`, which is not in git. `your-answer.csv` is the "Name and company" matcher's answer for the Practice set.
